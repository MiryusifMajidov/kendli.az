import { Suspense } from "react";
import type { Metadata } from "next";
import { InfoPageSkeleton, InfoPageView } from "@/components/marketing/InfoPageView";

export const metadata: Metadata = {
  title: "Hesabın silinməsi",
  description: "siftə.az hesabını necə silmək olar, hansı məlumatlar silinir və nə qalır.",
  alternates: { canonical: "/hesab-silme" },
};

export default function DeletionPage() {
  return (
    <Suspense fallback={<InfoPageSkeleton />}>
      <InfoPageView page="deletion" />
    </Suspense>
  );
}
