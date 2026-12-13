import { Suspense } from "react";
import type { Metadata } from "next";
import { InfoPageSkeleton, InfoPageView } from "@/components/marketing/InfoPageView";

export const metadata: Metadata = {
  title: "Qaydalar",
  description: "kəndli.az-da elan qaydaları: nə olar, nə olmaz, düzgün qiymət, real şəkillər, VIP.",
  alternates: { canonical: "/qaydalar" },
};

export default function RulesPage() {
  return (
    <Suspense fallback={<InfoPageSkeleton />}>
      <InfoPageView page="rules" />
    </Suspense>
  );
}
