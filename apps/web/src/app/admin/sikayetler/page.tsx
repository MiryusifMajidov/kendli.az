import { Suspense } from "react";
import Link from "next/link";
import { serverApi } from "@/lib/server/api";
import { getLang, t } from "@/i18n";
import { admin, type AdminStrings } from "@/i18n/admin";
import { Card, EmptyState, ErrorState, PageTitle, Pager, Skeleton } from "@/components/admin/ui";
import { BlockUser } from "@/components/admin/BlockUser";
import { ReportDecision } from "@/components/admin/ReportDecision";
import { formatDate, getStaff, parseCursor } from "@/components/admin/data";

type TargetType = "listing" | "comment" | "user" | "message";

interface Report {
  id: string;
  reporterId: string;
  targetType: TargetType;
  targetId: string;
  targetUser: { id: string; name: string | null; phone: string | null; blockedAt: string | null };
  reason: string;
  note: string | null;
  status: string;
  createdAt: string;
  /** The reported comment or message itself; null for other targets and when it no longer exists. */
  content:
    | null
    | { kind: "comment"; text: string; listingId: string }
    | { kind: "message"; messageType: string; text: string | null; mediaUrl: string | null };
}

const TARGET_KEYS: Record<TargetType, keyof AdminStrings> = {
  listing: "targetListing",
  comment: "targetComment",
  user: "targetUser",
  message: "targetMessage",
};
const CONSEQUENCE_KEYS: Record<TargetType, keyof AdminStrings> = {
  listing: "upholdListing",
  comment: "upholdComment",
  user: "upholdUser",
  message: "upholdMessage",
};
const REASON_KEYS: Record<string, keyof AdminStrings> = {
  fraud: "reasonFraud",
  fake: "reasonFake",
  sold: "reasonSold",
  wrong_price: "reasonWrongPrice",
  wrong_category: "reasonWrongCategory",
  offensive: "reasonOffensive",
  other: "reasonOther",
};

interface Group {
  key: string;
  targetType: TargetType;
  targetId: string;
  targetUser: Report["targetUser"];
  content: Report["content"];
  reports: Report[];
}

/** Groups one page of reports by target, keeping the newest-first order of the first report in each group. */
function groupByTarget(items: Report[]): Group[] {
  const map = new Map<string, Group>();
  for (const r of items) {
    const key = `${r.targetType}:${r.targetId}`;
    let g = map.get(key);
    if (!g) {
      g = { key, targetType: r.targetType, targetId: r.targetId, targetUser: r.targetUser, content: r.content, reports: [] };
      map.set(key, g);
    }
    g.reports.push(r);
  }
  return [...map.values()].sort((a, b) => b.reports.length - a.reports.length);
}

/** What was reported, so the moderator does not decide blind. */
function ReportedContent({ content, s }: { content: Report["content"]; s: AdminStrings }) {
  return (
    <div>
      <h3 className="mb-1 text-sm font-semibold text-muted">{s.reportedContent}</h3>
      <div className="flex flex-col gap-2 rounded-xl border border-line p-3 text-base text-ink">
        {content?.text && <p className="whitespace-pre-line break-words">{content.text}</p>}
        {content?.kind === "message" && content.mediaUrl && content.messageType === "voice" && (
          <audio controls preload="none" src={content.mediaUrl} aria-label={s.reportedVoice} className="w-full max-w-md" />
        )}
        {content?.kind === "message" && content.mediaUrl && content.messageType === "image" && (
          <img src={content.mediaUrl} alt={s.reportedImage} loading="lazy" className="max-h-80 w-fit max-w-full rounded-xl" />
        )}
        {!content?.text && !(content?.kind === "message" && content.mediaUrl) && <p className="text-muted">{s.contentGone}</p>}
      </div>
    </div>
  );
}

