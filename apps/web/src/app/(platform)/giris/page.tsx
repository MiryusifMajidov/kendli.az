import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getClientConfig } from "@/lib/server/config";
import { getSession } from "@/lib/server/session";
import { isSessionOver, serverApi } from "@/lib/server/api";
import { safeNext } from "@/lib/safe-next";
import { getLang, t } from "@/i18n";
import { account, accountErrors } from "@/i18n/account";
import { GoogleLogin, LoginProblem } from "@/components/account/GoogleLogin";
import { InAppBrowserNote } from "@/components/account/InAppBrowserNote";
import { LoginForm } from "@/components/account/LoginForm";

export const metadata: Metadata = { title: "Giriş · Вход", robots: { index: false } };

type SearchParams = Record<string, string | string[] | undefined>;
type Props = { searchParams: Promise<SearchParams> };

async function Login({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const next = safeNext((await searchParams).next);
  // A session the API refuses (ended on another device) must be able to log in again, not be sent back in a loop.
  if ((await getSession()) && !(await serverApi("/me").then(() => false, isSessionOver))) redirect(next);
  const [s, errors, lang, { login }] = await Promise.all([t(account), t(accountErrors), getLang(), getClientConfig()]);
  const { googleClientId, phone } = login;
  return (
    <>
      <h1 className="text-[28px] font-extrabold tracking-tight sm:text-[32px]">{s.loginTitle}</h1>
      {googleClientId ? (
        <>
          <p className="mb-6 mt-2 text-[17px] leading-relaxed text-ink-2">{s.loginGoogleLead}</p>
          <InAppBrowserNote s={s} />
          <GoogleLogin clientId={googleClientId} next={next} lang={lang} s={s} errors={errors} />
          <p className="mt-4 text-center text-sm text-muted">{s.googleDataNote}</p>
        </>
      ) : phone ? (
        <p className="mb-6 mt-2 text-[17px] leading-relaxed text-ink-2">{s.loginLead}</p>
      ) : (
        <div className="mt-6"><LoginProblem text={s.loginUnavailable} retry={s.tryAgain} /></div>
      )}
      {googleClientId && phone && (
        <p className="my-6 flex items-center gap-3 text-base font-semibold text-muted before:h-px before:flex-1 before:bg-line after:h-px after:flex-1 after:bg-line">{s.loginOr}</p>
      )}
      {phone ? (
        <LoginForm s={s} errors={errors} next={next} />
      ) : googleClientId ? (
        <p className="mt-2 text-center text-sm text-muted">{s.termsNote}</p>
      ) : null}
    </>
  );
}

export default function LoginPage({ searchParams }: Props) {
  return (
    <div className="mx-auto w-full max-w-[520px] py-4 sm:py-10">
      <div className="rounded-[var(--radius-card)] border border-line bg-white p-5 sm:p-8">
        <Suspense fallback={<div className="h-[240px] animate-pulse rounded-2xl bg-ground" />}>
          <Login searchParams={searchParams} />
        </Suspense>
      </div>
    </div>
  );
}
