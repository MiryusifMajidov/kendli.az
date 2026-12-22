import type { Metadata } from "next";
import { Suspense } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getSession, SUGGESTED_NAME_COOKIE } from "@/lib/server/session";
import { safeNext } from "@/lib/safe-next";
import { t } from "@/i18n";
import { account, accountErrors } from "@/i18n/account";
import { FirstNameForm } from "@/components/account/FirstNameForm";

export const metadata: Metadata = { title: "Adınız · Ваше имя", robots: { index: false } };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

async function NameStep({ searchParams }: Props) {
  const next = safeNext((await searchParams).next);
  if (!(await getSession())) redirect(`/giris?next=${encodeURIComponent(next)}`);
  const [s, errors, jar] = await Promise.all([t(account), t(accountErrors), cookies()]);
  return (
    <>
      <h1 className="text-[28px] font-extrabold tracking-tight sm:text-[32px]">{s.nameStepTitle}</h1>
      <p className="mb-6 mt-2 text-[17px] leading-relaxed text-ink-2">{s.nameStepLead}</p>
      <FirstNameForm suggested={jar.get(SUGGESTED_NAME_COOKIE)?.value ?? ""} next={next} s={s} errors={errors} />
    </>
  );
}

/** /giris/ad — shown once, right after the first sign-in with Google. */
export default function NameStepPage({ searchParams }: Props) {
  return (
    <div className="mx-auto w-full max-w-[520px] py-4 sm:py-10">
      <div className="rounded-[var(--radius-card)] border border-line bg-white p-5 sm:p-8">
        <Suspense fallback={<div className="h-[320px] animate-pulse rounded-2xl bg-ground" />}>
          <NameStep searchParams={searchParams} />
        </Suspense>
      </div>
    </div>
  );
}
