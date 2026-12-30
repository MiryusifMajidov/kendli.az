import Link from "next/link";
import { Suspense } from "react";
import { Logo } from "@/components/Logo";
import { buttonClass } from "@/components/ui/Button";
import { getSession } from "@/lib/server/session";
import { serverApi } from "@/lib/server/api";
import { SearchCombobox } from "@/components/search/SearchCombobox";
import { common } from "@/i18n/common";
import { searchDicts } from "@/i18n/search";
import { getLang, t } from "@/i18n";

async function AccountArea() {
  const s = await t(common);
  const session = await getSession();
  if (!session) {
    return (
      <Link href="/giris" aria-label={s.login} className={buttonClass("secondary", "md", "shrink-0 whitespace-nowrap rounded-full max-sm:size-[44px] max-sm:px-0")}>
        <span className="max-sm:hidden">{s.login}</span>
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true" className="sm:hidden"><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" /><circle cx="12" cy="7" r="4" /></svg>
      </Link>
    );
  }
  const counts = await serverApi<{ messages: number; notifications: number }>("/me/inbox-counts").catch(() => ({ messages: 0, notifications: 0 }));
  const unread = counts.messages + counts.notifications;
  return (
    <>
      <Link href="/gelenler" aria-label={`${s.inbox}${unread ? `: ${unread}` : ""}`} className="relative grid size-12 max-sm:size-[44px] shrink-0 place-items-center rounded-full border border-line bg-white hover:bg-ground">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M22 17a2 2 0 0 1-2 2H6.828a2 2 0 0 0-1.414.586l-2.202 2.202A.71.71 0 0 1 2 21.286V5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2zM7 11h10M7 15h6M7 7h8" /></svg>
        {unread > 0 && <span className="absolute -right-1 -top-1 min-w-[22px] rounded-full border-2 border-white bg-danger px-1.5 text-center text-[11px] font-extrabold leading-[18px] text-white">{unread > 99 ? "99+" : unread}</span>}
      </Link>
      <Link href="/kabinet" aria-label={s.myAccount} className="grid size-12 max-sm:size-[44px] shrink-0 place-items-center rounded-full bg-[#dce8dc] text-sm font-extrabold">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" /><circle cx="12" cy="7" r="4" /></svg>
      </Link>
    </>
  );
}

const navLink = "shrink-0 rounded-xl px-3.5 py-2.5 text-base font-medium text-ink-2 hover:bg-field-soft";

/** Saved searches link, only for signed-in users (reads the session, so it streams in on its own). */
async function SavedSearchesLink() {
  const [s, session] = await Promise.all([t(common), getSession()]);
  if (!session) return null;
  return <Link href="/elanlar/axtarislarim" className={navLink}>{s.savedSearches}</Link>;
}

async function Nav() {
  const s = await t(common);
  const items = [
    { href: "/kesf", label: s.home },
    { href: "/elanlar?category=land", label: s.land },
    { href: "/elanlar?category=machinery", label: s.machinery },
    { href: "/elanlar?category=market", label: s.market },
    { href: "/elanlar?category=service", label: s.services },
  ];
  return (
    <nav aria-label={s.sections} className="mx-auto flex h-14 max-w-[1280px] items-center gap-1 overflow-x-auto overflow-y-hidden px-3 [scrollbar-width:none]">
      {items.map((n) => (
        <Link key={n.href} href={n.href} className={navLink}>{n.label}</Link>
      ))}
      <Suspense fallback={null}><SavedSearchesLink /></Suspense>
      <Link href="/komek" className={navLink}>{s.help}</Link>
    </nav>
  );
}

/** Live-suggest search box (md and up); submitting opens the /axtaris results page. */
async function SearchBox() {
  const [c, lang] = await Promise.all([t(common), getLang()]);
  return (
    <div className="ml-2 hidden max-w-[560px] flex-1 md:flex">
      <SearchCombobox
        s={searchDicts[lang]}
        lang={lang}
        categoryLabels={{ land: c.land, machinery: c.machinery, market: c.market, service: c.services }}
      />
    </div>
  );
}

/** Below md the search box is hidden; this icon opens /axtaris, whose search field is focused on arrival. */
async function MobileSearch() {
  const s = await t(common);
  return (
    <Link href="/axtaris" aria-label={s.openSearch} className="grid size-12 max-sm:size-[44px] shrink-0 place-items-center rounded-full border border-line bg-white hover:bg-ground md:hidden">
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
    </Link>
  );
}

async function PostButton() {
  const s = await t(common);
  return (
    <Link href="/elan-yerlesdir" aria-label={s.postListing} className={buttonClass("wheat", "md", "shrink-0 whitespace-nowrap rounded-full max-sm:h-[44px] max-sm:px-[14px] max-sm:text-[16px]")}>
      <span className="max-sm:hidden">{s.postListing}</span>
      <span className="sm:hidden">+<span className="max-[359px]:hidden"> {s.postShort}</span></span>
    </Link>
  );
}

/** Phone sizes are in px: with the 130% text setting the row must still fit a 360px screen. Platform header: logo, search, inbox and account (signed in) or login, plus the section tabs. */
export function SiteHeader() {
  return (
    <header className="sticky top-0 z-30 border-b border-line bg-white">
      <div className="mx-auto flex h-[72px] max-w-[1280px] items-center gap-2 px-3 sm:gap-3 sm:px-5">
        <Logo href="/kesf" compact />
        <Suspense fallback={<div className="hidden flex-1 md:block" />}><SearchBox /></Suspense>
        <span className="ml-auto" />
        <Suspense fallback={<div className="size-12 md:hidden" />}><MobileSearch /></Suspense>
        <Suspense fallback={<div className="h-12 w-12 sm:w-28" />}><AccountArea /></Suspense>
        <Suspense fallback={null}><PostButton /></Suspense>
      </div>
      <Suspense fallback={<div className="h-14" />}><Nav /></Suspense>
    </header>
  );
}
