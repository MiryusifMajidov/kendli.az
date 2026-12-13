import { SiteHeader } from "@/components/SiteHeader";

export default function PlatformLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto max-w-[1280px] px-4 py-6 sm:px-5">{children}</main>
    </>
  );
}
