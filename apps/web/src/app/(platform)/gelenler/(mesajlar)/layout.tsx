import { Suspense } from "react";
import { ChatSocketProvider } from "@/components/chat/ChatSocket";
import { ConversationList, InboxPanes } from "@/components/chat/ConversationList";
import { getConversations, nullOrEndSession } from "@/components/chat/server";
import { getLang, t } from "@/i18n";
import { inbox } from "@/i18n/inbox";
import { requireSession } from "@/lib/server/session";

async function Messages({ children }: { children: React.ReactNode }) {
  const session = await requireSession("/gelenler");
  const [s, lang] = await Promise.all([t(inbox), getLang()]);
  const conversations = await getConversations().catch(nullOrEndSession);
  return (
    <ChatSocketProvider userId={session.userId}>
      <InboxPanes
        list={
          conversations ? (
            <ConversationList initial={conversations} s={s} lang={lang} />
          ) : (
            <p role="alert" className="px-6 py-14 text-center text-base text-ink-2">{s.errorLoad}</p>
          )
        }
      >
        {children}
      </InboxPanes>
    </ChatSocketProvider>
  );
}

function Skeleton() {
  return (
    <div className="grid overflow-hidden rounded-[var(--radius-card)] border border-line bg-white lg:grid-cols-[360px_minmax(0,1fr)]">
      <div className="flex flex-col gap-1 p-3 lg:border-r lg:border-line">
        {[0, 1, 2, 3, 4].map((i) => (
          <div key={i} className="flex gap-3 p-2">
            <div className="size-14 animate-pulse rounded-xl bg-line" />
            <div className="flex flex-1 flex-col gap-2 pt-1">
              <div className="h-4 w-2/3 animate-pulse rounded bg-line" />
              <div className="h-3.5 w-full animate-pulse rounded bg-line" />
            </div>
          </div>
        ))}
      </div>
      <div className="hidden h-[calc(100dvh-260px)] min-h-[520px] lg:block" />
    </div>
  );
}

/** Messages tab: conversation list beside the open thread (one at a time on phones), sharing one realtime socket. */
export default function MessagesLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<Skeleton />}>
      <Messages>{children}</Messages>
    </Suspense>
  );
}
