"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { InboxCounts } from "./types";

/** "Mesajlar N" / "Bildirişlər N" switch at the top of the inbox. */
export function InboxTabs({ counts, labels }: { counts: InboxCounts; labels: { messages: string; notifications: string; nav: string; unread: string } }) {
  const onNotifications = usePathname()?.startsWith("/gelenler/bildirisler") ?? false;
  const tabs = [
    { href: "/gelenler", label: labels.messages, count: counts.messages, active: !onNotifications },
    { href: "/gelenler/bildirisler", label: labels.notifications, count: counts.notifications, active: onNotifications },
  ];
  return (
    <nav aria-label={labels.nav} className="grid grid-cols-2 gap-1 rounded-2xl bg-[#e3e9df] p-1 sm:inline-grid sm:min-w-[400px]">
      {tabs.map((t) => (
        <Link
          key={t.href}
          href={t.href}
          aria-current={t.active ? "page" : undefined}
          className={`flex h-12 items-center justify-center gap-2 rounded-xl px-3 text-base font-bold transition ${t.active ? "bg-white text-ink shadow-sm" : "text-ink-2 hover:bg-white/60"}`}
        >
          {t.label}
          {t.count > 0 && (
            <span className={`grid h-6 min-w-6 place-items-center rounded-full px-1.5 text-[12px] font-extrabold ${t.active ? "bg-field text-white" : "bg-danger text-white"}`}>
              <span aria-hidden="true">{t.count > 99 ? "99+" : t.count}</span>
              <span className="sr-only">{`${t.count} ${labels.unread}`}</span>
            </span>
          )}
        </Link>
      ))}
    </nav>
  );
}
