import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { requireSession } from "@/lib/server/session";
import { serverApi } from "@/lib/server/api";
import { t } from "@/i18n";
import { account, accountErrors } from "@/i18n/account";
import { VerifiedMark } from "@/components/ui/Badge";
import { VerificationForm } from "@/components/account/VerificationForm";
import { endSessionOn } from "@/components/account/data";
import type { MeDto, VerificationDto } from "@/components/account/types";

export const metadata: Metadata = { title: "Satıcı təsdiqi · Проверка продавца", robots: { index: false } };

function Condition({ ok, label, done, todo }: { ok: boolean; label: string; done: string; todo: string }) {
  return (
    <li className="flex min-h-14 items-center gap-3 py-2">
      <span aria-hidden="true" className={`grid size-9 shrink-0 place-items-center rounded-full ${ok ? "bg-field text-white" : "border-2 border-line-strong text-muted"}`}>
        {ok ? (
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M20 6 9 17l-5-5" /></svg>
        ) : (
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>
        )}
      </span>
      <span className="flex-1 text-base font-semibold">{label}</span>
      <span className={`text-sm font-bold ${ok ? "text-field" : "text-muted"}`}>{ok ? done : todo}</span>
    </li>
  );
}

async function Verify() {
  await requireSession("/tesdiq");
  const [s, errors, v, me] = await Promise.all([
    t(account),
    t(accountErrors),
    serverApi<VerificationDto>("/me/verification").catch(endSessionOn),
    serverApi<MeDto>("/me").catch(endSessionOn),
  ]);
  const e = v.eligibility;
  const verified = v.verifiedLevel >= 2;
  const pending = v.latest?.status === "pending";
  const eligible = e.phoneVerified && e.accountAgeOk && e.noUpheldReports;

  return (
    <div className="mx-auto flex max-w-[760px] flex-col gap-5">
      <Link href="/kabinet" className="inline-flex min-h-11 w-fit items-center gap-2 text-base font-bold text-field hover:underline">← {s.backToDashboard}</Link>
      <div>
        <h1 className="flex items-center gap-2 text-[28px] font-extrabold tracking-tight">{s.verifyTitle} <span aria-hidden="true"><VerifiedMark label={s.sellerVerified} /></span></h1>
        <p className="mt-2 text-lg leading-relaxed text-ink-2">{s.verifyLead}</p>
      </div>

      <section aria-labelledby="v-cond" className="rounded-[var(--radius-card)] border border-line bg-white p-5 sm:p-6">
        <h2 id="v-cond" className="text-xl font-extrabold">{s.verifyConditions}</h2>
        <ol className="mt-2 divide-y divide-line">
          <Condition ok={e.phoneVerified} label={me.phoneDisplay ? s.condPhone : s.condAccount} done={s.condDone} todo={s.condTodo} />
          <Condition ok={(e.accountAgeOk && e.noUpheldReports) || verified} label={s.condAge} done={s.condDone} todo={s.condTodo} />
          <Condition ok={verified} label={s.condId} done={s.condDone} todo={s.condTodo} />
        </ol>
      </section>

      <section aria-labelledby="v-up" className="flex flex-col gap-4 rounded-[var(--radius-card)] border border-line bg-white p-5 sm:p-6">
        <h2 id="v-up" className="text-xl font-extrabold">{s.verifyUploadTitle}</h2>
        {verified ? (
          <p className="flex items-center gap-2 text-lg font-bold text-verify"><VerifiedMark label={s.sellerVerified} />{s.verifyAlready}</p>
        ) : pending ? (
          <p role="status" className="rounded-2xl bg-[#fff1d6] p-4 text-base font-semibold text-[#7a4e00]">{s.verifyPendingNote}</p>
        ) : (
          <>
            {v.latest?.status === "rejected" && (
              <p className="rounded-2xl bg-[#fde7e4] p-4 text-base font-semibold text-[#9a1c12]">
                {s.verifyRejected}
                {v.latest.reason && v.latest.reason !== "account_deleted" && (
                  <span className="mt-1 block font-normal">{s.verifyRejectedReason} {v.latest.reason}</span>
                )}
              </p>
            )}
            {eligible ? <VerificationForm s={s} errors={errors} /> : <p className="text-base font-semibold text-ink-2">{s.verifyNotYet}</p>}
          </>
        )}
      </section>

      <p className="flex items-start gap-3 rounded-2xl bg-field-soft p-4 text-base leading-relaxed text-field-dark">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="mt-0.5 shrink-0">
          <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10" />
        </svg>
        {s.privacyNote}
      </p>
    </div>
  );
}

export default function VerificationPage() {
  return (
    <Suspense fallback={<div className="mx-auto h-[700px] max-w-[760px] animate-pulse rounded-[var(--radius-card)] bg-line" />}>
      <Verify />
    </Suspense>
  );
}
