"use client";

import { useRef, useState, useTransition } from "react";
import { uploadAvatar } from "@/lib/actions/account";
import { errorText, type AccountErrorStrings } from "@/i18n/account";
import { shrinkImage } from "./image";

export function AvatarUpload({
  avatarUrl,
  initials,
  labels,
  errors,
}: {
  avatarUrl: string | null;
  initials: string;
  labels: { change: string; uploading: string; saved: string };
  errors: AccountErrorStrings;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [url, setUrl] = useState(avatarUrl);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();

  function onPick(file: File | undefined) {
    if (!file) return;
    setMsg(null);
    start(async () => {
      try {
        const small = await shrinkImage(file, 800);
        const form = new FormData();
        form.append("avatar", small);
        const r = await uploadAvatar(form);
        if (r.ok) {
          setUrl(r.avatarUrl);
          setMsg({ ok: true, text: labels.saved });
        } else setMsg({ ok: false, text: errorText(errors, r.code) });
      } catch {
        // The action itself failed: usually a file over the server action body limit, or no connection.
        setMsg({ ok: false, text: errorText(errors, navigator.onLine ? "file_too_large" : "network") });
      }
      if (input.current) input.current.value = "";
    });
  }

  return (
    <div className="flex flex-col items-center gap-2">
      <div className="relative size-24 overflow-hidden rounded-full bg-[#e9dec7]">
        {url ? (
          <img src={url} alt="" className="size-full object-cover" />
        ) : (
          <span aria-hidden="true" className="grid size-full place-items-center text-3xl font-extrabold text-ink-2">{initials}</span>
        )}
        {pending && <span className="absolute inset-0 animate-pulse bg-white/60" aria-hidden="true" />}
      </div>
      <label className="inline-flex min-h-11 cursor-pointer items-center rounded-xl px-3 text-base font-bold text-field hover:bg-field-soft has-[:focus-visible]:outline has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-field">
        {pending ? labels.uploading : labels.change}
        <input ref={input} type="file" accept="image/*" className="sr-only" disabled={pending} onChange={(e) => onPick(e.target.files?.[0])} />
      </label>
      <p aria-live="polite" className={`min-h-5 text-center text-sm font-semibold ${msg?.ok ? "text-field" : "text-danger"}`}>{msg?.text}</p>
    </div>
  );
}
