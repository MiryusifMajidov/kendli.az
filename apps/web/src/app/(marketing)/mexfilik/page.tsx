import { Suspense } from "react";
import type { Metadata } from "next";
import { InfoPageSkeleton, InfoPageView } from "@/components/marketing/InfoPageView";

export const metadata: Metadata = {
  title: "Məxfilik",
  description: "kəndli.az hansı məlumatları toplayır, nə üçün istifadə edir və necə saxlayır.",
  alternates: { canonical: "/mexfilik" },
};

export default function PrivacyPage() {
  return (
    <Suspense fallback={<InfoPageSkeleton />}>
      <InfoPageView page="privacy" />
    </Suspense>
  );
}
