import Link from "next/link";
import { VerifiedMark } from "@/components/ui/Badge";
import { logout } from "@/lib/actions/auth";
import { fill, type AccountErrorStrings, type AccountStrings } from "@/i18n/account";
import { AvatarUpload } from "./AvatarUpload";
import type { MeDto, VerificationDto } from "./types";

type MenuKey = "listings" | "saved" | "liked";

function Icon({ d }: { d: string }) {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}

const ICONS = {
  listings: "M3 5h18M3 12h18M3 19h18",
  saved: "m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z",
  liked: "M19 14c1.5-1.5 3-3.2 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.8 0-3 .5-4.5 2-1.5-1.5-2.7-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4 3 5.5l7 7z",
  inbox: "M22 17a2 2 0 0 1-2 2H6.8a2 2 0 0 0-1.4.6L3.2 21.8A.7.7 0 0 1 2 21.3V5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2z",
  settings: "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6",
  admin: "M20 13c0 5-3.5 7.5-8 9-4.5-1.5-8-4-8-9V6l8-3 8 3zM9 12l2 2 4-4",
  logout: "M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9",
};

/**
 * Verification steps done, out of 3: (1) account confirmed (phone or Google), (2) 30 days on the platform AND no upheld report,
 * (3) ID checked (level 2). A brand-new account is 1 / 3.
 */
export function verificationDone(v: VerificationDto | null, level: number): number {
  if (level >= 2) return 3;
  if (!v) return 1;
  const e = v.eligibility;
  return [e.phoneVerified, e.accountAgeOk && e.noUpheldReports, level >= 2].filter(Boolean).length;
}

export function AccountSidebar({
  me,
  verification,
  active,
  s,
  errors,
  lang,
}: {
  me: MeDto;
  verification: VerificationDto | null;
  active?: MenuKey;
  s: AccountStrings;
  errors: AccountErrorStrings;
  lang: "az" | "ru";
}) {
  const level = verification?.verifiedLevel ?? me.verifiedLevel;
  const done = verificationDone(verification, level);
  const pending = verification?.latest?.status === "pending";
  const since = new Date(me.createdAt).toLocaleDateString(lang === "ru" ? "ru-RU" : "az-AZ", { year: "numeric", month: "long" });
  const initials = (me.name ?? "").trim().slice(0, 1).toUpperCase() || "?";

  const items: { key: string; href: string; label: string; icon: string }[] = [
    { key: "listings", href: "/kabinet", label: s.menuListings, icon: ICONS.listings },
    { key: "saved", href: "/kabinet/saxlanilanlar", label: s.menuSaved, icon: ICONS.saved },
    { key: "liked", href: "/kabinet/beyendiklerim", label: s.menuLiked, icon: ICONS.liked },
    { key: "inbox", href: "/gelenler", label: s.menuInbox, icon: ICONS.inbox },
    { key: "settings", href: "/ayarlar", label: s.menuSettings, icon: ICONS.settings },
    ...(me.role === "moderator" || me.role === "admin" ? [{ key: "admin", href: "/admin", label: s.menuAdmin, icon: ICONS.admin }] : []),
  ];

  return (
    <aside className="flex flex-col gap-4">
      <section aria-label={me.name ?? s.noName} className="flex flex-col items-center gap-1 rounded-[var(--radius-card)] border border-line bg-white p-5 text-center">
        <AvatarUpload avatarUrl={me.avatarUrl} initials={initials} labels={{ change: s.changePhoto, uploading: s.uploadingPhoto, saved: s.photoSaved }} errors={errors} />
        <p className="flex items-center gap-1.5 text-xl font-extrabold">
          {me.name ?? <Link href="/ayarlar" className="text-field underline underline-offset-4">{s.noName}</Link>}
          {level >= 2 && <VerifiedMark label={s.sellerVerified} />}
        </p>
        {(me.phoneDisplay || me.email) && <p className="max-w-full break-all text-base tabular-nums text-ink-2">{me.phoneDisplay ?? me.email}</p>}
        <p className="mt-1 inline-flex items-center gap-1.5 rounded-full bg-field-soft px-3 py-1 text-sm font-bold text-field-dark">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5" /></svg>
          {me.phoneDisplay ? s.phoneVerified : s.accountConfirmed}
        </p>
        <p className="mt-1 text-sm text-muted">{s.memberSince} {since}</p>
      </section>

      <section className="rounded-[var(--radius-card)] border border-line bg-white p-5">
        <h2 className="text-base font-extrabold">{s.verificationTitle}</h2>
        {level >= 2 ? (
          <p className="mt-2 flex items-center gap-2 text-base font-semibold text-verify">
            <VerifiedMark label={s.sellerVerified} />
            {s.verificationDone}
          </p>
        ) : (
          <>
            <p className="mt-1 text-base text-ink-2">{pending ? s.verificationPending : fill(s.verificationProgress, { d: done, n: 3 })}</p>
            <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-line" role="progressbar" aria-valuemin={0} aria-valuemax={3} aria-valuenow={done} aria-label={s.verificationTitle}>
              <div className="h-full rounded-full bg-verify" style={{ width: `${(done / 3) * 100}%` }} />
            </div>
            <Link href="/tesdiq" className="mt-3 inline-flex min-h-11 items-center text-base font-bold text-field underline-offset-4 hover:underline">
              {s.verificationCta} →
            </Link>
          </>
        )}
      </section>

      <nav aria-label={s.menuLabel} className="rounded-[var(--radius-card)] border border-line bg-white p-2">
        <ul className="flex flex-col">
          {items.map((it) => (
            <li key={it.key}>
              <Link
                href={it.href}
                aria-current={active === it.key ? "page" : undefined}
                className={`flex min-h-12 items-center gap-3 rounded-xl px-3 text-base font-semibold hover:bg-ground ${active === it.key ? "bg-field-soft text-field-dark" : "text-ink"}`}
              >
                <Icon d={it.icon} />
                {it.label}
              </Link>
            </li>
          ))}
          <li>
            <form action={logout}>
              <button type="submit" className="flex min-h-12 w-full items-center gap-3 rounded-xl px-3 text-left text-base font-semibold text-danger hover:bg-[#fde7e4]">
                <Icon d={ICONS.logout} />
                {s.menuLogout}
              </button>
            </form>
          </li>
        </ul>
      </nav>
    </aside>
  );
}
