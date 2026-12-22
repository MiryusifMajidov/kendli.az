import { Suspense } from "react";
import { VerificationImage } from "@/components/admin/VerificationImage";
import { serverApi } from "@/lib/server/api";
import { getLang, t } from "@/i18n";
import { admin } from "@/i18n/admin";
import { VerifiedMark } from "@/components/ui/Badge";
import { Card, EmptyState, ErrorState, PageTitle, Pager, Skeleton } from "@/components/admin/ui";
import { VerificationDecision } from "@/components/admin/VerificationDecision";
import { formatDate, getStaff, parseCursor } from "@/components/admin/data";

interface VerificationRequest {
  id: string;
  status: string;
  reason: string | null;
  createdAt: string;
  user: { id: string; name: string | null; phone: string | null; verifiedLevel: number };
}

async function Requests({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  if (!(await getStaff())) return null;
  const cursor = parseCursor((await searchParams).cursor);
  const [s, lang] = await Promise.all([t(admin), getLang()]);

  let data: { items: VerificationRequest[]; nextCursor: string | null };
  try {
    data = await serverApi(`/admin/verifications?status=pending${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`);
  } catch {
    return <ErrorState>{s.loadError}</ErrorState>;
  }
  if (data.items.length === 0 && !cursor) return <EmptyState>{s.verificationsEmpty}</EmptyState>;

  return (
    <>
      <ul className="flex flex-col gap-6">
        {data.items.map((v) => (
          <li key={v.id}>
            <Card>
              <article aria-labelledby={`v-${v.id}`} className="flex flex-col gap-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex flex-col gap-1">
                    <h2 id={`v-${v.id}`} className="flex items-center gap-1.5 text-xl font-extrabold text-ink">
                      {v.user.name ?? s.noName}
                      {v.user.verifiedLevel >= 2 && <VerifiedMark label={s.verified} />}
                    </h2>
                    <p className="text-base text-ink-2">
                      {v.user.phone ? <a href={`tel:${v.user.phone}`} className="font-semibold text-field hover:underline">{v.user.phone}</a> : s.noPhone}
                      {" · "}
                      {s.currentLevel}: {v.user.verifiedLevel}
                    </p>
                  </div>
                  <p className="text-sm text-muted">{s.requested}: {formatDate(v.createdAt, lang, true)}</p>
                </div>

                <div className="grid gap-4 md:grid-cols-2">
                  {(["front", "selfie"] as const).map((side) => {
                    const label = side === "front" ? s.frontImage : s.selfieImage;
                    const src = `/admin/verification-image/${v.id}/${side}`;
                    return (
                      <figure key={side} className="flex flex-col gap-2">
                        <VerificationImage src={src} alt={`${label}: ${v.user.name ?? s.noName}`} missingLabel={s.imageMissing} />
                        <figcaption className="text-base font-semibold text-ink">{label}</figcaption>
                      </figure>
                    );
                  })}
                </div>

                <VerificationDecision id={v.id} s={s} />
              </article>
            </Card>
          </li>
        ))}
      </ul>
      <Pager basePath="/admin/tesdiq" nextCursor={data.nextCursor} hasCursor={!!cursor} nextLabel={s.nextPage} firstLabel={s.firstPage} />
    </>
  );
}

async function Title() {
  const s = await t(admin);
  return <PageTitle title={s.verificationsTitle} intro={s.verificationsIntro} />;
}

export default function VerificationsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return (
    <>
      <Suspense fallback={<div className="mb-6 h-9 w-64 animate-pulse rounded-xl bg-line" />}>
        <Title />
      </Suspense>
      <Suspense fallback={<Skeleton />}>
        <Requests searchParams={searchParams} />
      </Suspense>
    </>
  );
}