async function Reports({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const me = await getStaff();
  if (!me) return null;
  const cursor = parseCursor((await searchParams).cursor);
  const [s, lang] = await Promise.all([t(admin), getLang()]);

  let data: { items: Report[]; nextCursor: string | null };
  try {
    data = await serverApi(`/admin/reports?status=open${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`);
  } catch {
    return <ErrorState>{s.loadError}</ErrorState>;
  }
  if (data.items.length === 0 && !cursor) return <EmptyState>{s.reportsEmpty}</EmptyState>;

  return (
    <>
      <ul className="flex flex-col gap-4">
        {groupByTarget(data.items).map((g) => {
          const listingId = g.targetType === "listing" ? g.targetId : g.content?.kind === "comment" ? g.content.listingId : null;
          // Blocking is for administrators; upholding a report about a user already blocks the account.
          const canBlock = me.role === "admin" && g.targetType !== "user" && !g.targetUser.blockedAt && g.targetUser.id !== me.id;
          const reasons = new Map<string, number>();
          for (const r of g.reports) reasons.set(r.reason, (reasons.get(r.reason) ?? 0) + 1);
          const notes = g.reports.filter((r) => r.note?.trim());
          return (
            <li key={g.key}>
              <Card>
                <article aria-labelledby={`g-${g.key}`} className="flex flex-col gap-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex flex-col gap-1">
                      <h2 id={`g-${g.key}`} className="text-xl font-extrabold text-ink">{s[TARGET_KEYS[g.targetType]]}</h2>
                      <p className="text-base text-ink-2">
                        {s.reportedUser}: <span className="font-semibold text-ink">{g.targetUser.name ?? s.noName}</span>
                        {" · "}
                        {g.targetUser.phone ? <a href={`tel:${g.targetUser.phone}`} className="font-semibold text-field hover:underline">{g.targetUser.phone}</a> : s.noPhone}
                        {g.targetUser.blockedAt && <span className="font-bold text-danger"> · {s.blocked}</span>}
                      </p>
                    </div>
                    <span className="inline-flex h-9 items-center rounded-full bg-[#fde7e4] px-3 text-base font-bold text-[#9a1c12]">
                      {s.reportCount}: {g.reports.length}
                    </span>
                  </div>

                  <ul className="flex flex-wrap gap-2">
                    {[...reasons].map(([reason, n]) => (
                      <li key={reason} className="rounded-full bg-ground px-3 py-1.5 text-[15px] font-semibold text-ink">
                        {s[REASON_KEYS[reason] ?? "reasonOther"]}{n > 1 ? ` × ${n}` : ""}
                      </li>
                    ))}
                  </ul>

                  {(g.targetType === "comment" || g.targetType === "message") && <ReportedContent content={g.content} s={s} />}

                  {notes.length > 0 && (
                    <div>
                      <h3 className="mb-1 text-sm font-semibold text-muted">{s.notes}</h3>
                      <ul className="flex flex-col gap-1.5">
                        {notes.map((r) => (
                          <li key={r.id} className="break-words rounded-xl bg-ground p-3 text-base text-ink">{r.note}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  <p className="text-sm text-muted">{s.lastReport}: {formatDate(g.reports[0].createdAt, lang, true)}</p>

                  {listingId && (
                    <Link href={`/elan/${listingId}`} target="_blank" className="inline-flex min-h-11 w-fit items-center text-base font-semibold text-field underline-offset-2 hover:underline">
                      {s.openListing}
                    </Link>
                  )}

                  {g.targetType === "user" && (
                    <Link href={`/satici/${g.targetId}`} target="_blank" className="inline-flex min-h-11 w-fit items-center text-base font-semibold text-field underline-offset-2 hover:underline">
                      {s.openProfile}
                    </Link>
                  )}

                  <ReportDecision reportId={g.reports[0].id} consequence={s[CONSEQUENCE_KEYS[g.targetType]]} s={s} />
                  {canBlock && <BlockUser userId={g.targetUser.id} name={g.targetUser.name ?? s.noName} s={s} />}
                </article>
              </Card>
            </li>
          );
        })}
      </ul>
      <Pager basePath="/admin/sikayetler" nextCursor={data.nextCursor} hasCursor={!!cursor} nextLabel={s.nextPage} firstLabel={s.firstPage} />
    </>
  );
}

async function Title() {
  const s = await t(admin);
  return <PageTitle title={s.reportsTitle} intro={s.reportsIntro} />;
}

export default function ReportsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return (
    <>
      <Suspense fallback={<div className="mb-6 h-9 w-64 animate-pulse rounded-xl bg-line" />}>
        <Title />
      </Suspense>
      <Suspense fallback={<Skeleton />}>
        <Reports searchParams={searchParams} />
      </Suspense>
    </>
  );
}
