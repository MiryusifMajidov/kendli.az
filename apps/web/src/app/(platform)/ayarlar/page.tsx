import type { Metadata } from "next";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { getClientConfig } from "@/lib/server/config";
import { requireSession } from "@/lib/server/session";
import { serverApi } from "@/lib/server/api";
import { logout } from "@/lib/actions/auth";
import { getLang, t } from "@/i18n";
import { common } from "@/i18n/common";
import { account, accountErrors } from "@/i18n/account";
import { Button } from "@/components/ui/Button";
import { DeleteAccount, FontSetting, LanguageSetting, LogoutAll, NameSetting, NotificationPrefs } from "@/components/account/Settings";
import { endSessionOn } from "@/components/account/data";
import type { MeDto } from "@/components/account/types";

export const metadata: Metadata = { title: "Ayarlar · Настройки", robots: { index: false } };

const NOTIFICATION_TYPES = [
  "message", "comment", "listing_approved", "listing_rejected", "listing_moved",
  "price_dropped", "saved_search", "promotion_expiring", "payment_succeeded", "verification",
] as const;
/** Only sent when VIP and bump are on sale. */
const PAID_TYPES: readonly string[] = ["promotion_expiring", "payment_succeeded"];

function Section({ id, title, lead, children }: { id: string; title: string; lead?: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-4 rounded-[var(--radius-card)] border border-line bg-white p-5 sm:p-6">
      <div>
        <h2 id={id} className="text-xl font-extrabold">{title}</h2>
        {lead && <p className="mt-1 text-base text-ink-2">{lead}</p>}
      </div>
      {children}
    </section>
  );
}

async function SettingsInner() {
  await requireSession("/ayarlar");
  const [s, errors, c, lang, me, prefs, { promotions }] = await Promise.all([
    t(account),
    t(accountErrors),
    t(common),
    getLang(),
    serverApi<MeDto>("/me").catch(endSessionOn),
    serverApi<Record<string, boolean>>("/me/notification-prefs").catch(() => ({}) as Record<string, boolean>),
    getClientConfig(),
  ]);
  const prefLabels = NOTIFICATION_TYPES.filter((type) => promotions || !PAID_TYPES.includes(type)).map((type) => ({ type, label: s[`notif_${type}`] }));

  return (
    <div className="mx-auto flex max-w-[720px] flex-col gap-5">
      <Link href="/kabinet" className="inline-flex min-h-11 w-fit items-center gap-2 text-base font-bold text-field hover:underline">← {s.backToDashboard}</Link>
      <h1 className="text-[28px] font-extrabold tracking-tight">{s.settingsTitle}</h1>

      <Section id="set-name" title={s.nameSection}>
        <NameSetting name={me.name} verified={me.verifiedLevel >= 2} s={s} cancel={c.cancel} errors={errors} />
      </Section>
      <Section id="set-lang" title={s.languageSection}>
        <LanguageSetting lang={lang} s={s} errors={errors} />
      </Section>
      <Section id="set-font" title={s.fontSection}>
        <FontSetting scale={me.fontScale ?? 1} s={s} errors={errors} />
      </Section>
      <Section id="set-notif" title={s.notifSection} lead={s.notifLead}>
        <NotificationPrefs prefs={prefs} labels={prefLabels} errors={errors} />
      </Section>
      <Section id="set-account" title={s.accountSection}>
        {(me.email || me.phoneDisplay) && (
          <dl className="flex flex-col gap-3 text-base">
            {me.email && (
              <div>
                <dt className="text-sm font-semibold text-muted">{s.accountEmail}</dt>
                <dd className="break-all font-semibold">{me.email}</dd>
                <dd className="text-sm text-muted">{s.accountEmailHint}</dd>
              </div>
            )}
            {me.phoneDisplay && (
              <div>
                <dt className="text-sm font-semibold text-muted">{s.phoneLabel}</dt>
                <dd className="font-semibold tabular-nums">{me.phoneDisplay}</dd>
              </div>
            )}
          </dl>
        )}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap gap-3">
            <form action={logout}>
              <Button type="submit" variant="secondary">{s.menuLogout}</Button>
            </form>
            <LogoutAll s={s} cancel={c.cancel} errors={errors} />
          </div>
          <DeleteAccount s={s} cancel={c.cancel} errors={errors} />
        </div>
      </Section>
    </div>
  );
}

export default function SettingsPage() {
  return (
    <Suspense fallback={<div className="mx-auto h-[800px] max-w-[720px] animate-pulse rounded-[var(--radius-card)] bg-line" />}>
      <SettingsInner />
    </Suspense>
  );
}
