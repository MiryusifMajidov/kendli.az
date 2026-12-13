import { Suspense } from "react";
import { t } from "@/i18n";
import { inbox } from "@/i18n/inbox";

async function Empty() {
  const s = await t(inbox);
  return (
    <div className="flex h-[calc(100dvh-260px)] min-h-[520px] flex-col items-center justify-center gap-3 px-6 text-center">
      <svg width="56" height="56" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="text-line-strong">
        <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
      </svg>
      <p className="text-lg font-bold">{s.pickConversation}</p>
      <p className="max-w-[36ch] text-base text-muted">{s.pickConversationHint}</p>
    </div>
  );
}

/** /gelenler — on wide screens the right pane waits for a conversation to be picked; phones show only the list. */
export default function InboxPage() {
  return (
    <Suspense fallback={null}>
      <Empty />
    </Suspense>
  );
}
