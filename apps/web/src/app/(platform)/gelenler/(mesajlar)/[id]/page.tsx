import { Suspense } from "react";
import { notFound } from "next/navigation";
import { getConversations, nullOrEndSession } from "@/components/chat/server";
import { Thread } from "@/components/chat/Thread";
import type { ConversationSummary, MessagesPage } from "@/components/chat/types";
import { getLang, t } from "@/i18n";
import { inbox } from "@/i18n/inbox";
import { serverApi, ServerApiError } from "@/lib/server/api";
import { requireSession } from "@/lib/server/session";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function ThreadLoader({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await requireSession(`/gelenler/${id}`);
  if (!UUID.test(id)) notFound();
  const [s, lang] = await Promise.all([t(inbox), getLang()]);
  let data: [ConversationSummary[], MessagesPage] | null = null;
  try {
    data = await Promise.all([getConversations(), serverApi<MessagesPage>(`/conversations/${id}/messages`)]);
  } catch (e) {
    if (!(e instanceof ServerApiError)) throw e;
    if (e.status === 404 || e.status === 400) notFound();
    nullOrEndSession(e);
  }
  if (!data) return <p role="alert" className="px-6 py-14 text-center text-base text-ink-2">{s.errorLoad}</p>;
  const conversation = data[0].find((c) => c.id === id);
  if (!conversation) notFound();
  return <Thread key={id} conversation={conversation} initialPage={data[1]} s={s} lang={lang} />;
}

function ThreadSkeleton() {
  return (
    <div className="flex h-[calc(100dvh-300px)] min-h-[440px] flex-col gap-3 p-4 lg:h-[calc(100dvh-260px)] lg:min-h-[520px]">
      <div className="h-12 w-1/2 animate-pulse rounded-xl bg-line" />
      <div className="h-16 animate-pulse rounded-2xl bg-line" />
      <div className="mt-auto h-12 w-2/3 animate-pulse self-start rounded-2xl bg-line" />
      <div className="h-12 w-1/2 animate-pulse self-end rounded-2xl bg-line" />
    </div>
  );
}

/** /gelenler/[id] — one conversation. */
export default function ConversationPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<ThreadSkeleton />}>
      <ThreadLoader params={params} />
    </Suspense>
  );
}
