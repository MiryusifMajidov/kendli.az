"use client";

import { unstable_rethrow } from "next/navigation";
import { useId, useState, useTransition } from "react";
import { deleteAccount, setFontScale, setLanguage, setNotificationPref, updateName } from "@/lib/actions/account";
import { Button } from "@/components/ui/Button";
import { Field, Input } from "@/components/ui/Field";
import { Segmented } from "@/components/ui/Choice";
import { errorText, type AccountErrorStrings, type AccountStrings } from "@/i18n/account";
import { networkFail } from "@/lib/network-fail";
import { ConfirmDialog } from "./ConfirmDialog";

type Msg = { ok: boolean; text: string } | null;

function Status({ msg }: { msg: Msg }) {
  return (
    <p aria-live="polite" className={`min-h-6 text-base font-semibold ${msg?.ok ? "text-field" : "text-danger"}`}>
      {msg?.text}
    </p>
  );
}

export function NameSetting({ name, s, errors }: { name: string | null; s: AccountStrings; errors: AccountErrorStrings }) {
  const id = useId();
  const [value, setValue] = useState(name ?? "");
  const [msg, setMsg] = useState<Msg>(null);
  const [fieldError, setFieldError] = useState<string | undefined>();
  const [pending, start] = useTransition();
  return (
    <form
      noValidate
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        const v = value.trim();
        setMsg(null);
        if (v.length < 1 || v.length > 80) {
          setFieldError(s.nameInvalid);
          return;
        }
        setFieldError(undefined);
        start(async () => {
          const r = await updateName(v).catch(networkFail);
          setMsg(r.ok ? { ok: true, text: s.settingSaved } : { ok: false, text: errorText(errors, r.code) });
        });
      }}
    >
      <Field label={s.nameLabel} htmlFor={id} hint={s.nameHint} error={fieldError}>
        <Input id={id} value={value} maxLength={80} autoComplete="name" invalid={!!fieldError} onChange={(e) => setValue(e.target.value)} />
      </Field>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={pending} aria-busy={pending || undefined}>{pending ? s.saving : s.saveChanges}</Button>
        <Status msg={msg} />
      </div>
    </form>
  );
}

export function LanguageSetting({ lang, s, errors }: { lang: "az" | "ru"; s: AccountStrings; errors: AccountErrorStrings }) {
  const [value, setValue] = useState(lang);
  const [msg, setMsg] = useState<Msg>(null);
  const [, start] = useTransition();
  return (
    <div className="flex flex-col gap-2">
      <Segmented
        label={s.languageSection}
        value={value}
        options={[
          { value: "az", label: s.langAz },
          { value: "ru", label: s.langRu },
        ]}
        onChange={(v) => {
          setValue(v);
          setMsg(null);
          start(async () => {
            const r = await setLanguage(v).catch(networkFail);
            if (!r.ok) setMsg({ ok: false, text: errorText(errors, r.code) });
          });
        }}
      />
      <Status msg={msg} />
    </div>
  );
}

const SCALES = [1, 1.15, 1.3] as const;

export function FontSetting({ scale, s, errors }: { scale: number; s: AccountStrings; errors: AccountErrorStrings }) {
  const initial = SCALES.reduce((best, x) => (Math.abs(x - scale) < Math.abs(best - scale) ? x : best), 1 as number);
  const [value, setValue] = useState(String(initial));
  const [msg, setMsg] = useState<Msg>(null);
  const [, start] = useTransition();
  return (
    <div className="flex flex-col gap-3">
      <Segmented
        label={s.fontSection}
        value={value}
        options={[
          { value: "1", label: s.fontNormal },
          { value: "1.15", label: s.fontLarge },
          { value: "1.3", label: s.fontXLarge },
        ]}
        onChange={(v) => {
          setValue(v);
          setMsg(null);
          start(async () => {
            const r = await setFontScale(Number(v)).catch(networkFail);
            setMsg(r.ok ? { ok: true, text: s.settingSaved } : { ok: false, text: errorText(errors, r.code) });
          });
        }}
      />
      <p className="rounded-2xl bg-ground p-4 text-ink" style={{ fontSize: `${17 * Number(value)}px` }}>{s.fontPreview}</p>
      <Status msg={msg} />
    </div>
  );
}

export function NotificationPrefs({
  prefs,
  labels,
  errors,
}: {
  prefs: Record<string, boolean>;
  labels: { type: string; label: string }[];
  errors: AccountErrorStrings;
}) {
  const [state, setState] = useState(prefs);
  const [msg, setMsg] = useState<Msg>(null);
  const [, start] = useTransition();
  return (
    <div className="flex flex-col gap-1">
      <ul className="divide-y divide-line">
        {labels.map(({ type, label }) => {
          const on = state[type] ?? true;
          return (
            <li key={type}>
              <label className="flex min-h-14 cursor-pointer items-center gap-4 py-2">
                <span className="flex-1 text-base font-medium">{label}</span>
                <input
                  type="checkbox"
                  role="switch"
                  checked={on}
                  onChange={(e) => {
                    const enabled = e.target.checked;
                    setState((p) => ({ ...p, [type]: enabled }));
                    setMsg(null);
                    start(async () => {
                      const r = await setNotificationPref(type, enabled).catch(networkFail);
                      if (!r.ok) {
                        setState((p) => ({ ...p, [type]: !enabled }));
                        setMsg({ ok: false, text: errorText(errors, r.code) });
                      }
                    });
                  }}
                  className="peer sr-only"
                />
                <span
                  aria-hidden="true"
                  className="relative h-8 w-14 shrink-0 rounded-full bg-line-strong transition peer-checked:bg-field peer-focus-visible:outline peer-focus-visible:outline-3 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-field after:absolute after:left-1 after:top-1 after:size-6 after:rounded-full after:bg-white after:shadow after:transition peer-checked:after:translate-x-6"
                />
              </label>
            </li>
          );
        })}
      </ul>
      <Status msg={msg} />
    </div>
  );
}

export function DeleteAccount({ s, cancel, errors }: { s: AccountStrings; cancel: string; errors: AccountErrorStrings }) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <>
      <Button type="button" variant="ghost" className="w-fit text-danger hover:bg-[#fde7e4]" onClick={() => setOpen(true)}>
        {s.deleteAccount}
      </Button>
      <ConfirmDialog
        open={open}
        title={s.deleteAccountTitle}
        text={s.deleteAccountText}
        confirmLabel={s.deleteAccountYes}
        cancelLabel={cancel}
        danger
        pending={pending}
        error={error}
        onClose={() => {
          setOpen(false);
          setError(null);
        }}
        onConfirm={() =>
          start(async () => {
            try {
              const r = await deleteAccount();
              if (r && !r.ok) setError(errorText(errors, r.code));
            } catch (err) {
              // The redirect after a successful deletion arrives as an error too.
              unstable_rethrow(err);
              setError(errors.network);
            }
          })
        }
      />
    </>
  );
}
