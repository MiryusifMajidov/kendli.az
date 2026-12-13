import { Suspense } from "react";
import type { Metadata } from "next";
import { InfoPageSkeleton, InfoPageView } from "@/components/marketing/InfoPageView";

export const metadata: Metadata = {
  title: "Haqqımızda",
  description: "kəndli.az nədir, kimin üçündür və elanlar necə yoxlanılır.",
  alternates: { canonical: "/haqqimizda" },
};

export default function AboutPage() {
  return (
    <Suspense fallback={<InfoPageSkeleton />}>
      <InfoPageView page="about" />
    </Suspense>
  );
}
