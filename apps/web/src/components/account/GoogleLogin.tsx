"use client";

import Script from "next/script";
import { unstable_rethrow } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { loginWithGoogle } from "@/lib/actions/auth";
import { Button } from "@/components/ui/Button";
import { errorText, type AccountErrorStrings, type AccountStrings } from "@/i18n/account";

interface GoogleId {
  initialize(options: { client_id: string; ux_mode: "popup"; callback: (r: { credential?: string }) => void }): void;
  renderButton(
    parent: HTMLElement,
    options: { type: "standard"; theme: "outline"; size: "large"; text: "signin_with"; shape: "rectangular"; width: number; locale: string },
  ): void;
}

declare global {
  interface Window {
    google?: { accounts?: { id?: GoogleId } };
  }
}

/** Google draws its largest button 40px high and 200–400px wide; it is scaled up to a 50px touch target. */
const SCALE = 1.25;
const SCRIPT_TIMEOUT_MS = 15_000;

/** "Daxil ol" through Google Identity Services: Google's own button opens a popup and hands back an ID token. */
export function GoogleLogin({ clientId, next, lang, s, errors }: {
  clientId: string;
  next: string;
  lang: "az" | "ru";
  s: AccountStrings;
  errors: AccountErrorStrings;
}) {
  const [script, setScript] = useState<"loading" | "ready" | "failed">("loading");
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const box = useRef<HTMLDivElement>(null);
  const holder = useRef<HTMLDivElement>(null);

  // A blocked script on a weak connection may neither load nor fail.
  useEffect(() => {
    if (script !== "loading") return;
    const timer = setTimeout(() => setScript("failed"), SCRIPT_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [script]);

  useEffect(() => {
    const google = window.google?.accounts?.id;
    const outer = box.current;
    const inner = holder.current;
    if (script !== "ready" || !google || !outer || !inner) return;
    google.initialize({
      client_id: clientId,
      ux_mode: "popup",
      callback: ({ credential }) => {
        setErrorCode(null);
        start(async () => {
          try {
            const r = await loginWithGoogle(credential ?? "", next);
            if (r && !r.ok) setErrorCode(r.code);
          } catch (e) {
            // A successful login ends in a redirect, which Next.js delivers as an error.
            unstable_rethrow(e);
            setErrorCode("network");
          }
        });
      },
    });
    let drawn = 0;
    const observer = new ResizeObserver(() => {
      const width = Math.round(Math.min(400, Math.max(200, outer.clientWidth / SCALE)));
      if (outer.clientWidth === 0 || width === drawn) return;
      drawn = width;
      inner.replaceChildren();
      google.renderButton(inner, { type: "standard", theme: "outline", size: "large", text: "signin_with", shape: "rectangular", width, locale: lang });
    });
    observer.observe(outer);
    return () => {
      observer.disconnect();
      inner.replaceChildren();
    };
  }, [script, clientId, next, lang]);

  return (
    <div className="flex flex-col gap-3">
      <Script
        src="https://accounts.google.com/gsi/client"
        onReady={() => setScript(window.google?.accounts?.id ? "ready" : "failed")}
        onError={() => setScript("failed")}
      />
      {script === "failed" ? (
        <LoginProblem text={s.googleScriptFailed} retry={s.tryAgain} />
      ) : (
        <div ref={box} aria-busy={script === "loading" || pending || undefined} className="relative flex h-[50px] justify-center">
          <div ref={holder} className="h-10 shrink-0 origin-top" style={{ transform: `scale(${SCALE})` }} />
          {(script === "loading" || pending) && (
            <p role="status" className="absolute inset-0 grid place-items-center rounded-2xl bg-ground text-base font-semibold text-ink-2">
              {pending ? s.googleSigningIn : s.googleLoading}
            </p>
          )}
        </div>
      )}
      {errorCode && <p role="alert" className="text-base font-semibold text-danger">{errorText(errors, errorCode)}</p>}
    </div>
  );
}

/** Login cannot be offered right now; reloading the page fetches the settings and Google's script again. */
export function LoginProblem({ text, retry }: { text: string; retry: string }) {
  return (
    <div role="alert" className="flex flex-col items-start gap-3 rounded-2xl bg-[#fff1d6] p-4 text-base font-semibold leading-snug text-[#7a4e00]">
      <p>{text}</p>
      <Button type="button" variant="secondary" onClick={() => window.location.reload()}>{retry}</Button>
    </div>
  );
}
