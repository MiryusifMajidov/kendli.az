"use client";

import { useEffect, useId, useRef, useState, useTransition } from "react";
import { submitVerification } from "@/lib/actions/account";
import { Button } from "@/components/ui/Button";
import { errorText, type AccountErrorStrings, type AccountStrings } from "@/i18n/account";
import { shrinkImage } from "./image";

function PhotoPicker({
  label,
  hint,
  capture,
  file,
  onFile,
  choose,
  change,
  invalid,
}: {
  label: string;
  hint: string;
  /** Opens the camera directly; left off for the ID so a photo already in the gallery can be used. */
  capture?: "user";
  file: File | null;
  onFile: (f: File) => void;
  choose: string;
  change: string;
  invalid: boolean;
}) {
  const id = useId();
  // The preview URL is created in the change handler (not in useMemo + effect cleanup, which StrictMode's
  // double effect run would revoke while the image is still shown) and revoked when replaced or unmounted.
  const [preview, setPreview] = useState<string | null>(null);
  const current = useRef<string | null>(null);
  useEffect(
    () => () => {
      if (current.current) URL.revokeObjectURL(current.current);
      current.current = null;
    },
    [],
  );

  function pick(f: File | undefined) {
    // Cancelling the file picker keeps the photo already chosen.
    if (!f) return;
    if (current.current) URL.revokeObjectURL(current.current);
    current.current = URL.createObjectURL(f);
    setPreview(current.current);
    onFile(f);
  }

  return (
    <div className={`flex flex-col gap-3 rounded-2xl border-[1.5px] p-4 ${invalid && !file ? "border-danger" : "border-line-strong"}`}>
      <div>
        <p id={`${id}-l`} className="text-base font-bold">{label}</p>
        <p className="text-sm text-muted">{hint}</p>
      </div>
      <div className="grid aspect-[4/3] place-items-center overflow-hidden rounded-xl bg-ground">
        {file && preview ? (
          <img src={preview} alt="" className="size-full object-cover" />
        ) : (
          <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" className="text-muted" aria-hidden="true">
            <rect x="3" y="5" width="18" height="14" rx="2" />
            <circle cx="9" cy="11" r="2" />
            <path d="M14 10h4M14 14h3M6 16h6" />
          </svg>
        )}
      </div>
      <label className="inline-flex h-12 cursor-pointer items-center justify-center rounded-2xl border-[1.5px] border-line-strong bg-white px-5 text-base font-bold hover:bg-ground has-[:focus-visible]:outline has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-field">
        {file ? change : choose}
        <input
          type="file"
          accept="image/*"
          capture={capture}
          aria-labelledby={`${id}-l`}
          className="sr-only"
          onChange={(e) => pick(e.target.files?.[0])}
        />
      </label>
    </div>
  );
}

export function VerificationForm({ s, errors }: { s: AccountStrings; errors: AccountErrorStrings }) {
  const [front, setFront] = useState<File | null>(null);
  const [selfie, setSelfie] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tried, setTried] = useState(false);
  const [sent, setSent] = useState(false);
  const [pending, start] = useTransition();

  if (sent) {
    return <p role="status" className="rounded-2xl bg-field-soft p-5 text-lg font-bold text-field-dark">{s.verifySent}</p>;
  }

  return (
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        setTried(true);
        setError(null);
        if (!front || !selfie) {
          setError(s.filesRequired);
          return;
        }
        start(async () => {
          try {
            const form = new FormData();
            form.append("front", await shrinkImage(front, 2000, 0.88));
            form.append("selfie", await shrinkImage(selfie, 1600, 0.85));
            const r = await submitVerification(form);
            if (r.ok) setSent(true);
            else setError(errorText(errors, r.code));
          } catch {
            // The action itself failed: usually a file over the server action body limit, or no connection.
            setError(errorText(errors, navigator.onLine ? "file_too_large" : "network"));
          }
        });
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <PhotoPicker label={s.verifyFront} hint={s.verifyFrontHint} file={front} onFile={setFront} choose={s.chooseFile} change={s.changeFile} invalid={tried} />
        <PhotoPicker label={s.verifySelfie} hint={s.verifySelfieHint} capture="user" file={selfie} onFile={setSelfie} choose={s.chooseFile} change={s.changeFile} invalid={tried} />
      </div>
      {error && <p role="alert" className="text-base font-semibold text-danger">{error}</p>}
      <Button type="submit" size="lg" disabled={pending} aria-busy={pending || undefined}>
        {pending ? s.verifySubmitting : s.verifySubmit}
      </Button>
    </form>
  );
}
