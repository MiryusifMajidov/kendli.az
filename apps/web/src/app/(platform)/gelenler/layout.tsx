import { Suspense } from "react";
import { InboxTabs } from "@/components/chat/InboxTabs";
import { getInboxCounts } from "@/components/chat/server";
import { t } from "@/i18n";
import { inbox } from "@/i18n/inbox";
import { requireSession } from "@/lib/server/session";

async function Heading() {
  const s = await t(inbox);
  return <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">{s.title}</h1>;
}

async function Tabs() {
  await requireSession("/gelenler");
  const [s, counts] = await Promise.all([t(inbox), getInboxCounts()]);
  return <InboxTabs counts={counts} labels={{ messages: s.tabMessages, notifications: s.tabNotifications, nav: s.tabsLabel, unread: s.unread }} />;
}

/** Inbox shell: title and the Mesajlar / Bildirişlər tabs; each tab renders its own content below. */
export default function InboxLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Suspense fallback={<div className="h-9 w-40 animate-pulse rounded-lg bg-line" />}>
          <Heading />
        </Suspense>
        <Suspense fallback={<div className="h-14 w-full animate-pulse rounded-2xl bg-line sm:w-[400px]" />}>
          <Tabs />
        </Suspense>
      </div>
      {children}
    </div>
  );
}
