"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from "react";
import { ListingCard } from "@/components/ListingCard";
import { Button } from "@/components/ui/Button";
import type { PostStrings } from "@/i18n/post";
import { createListing, uploadListingPhoto } from "@/lib/actions/post";
import { toLngLat } from "@/components/map/geometry";
import { listingChanged, saveListingBoundary } from "./actions";
import { prepareForUpload } from "./image";
import {
  boundaryText,
  buildPayload,
  EMPTY_DRAFT,
  errorText,
  fmt,
  isNegotiable,
  livePrice,
  MAX_PHOTOS,
  priceShape,
  validateStep,
  type Category,
  type District,
  type Draft,
  type Errors,
  type Lang,
  type ListingType,
} from "./model";
import { encodeDraft, nextAttempt, readDraft, storeDraft, type Attempt } from "./savedDraft";
import { StepCategory } from "./StepCategory";
import { StepDetails } from "./StepDetails";
import { StepLocation } from "./StepLocation";
import { StepPhotos } from "./StepPhotos";

interface Props {
  /** Owner of the draft kept in the browser. */
  userId: string;
  s: PostStrings;
  lang: Lang;
  types: ListingType[];
  districts: District[];
}

type Phase =
  | { kind: "idle" }
  | { kind: "creating" }
  | { kind: "boundary" }
  | { kind: "uploading"; n: number; total: number }
  | { kind: "failed"; code: string; reason?: string; stage?: "boundary" };

const AUTH_CODES = new Set(["auth_required", "token_invalid"]);

/** What a browser history entry of the wizard shows, and how many entries of the wizard lie under it. */
interface HistoryEntry {
  step: number;
  depth: number;
}

function historyEntry(): HistoryEntry | null {
  return (window.history.state as { postWizard?: HistoryEntry } | null)?.postWizard ?? null;
}

function writeEntry(method: "pushState" | "replaceState", postWizard: HistoryEntry) {
  // The router keeps its own data in the entry's state, so it is carried over.
  window.history[method]({ ...window.history.state, postWizard }, "");
}

function focusOn(field: string) {
  const el = document.getElementById(`f-${field}`);
  el?.focus();
  el?.scrollIntoView({ block: "center", behavior: "smooth" });
}

