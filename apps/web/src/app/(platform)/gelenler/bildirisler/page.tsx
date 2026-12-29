import { Suspense } from "react";
import { NotificationList } from "@/components/chat/NotificationList";
import { nullOrEndSession } from "@/components/chat/server";
import type { NotificationsPage } from "@/components/chat/types";
import { getLang, t } from "@/i18n";
import { inbox } from "@/i18n/inbox";
import { serverApi } from "@/lib/server/api";
import { requireSession } from "@/lib/server/session";

async function Notifications() {
  await requireSession("/gelenler/bildirisler");
  const [s, lang] = await Promise.all([t(inbox), getLang()]);
  const page = await serverApi<NotificationsPage>("/me/notifications?limit=20").catch(nullOrEndSession);
  if (!page) return <p role="alert" className="rounded-[var(--radius-card)] border border-line bg-white px-6 py-14 text-center text-base text-ink-2">{s.errorLoad}</p>;
  return <NotificationList initial={page} s={s} lang={lang} />;
}

/** /gelenler/bildirisler — notifications with read/unread state. */
export default function NotificationsRoute() {
  return (
    <div className="mx-auto w-full max-w-[820px]">
      <Suspense fallback={<div className="h-96 animate-pulse rounded-[var(--radius-card)] bg-line" />}>
        <Notifications />
      </Suspense>
    </div>
  );
}
