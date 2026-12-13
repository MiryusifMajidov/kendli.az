import type { Metadata } from "next";
import { Suspense } from "react";
import { requireSession } from "@/lib/server/session";
import { ReactionsPage } from "@/components/account/ReactionsPage";

export const metadata: Metadata = { title: "Bəyəndiklərim · Понравившиеся", robots: { index: false } };

type SearchParams = Record<string, string | string[] | undefined>;
type Props = { searchParams: Promise<SearchParams> };

async function Inner({ searchParams }: { searchParams: Promise<SearchParams> }) {
  await requireSession("/kabinet/beyendiklerim");
  const { cursor } = await searchParams;
  return <ReactionsPage kind="likes" basePath="/kabinet/beyendiklerim" cursor={typeof cursor === "string" && cursor.length <= 200 ? cursor : undefined} />;
}

export default function Page({ searchParams }: Props) {
  return (
    <Suspense fallback={<div className="h-[600px] animate-pulse rounded-[var(--radius-card)] bg-line" />}>
      <Inner searchParams={searchParams} />
    </Suspense>
  );
}
