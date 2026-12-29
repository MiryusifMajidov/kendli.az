"use client";

import { useState, useSyncExternalStore } from "react";
import { Button, buttonClass } from "@/components/ui/Button";
import type { AccountStrings } from "@/i18n/account";
import { chromeLink, isInAppBrowser } from "@/lib/in-app-browser";

const noChanges = () => () => {};

/** Shown above Google's button inside Facebook, Instagram and similar apps, where Google refuses to sign in. The button stays, in case the check is wrong. */
export function InAppBrowserNote({ s }: { s: AccountStrings }) {
  const inApp = useSyncExternalStore(noChanges, () => isInAppBrowser(navigator.userAgent), () => false);
  const [copied, setCopied] = useState<boolean | null>(null);
  if (!inApp) return null;

  const href = window.location.href;
  const chrome = chromeLink(navigator.userAgent, href);

  async function copy() {
    try {
      await navigator.clipboard.writeText(href);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="mb-5 flex flex-col gap-3 rounded-2xl bg-[#fff1d6] p-4 text-base leading-snug text-[#7a4e00]">
      <p className="font-extrabold">{s.inAppTitle}</p>
      <p>{s.inAppText}</p>
      <div className="flex flex-wrap gap-3">
        <Button type="button" variant="secondary" onClick={() => void copy()}>{s.inAppCopy}</Button>
        {chrome && <a href={chrome} className={buttonClass("secondary")}>{s.inAppOpenChrome}</a>}
      </div>
      <div role="status">
        {copied === true && <p className="font-semibold">{s.inAppCopied}</p>}
        {copied === false && (
          <>
            <p className="font-semibold">{s.inAppCopyFailed}</p>
            <p className="mt-1 select-all break-all text-ink">{href}</p>
          </>
        )}
      </div>
    </div>
  );
}
