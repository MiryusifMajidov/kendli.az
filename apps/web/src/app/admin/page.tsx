import { Suspense } from "react";
import { t } from "@/i18n";
import { admin } from "@/i18n/admin";
import { PageTitle, Skeleton } from "@/components/admin/ui";
import { ListingQueue } from "@/components/admin/ListingQueue";

async function Title() {
  const s = await t(admin);
  return <PageTitle title={s.pendingTitle} intro={s.pendingIntro} />;
}

/** "Yoxlanılacaq elanlar": live listings the automatic checks flagged and listings hidden by reports. */
export default function PendingPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return (
    <>
      <Suspense fallback={<div className="mb-6 h-9 w-64 animate-pulse rounded-xl bg-line" />}>
        <Title />
      </Suspense>
      <Suspense fallback={<Skeleton />}>
        <ListingQueue searchParams={searchParams} source="pending" basePath="/admin" />
      </Suspense>
    </>
  );
}