export function PostWizard({ userId, s, lang, types, districts }: Props) {
  const router = useRouter();
  const [step, setStep] = useState(1);
  const [d, setD] = useState<Draft>(EMPTY_DRAFT);
  const [errors, setErrors] = useState<Errors>({});
  const [notices, setNotices] = useState<string[]>([]);
  const [phase, setPhase] = useState<Phase>({ kind: "idle" });
  /** Set once POST /listings succeeded, so a retry only re-sends the photos. */
  const [createdId, setCreatedId] = useState<string | null>(null);
  const attempt = useRef<Attempt | null>(null);
  const [uploadedCount, setUploadedCount] = useState(0);
  const heading = useRef<HTMLHeadingElement>(null);
  const shownStep = useRef(1);
  /** The wrong field to focus after a step change that comes from a failed check. */
  const focusField = useRef<string | null>(null);
  /** The step to show once the browser has gone back through the wizard's history entries. */
  const landing = useRef<number | null>(null);
  const restored = useRef(false);
  /** Whether a category is chosen; read when the page is shown again, before the state has settled. */
  const started = useRef(false);
  /** The listing is out: the next visit starts with an empty form. */
  const finished = useRef(false);
  /** Guards against a second submit before React has re-rendered the disabled button. */
  const inFlight = useRef(false);
  /** The drawn plot outline is saved (or the seller chose to go on without it) after the listing exists. */
  const boundaryDone = useRef(false);
  const boundarySkipped = useRef(false);

  const set = useCallback((patch: Partial<Draft>) => {
    setD((prev) => ({ ...prev, ...patch }));
    // A server error shown before the listing exists is stale once the seller edits the form.
    setPhase((prev) => (prev.kind === "failed" ? { kind: "idle" } : prev));
    setErrors((prev) => {
      const keys = Object.keys(patch);
      if (!keys.some((k) => prev[k])) return prev;
      const next = { ...prev };
      for (const k of keys) delete next[k];
      return next;
    });
  }, []);

  // Move focus to the step title so keyboard and screen-reader users start at the top of each step.
  useEffect(() => {
    if (shownStep.current === step) return;
    shownStep.current = step;
    if (focusField.current) {
      focusOn(focusField.current);
      focusField.current = null;
      return;
    }
    heading.current?.focus();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, [step]);

  // Reloads, tabs dropped while the camera is open and a new login must not lose the text already typed.
  useEffect(() => {
    if (!restored.current) return;
    storeDraft(d.category && !createdId ? encodeDraft(userId, step, d, attempt.current) : null);
  }, [d, step, createdId, userId]);

  /** Shows step n, going back through the browser history when it holds the earlier steps. */
  function goTo(n: number) {
    const entry = historyEntry();
    const back = entry ? Math.min(entry.depth, Math.max(0, entry.step - n)) : 0;
    if (back > 0) {
      landing.current = n;
      window.history.go(-back);
      return;
    }
    writeEntry("replaceState", { step: n, depth: entry?.depth ?? 0 });
    setStep(n);
  }

  const onShow = useEffectEvent(() => {
    const saved = restored.current ? null : readDraft(userId);
    restored.current = true;
    if (saved) {
      started.current = true;
      attempt.current = saved.attempt;
      setD(saved.draft);
      if (saved.photosLost) setNotices([s.photosLost]);
      goTo(saved.step);
    } else {
      goTo(createdId ? step : started.current ? (historyEntry()?.step ?? step) : 1);
    }
  });

  const onPopState = useEffectEvent(() => {
    const entry = historyEntry();
    if (!entry) return;
    if (phase.kind === "creating") {
      // The listing is on its way: the last step stays, with its history entry.
      writeEntry("pushState", { step, depth: entry.depth + 1 });
      return;
    }
    // Once the listing exists the form is closed, so Back keeps the step with the retry button until it leaves the wizard.
    const n = landing.current ?? (createdId ? step : started.current ? entry.step : 1);
    if (landing.current === null) setErrors({});
    landing.current = null;
    if (n !== entry.step) writeEntry("replaceState", { ...entry, step: n });
    setStep(n);
  });

  // Each step has its own history entry, so the phone's Back button goes one step back. Runs again when the kept page is shown again.
  useEffect(() => {
    onShow();
    const listener = () => onPopState();
    window.addEventListener("popstate", listener);
    return () => window.removeEventListener("popstate", listener);
  }, []);

  function reset() {
    d.photos.forEach((p) => p.url && URL.revokeObjectURL(p.url));
    started.current = false;
    attempt.current = null;
    boundaryDone.current = false;
    boundarySkipped.current = false;
    setD(EMPTY_DRAFT);
    setStep(1);
    setErrors({});
    setNotices([]);
    setPhase({ kind: "idle" });
    setCreatedId(null);
    setUploadedCount(0);
  }
  const onHide = useEffectEvent(() => {
    if (!finished.current) return;
    finished.current = false;
    reset();
  });
  // The router keeps this page in memory; emptied only once it is hidden, so the form does not flash empty.
  useLayoutEffect(() => () => onHide(), []);

  function chooseCategory(c: Category) {
    if (c === d.category) return;
    started.current = true;
    set({ category: c, typeId: null, otherText: "", priceMode: "total", dealType: c === "service" ? "sale" : d.dealType });
    setErrors({});
  }

  async function addPhotos(files: File[]) {
    const room = MAX_PHOTOS - d.photos.length;
    const accepted = files.slice(0, Math.max(0, room));
    const problems: string[] = files.length > room ? [s.photoLimit] : [];
    const items = accepted.map((f) => ({ key: crypto.randomUUID(), name: f.name, file: null, url: null }));
    setD((prev) => ({ ...prev, photos: [...prev.photos, ...items] }));
    setErrors((prev) => ({ ...prev, photos: undefined }));
    setNotices(problems);
    // One at a time: decoding several 12-megapixel photos at once can exhaust memory on cheap phones.
    for (let i = 0; i < accepted.length; i++) {
      const key = items[i].key;
      try {
        const file = await prepareForUpload(accepted[i], d.photos.length + i);
        const url = URL.createObjectURL(file);
        setD((prev) => ({ ...prev, photos: prev.photos.map((p) => (p.key === key ? { ...p, file, url } : p)) }));
      } catch {
        setD((prev) => ({ ...prev, photos: prev.photos.filter((p) => p.key !== key) }));
        setNotices((prev) => [...prev, fmt(s.photoUnreadable, { name: accepted[i].name })]);
      }
    }
  }

  function movePhoto(index: number, dir: -1 | 1) {
    setD((prev) => {
      const photos = [...prev.photos];
      const j = index + dir;
      if (j < 0 || j >= photos.length) return prev;
      [photos[index], photos[j]] = [photos[j], photos[index]];
      return { ...prev, photos };
    });
  }

  function removePhoto(key: string) {
    setD((prev) => {
      const gone = prev.photos.find((p) => p.key === key);
      if (gone?.url) URL.revokeObjectURL(gone.url);
      return { ...prev, photos: prev.photos.filter((p) => p.key !== key) };
    });
    setNotices([]);
  }

  /** Validates step n and points at its first wrong field, now or once that step is shown. */
  function check(n: number): boolean {
    const e = validateStep(n, d, s, types);
    setErrors(e);
    const first = Object.keys(e).find((k) => e[k]);
    if (first) {
      if (n === step) requestAnimationFrame(() => focusOn(first));
      else focusField.current = first;
      return false;
    }
    return true;
  }

  function next() {
    if (step >= 4 || !check(step)) return;
    writeEntry("pushState", { step: step + 1, depth: (historyEntry()?.depth ?? 0) + 1 });
    setStep(step + 1);
  }

  function back() {
    setErrors({});
    goTo(Math.max(1, step - 1));
  }

  async function submit() {
    if (inFlight.current || phase.kind === "creating" || phase.kind === "boundary" || phase.kind === "uploading") return;
    if (!createdId) {
      for (const n of [1, 2, 3, 4]) {
        if (!check(n)) {
          if (n !== step) goTo(n);
          return;
        }
      }
    }
    inFlight.current = true;
    try {
      let id = createdId;
      if (!id) {
        setPhase({ kind: "creating" });
        // A dropped connection rejects the action call; without the catch the button would spin forever.
        const listing = buildPayload(d, types);
        attempt.current = nextAttempt(attempt.current, JSON.stringify(listing), () => crypto.randomUUID());
        storeDraft(encodeDraft(userId, step, d, attempt.current));
        const r = await createListing({ ...listing, clientId: attempt.current.id }).catch(() => ({ ok: false as const, code: "network" }));
        if (!r.ok) {
          setPhase({ kind: "failed", code: r.code });
          return;
        }
        id = r.id;
        setCreatedId(id);
        // Published at once: make the feed and the dashboard show it without a stale copy.
        void listingChanged(id).catch(() => undefined);
      }
      const outline = d.category === "land" ? toLngLat(d.boundary) : [];
      if (outline.length > 0 && !boundaryDone.current && !boundarySkipped.current) {
        setPhase({ kind: "boundary" });
        const r = await saveListingBoundary(id, outline).catch(() => ({ ok: false as const, code: "network", reason: undefined }));
        if (!r.ok) {
          setPhase({ kind: "failed", code: r.code, reason: r.reason, stage: "boundary" });
          return;
        }
        boundaryDone.current = true;
      }
      const photos = d.photos.filter((p) => p.file);
      for (let i = uploadedCount; i < photos.length; i++) {
        setPhase({ kind: "uploading", n: i + 1, total: photos.length });
        const form = new FormData();
        form.append("photo", photos[i].file!);
        const r = await uploadListingPhoto(id, form).catch(() => ({ ok: false as const, code: "network" }));
        if (!r.ok) {
          setUploadedCount(i);
          setPhase({ kind: "failed", code: r.code });
          return;
        }
      }
      setUploadedCount(photos.length);
      await listingChanged(id).catch(() => undefined);
      finished.current = true;
      router.push(`/elan-yerlesdir/hazir?id=${id}${boundarySkipped.current ? "&boundary=failed" : ""}`);
    } finally {
      inFlight.current = false;
    }
  }

  const busy = phase.kind === "creating" || phase.kind === "boundary" || phase.kind === "uploading";
  const steps = [s.step1, s.step2, s.step3, s.step4];
  const price = livePrice(d);
  const { unit, quantity } = priceShape(d);
  const districtName = districts.find((x) => x.id === d.districtId)?.name;

  return (
    <div className="mx-auto flex max-w-[1120px] flex-col gap-6 pb-28 lg:pb-10">
      <header className="flex flex-col gap-4">
        <h1 className="text-[28px] font-extrabold tracking-tight sm:text-[34px]">{s.pageTitle}</h1>
        <div className="flex flex-col gap-2">
          <p className="flex items-baseline justify-between gap-3 text-[15px]">
            <span className="font-bold text-field">{fmt(s.stepOf, { n: step })}</span>
            <span className="font-semibold text-ink-2">{steps[step - 1]}</span>
          </p>
          <div role="progressbar" aria-label={fmt(s.stepOf, { n: step })} aria-valuemin={1} aria-valuemax={4} aria-valuenow={step} className="grid grid-cols-4 gap-1.5">
            {steps.map((label, i) => (
              <span key={label} className={`h-2 rounded-full ${i < step ? "bg-field" : "bg-line-strong"}`} />
            ))}
          </div>
          <ol className="hidden grid-cols-4 gap-1.5 text-[13px] sm:grid">
            {steps.map((label, i) => (
              <li key={label} aria-current={i + 1 === step ? "step" : undefined} className={i + 1 === step ? "font-bold text-ink" : i + 1 < step ? "text-field" : "text-muted"}>
                {i + 1}. {label}
              </li>
            ))}
          </ol>
        </div>
      </header>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_320px]">
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            if (step < 4) next();
            else void submit();
          }}
          className="flex min-w-0 flex-col gap-6"
        >
          <h2 ref={heading} tabIndex={-1} className="text-xl font-extrabold outline-none sm:text-2xl">{steps[step - 1]}</h2>

          <fieldset disabled={busy || createdId !== null} className="min-w-0">
            {step === 1 && <StepCategory d={d} s={s} errors={errors} onCategory={chooseCategory} onDeal={(v) => set({ dealType: v })} />}
            {step === 2 && <StepPhotos photos={d.photos} s={s} errors={errors} notices={notices} onAdd={addPhotos} onMove={movePhoto} onRemove={removePhoto} />}
            {step === 3 && d.category && <StepDetails d={d} set={set} s={s} errors={errors} types={types} lang={lang} />}
            {step === 4 && <StepLocation d={d} set={set} s={s} errors={errors} districts={districts} lang={lang} />}
          </fieldset>

          {Object.values(errors).some(Boolean) && <p role="alert" className="text-[15px] font-semibold text-danger">{s.fixErrors}</p>}

          {phase.kind === "failed" && (
            <div role="alert" className="flex flex-col gap-3 rounded-2xl border border-danger/30 bg-[#fde7e4] p-4 text-[15px] text-[#7a1209]">
              <p className="font-semibold">
                {phase.stage === "boundary" && <span className="block">{s.boundaryFailedNote}</span>}
                {phase.code === "invalid_boundary" ? boundaryText(phase.reason, s) : errorText(phase.code, s)}
              </p>
              {AUTH_CODES.has(phase.code) ? (
                <Link href={`/giris?next=${encodeURIComponent(createdId ? `/elan-yerlesdir/hazir?id=${createdId}&photos=failed` : "/elan-yerlesdir")}`} onClick={() => (finished.current = createdId !== null)} className="font-bold underline underline-offset-4">{s.loginAgain}</Link>
              ) : phase.stage === "boundary" ? (
                <button
                  type="button"
                  onClick={() => {
                    boundarySkipped.current = true;
                    void submit();
                  }}
                  className="self-start font-bold underline underline-offset-4"
                >
                  {s.skipBoundary}
                </button>
              ) : createdId ? (
                <Link href={`/elan-yerlesdir/hazir?id=${createdId}&photos=failed`} onClick={() => (finished.current = true)} className="font-bold underline underline-offset-4">{s.skipPhotos}</Link>
              ) : null}
            </div>
          )}

          {phase.kind === "boundary" && <p aria-live="polite" className="text-[15px] font-semibold text-field">{s.savingPlot}</p>}

          {phase.kind === "uploading" && (
            <p aria-live="polite" className="text-[15px] font-semibold text-field">{fmt(s.uploadingPhoto, { n: phase.n, total: phase.total })}</p>
          )}

          <div className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-ground/95 px-4 py-3 backdrop-blur lg:static lg:border-0 lg:bg-transparent lg:p-0 lg:backdrop-blur-none">
            <div className="mx-auto flex max-w-[1120px] gap-3">
              {step > 1 && !createdId && (
                <Button type="button" variant="secondary" size="lg" onClick={back} disabled={busy} className="shrink-0">
                  {s.back}
                </Button>
              )}
              <Button type="submit" size="lg" disabled={busy} className="flex-1 lg:max-w-sm">
                {step < 4
                  ? s.next
                  : busy
                    ? phase.kind === "uploading"
                      ? fmt(s.uploadingPhoto, { n: phase.n, total: phase.total })
                      : phase.kind === "boundary"
                        ? s.savingPlot
                        : s.submitting
                    : createdId
                      ? phase.kind === "failed" && phase.stage === "boundary"
                        ? s.retry
                        : s.retryPhotos
                      : s.submit}
              </Button>
            </div>
          </div>
        </form>

        <aside className="hidden lg:block" aria-label={s.preview}>
          <div className="sticky top-[150px] flex flex-col gap-3">
            <p className="text-[15px] font-semibold text-muted">{s.preview}</p>
            <div inert>
              <ListingCard
                item={{
                  id: "preview",
                  category: d.category ?? "land",
                  dealType: d.category === "service" ? "sale" : d.dealType,
                  title: d.title.trim() || s.previewTitle,
                  priceTotalQ: price?.totalQ ?? null,
                  priceUnitQ: price?.unitQ ?? null,
                  unit: unit || null,
                  quantity: Number.isFinite(quantity) ? quantity : null,
                  village: [d.village.trim(), districtName].filter(Boolean).join(", ") || null,
                  photoUrl: d.photos[0]?.url ?? null,
                }}
                negotiable={isNegotiable(d) ? s.negotiable : "— ₼"}
                lang={lang}
              />
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
