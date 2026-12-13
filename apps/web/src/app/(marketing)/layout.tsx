import { Suspense } from "react";
import { MarketingFooter } from "@/components/marketing/MarketingFooter";
import { MarketingHeader, MarketingHeaderShell } from "@/components/marketing/MarketingHeader";

export default function MarketingLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <Suspense fallback={<MarketingHeaderShell />}>
        <MarketingHeader />
      </Suspense>
      <main id="main">{children}</main>
      <Suspense fallback={<div className="h-64 border-t border-line bg-white" />}>
        <MarketingFooter />
      </Suspense>
    </>
  );
}
