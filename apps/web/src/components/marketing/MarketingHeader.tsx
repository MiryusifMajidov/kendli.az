import Link from "next/link";
import { Logo } from "@/components/Logo";
import { getLang } from "@/i18n";
import { marketing } from "@/i18n/marketing";

const CTA = "inline-flex h-11 shrink-0 items-center rounded-full bg-field px-5 text-[15px] font-bold text-white hover:bg-field-dark";

/** Static shell shown while the language cookie is read. Same height as the real header so nothing jumps. */
export function MarketingHeaderShell() {
  return (
    <header className="sticky top-0 z-20 border-b border-line bg-white/95 backdrop-blur">
      <div className="mx-auto flex h-[72px] max-w-[1200px] items-center gap-4 px-5">
        <Logo />
      </div>
    </header>
  );
}

export async function MarketingHeader() {
  const lang = await getLang();
  const s = marketing[lang];
  const links = [
    { href: "/#kateqoriyalar", label: s.navWhat },
    { href: "/#nece", label: s.navHow },
    { href: "/haqqimizda", label: s.navAbout },
    { href: "/komek", label: s.navHelp },
  ];
  return (
    <header lang={lang} className="sticky top-0 z-20 border-b border-line bg-white/95 backdrop-blur">
      <div className="mx-auto flex h-[72px] max-w-[1200px] items-center gap-4 px-5">
        <Logo />
        <nav className="ml-auto hidden items-center gap-1 text-[16px] font-semibold text-ink-2 lg:flex" aria-label={s.navLabel}>
          {links.map((l) => (
            <Link key={l.href} href={l.href} className="rounded-xl px-3 py-2.5 hover:bg-field-soft hover:text-field-dark">
              {l.label}
            </Link>
          ))}
        </nav>
        <Link href="/elanlar" className={`${CTA} ml-auto lg:ml-2`}>
          {s.browse}
        </Link>
      </div>
    </header>
  );
}
