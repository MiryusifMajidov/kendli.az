import Link from "next/link";
import { Logo } from "@/components/Logo";
import { getLang } from "@/i18n";
import { marketing } from "@/i18n/marketing";
import { LanguageSwitch } from "./LanguageSwitch";
import { INFO_PAGES } from "./site";

/** Footer of the marketing pages. The year is fixed text on purpose: no clock reads while prerendering. */
export async function MarketingFooter() {
  const lang = await getLang();
  const s = marketing[lang];
  const navTitle: Record<(typeof INFO_PAGES)[number]["key"], string> = {
    about: s.navAbout,
    rules: s.footerRules,
    privacy: s.footerPrivacy,
    help: s.navHelp,
  };
  const credits = [
    `${s.creditOrchard}: Savannah River Site (${s.publicDomain})`,
    `${s.creditTractor}: George Chernilevsky (CC BY 4.0)`,
    `${s.creditGreenhouse}: Shixart1985 (CC BY 2.0)`,
    `${s.creditField}: Nick Pitsas, CSIRO (CC BY 3.0)`,
    `${s.creditCarrots}: Stephen Ausmus, USDA (${s.publicDomain})`,
    `${s.creditSheep}: Ninifora (CC BY 4.0)`,
  ];

  return (
    <footer lang={lang} className="border-t border-line bg-white">
      <div className="mx-auto flex max-w-[1200px] flex-col gap-8 px-5 py-10">
        <div className="flex flex-col gap-6 md:flex-row md:items-start md:justify-between">
          <Logo />
          <nav aria-label={s.footerLinksLabel}>
            <ul className="flex flex-wrap gap-x-2 gap-y-1">
              <li>
                <Link href="/elanlar" className="inline-flex min-h-11 items-center rounded-xl px-3 text-base font-semibold text-ink-2 hover:bg-field-soft hover:text-field-dark">
                  {s.footerListings}
                </Link>
              </li>
              {INFO_PAGES.map((p) => (
                <li key={p.href}>
                  <Link href={p.href} className="inline-flex min-h-11 items-center rounded-xl px-3 text-base font-semibold text-ink-2 hover:bg-field-soft hover:text-field-dark">
                    {navTitle[p.key]}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </div>
        <div className="flex flex-col gap-4 border-t border-line pt-6 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-[15px] text-muted">© 2026 kəndli.az</p>
          <p className="text-[13px] text-muted">
            Xəritə və kənd siyahısı: <a className="underline" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">© OpenStreetMap contributors</a>
          </p>
          <LanguageSwitch current={lang} label={s.switchLanguage} hint={s.switchLanguageHint} groupLabel={s.languageLabel} />
        </div>
        <p className="text-sm leading-relaxed text-muted">
          {s.photosLabel}: {credits.join(" · ")} — Wikimedia Commons.
        </p>
      </div>
    </footer>
  );
}
