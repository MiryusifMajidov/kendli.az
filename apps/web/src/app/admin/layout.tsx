import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import Link from "next/link";
import { Logo } from "@/components/Logo";
import { AdminNav } from "@/components/admin/AdminNav";
import { ErrorState, Skeleton } from "@/components/admin/ui";
import { getAdminMe, isStaff } from "@/components/admin/data";
import { admin } from "@/i18n/admin";
import { t } from "@/i18n";
import { requireSession } from "@/lib/server/session";
import { ServerApiError } from "@/lib/server/api";

export const metadata: Metadata = {
  title: "Moderator paneli",
  robots: { index: false, follow: false },
};

/** Signed-in staff only: guests go to the login page, other users get a plain 403 screen. */
async function AdminGate({ children }: { children: ReactNode }) {
  await requireSession("/admin");
  const s = await t(admin);
  let me: Awaited<ReturnType<typeof getAdminMe>> | null = null;
  let failed = false;
  try {
    me = await getAdminMe();
  } catch (e) {
    if (e instanceof ServerApiError && e.status === 401) redirect("/giris?next=%2Fadmin");
    // A blocked account (403) is treated like a non-staff user; anything else is a load failure.
    if (!(e instanceof ServerApiError && e.status === 403)) failed = true;
  }

  const header = (
    <header className="border-b border-line bg-white">
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <div className="flex items-center gap-3">
          <Logo href="/" />
          <span className="rounded-lg bg-field-soft px-2.5 py-1 text-sm font-bold text-field-dark">{s.panelTitle}</span>
        </div>
        <Link href="/" className="inline-flex min-h-11 items-center rounded-xl px-3 text-base font-semibold text-field hover:bg-field-soft">
          {s.backToSite}
        </Link>
      </div>
    </header>
  );

  if (failed) {
    return (
      <>
        {header}
        <main className="mx-auto max-w-xl px-4 py-16">
          <ErrorState>{s.loadError}</ErrorState>
        </main>
      </>
    );
  }

  if (!me || !isStaff(me)) {
    return (
      <>
        {header}
        <main className="mx-auto flex max-w-xl flex-col items-center gap-4 px-4 py-16 text-center">
          <p className="text-6xl font-extrabold text-line-strong" aria-hidden="true">403</p>
          <h1 className="text-2xl font-extrabold text-ink">{s.forbiddenTitle}</h1>
          <p className="text-lg text-ink-2">{s.forbiddenText}</p>
          <Link href="/" className="inline-flex h-12 items-center rounded-2xl bg-field px-5 text-base font-bold text-white hover:bg-field-dark">
            {s.backToSite}
          </Link>
        </main>
      </>
    );
  }

  const nav = [
    { href: "/admin", label: s.navPending },
    { href: "/admin/son", label: s.navRecent },
    { href: "/admin/sikayetler", label: s.navReports },
    { href: "/admin/diger", label: s.navOther },
    { href: "/admin/tesdiq", label: s.navVerifications },
    { href: "/admin/novler", label: s.navTypes },
  ];

  return (
    <>
      {header}
      <div className="mx-auto grid max-w-[1440px] gap-6 px-4 py-6 sm:px-6 lg:grid-cols-[240px_minmax(0,1fr)]">
        <aside>
          <AdminNav items={nav} label={s.navLabel} />
        </aside>
        <main className="min-w-0">{children}</main>
      </div>
    </>
  );
}

export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-dvh bg-ground">
      <Suspense
        fallback={
          <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6">
            <Skeleton />
          </div>
        }
      >
        <AdminGate>{children}</AdminGate>
      </Suspense>
    </div>
  );
}
