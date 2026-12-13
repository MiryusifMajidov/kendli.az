import { Suspense } from "react";
import type { Metadata } from "next";
import { FaqView, InfoPageSkeleton } from "@/components/marketing/InfoPageView";

export const metadata: Metadata = {
  title: "Kömək",
  description: "Elan necə yerləşdirilir, vahid qiyməti necə hesablanır, satıcı ilə necə əlaqə saxlanılır və digər suallar.",
  alternates: { canonical: "/komek" },
};

export default function HelpPage() {
  return (
    <Suspense fallback={<InfoPageSkeleton />}>
      <FaqView />
    </Suspense>
  );
}
