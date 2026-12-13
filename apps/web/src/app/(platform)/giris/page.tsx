import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/server/session";
import { t } from "@/i18n";
import { account, accountErrors } from "@/i18n/account";
import { LoginForm } from "@/components/account/LoginForm";

export const metadata: Metadata = { title: "Giriş · Вход", robots: { index: false } };

type SearchParams = Record<string, string | string[] | undefined>;
type Props = { searchParams: Promise<SearchParams> };

/**
 * Only same-site paths: "/x" but not "//evil.com", "/\evil.com" or "/\t/evil.com" (browsers drop tabs and
 * newlines, turning that into "//evil.com"). The login page itself is refused so a signed-in visitor
 * is not redirected back here in a loop.
 */
function safeNext(raw: string | string[] | undefined): string {
  const v = Array.isArray(raw) ? raw[0] : raw;
  if (!v || v.length > 300 || !/^\/(?![/\\])[^\s\\\x00-\x1f\x7f]*$/.test(v) || /^\/giris(?:[/?#]|$)/.test(v)) return "/kabinet";
  // searchParams arrive decoded: re-encode non-ASCII (e.g. "/kabinet/elan/…/one-cixar") so the redirect
  // Location header stays valid ASCII. Existing %-escapes are left as they are.
  return v.replace(/[^\x20-\x7e]+/g, (m) => encodeURIComponent(m));
}

async function Login({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const next = safeNext((await searchParams).next);
  if (await getSession()) redirect(next);
  const [s, errors] = await Promise.all([t(account), t(accountErrors)]);
  return (
    <>
      <h1 className="text-[28px] font-extrabold tracking-tight sm:text-[32px]">{s.loginTitle}</h1>
      <p className="mb-6 mt-2 text-[17px] leading-relaxed text-ink-2">{s.loginLead}</p>
      <LoginForm s={s} errors={errors} next={next} />
    </>
  );
}

export default function LoginPage({ searchParams }: Props) {
  return (
    <div className="mx-auto w-full max-w-[520px] py-4 sm:py-10">
      <div className="rounded-[var(--radius-card)] border border-line bg-white p-5 sm:p-8">
        <Suspense fallback={<div className="h-[480px] animate-pulse rounded-2xl bg-ground" />}>
          <Login searchParams={searchParams} />
        </Suspense>
      </div>
    </div>
  );
}
