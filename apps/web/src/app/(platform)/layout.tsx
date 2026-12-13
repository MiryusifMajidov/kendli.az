import Link from "next/link";
import { Logo } from "@/components/Logo";

const NAV = [
  { href: "/elanlar", label: "Hamısı" },
  { href: "/elanlar?category=land", label: "Torpaq" },
  { href: "/elanlar?category=machinery", label: "Texnika" },
  { href: "/elanlar?category=market", label: "Bazar" },
  { href: "/elanlar?category=service", label: "Xidmətlər" },
];

export default function PlatformLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <header className="sticky top-0 z-20 border-b border-line bg-white">
        <div className="mx-auto flex h-[72px] max-w-[1280px] items-center gap-4 px-5">
          <Logo href="/elanlar" />
          <form action="/elanlar" className="ml-2 hidden h-12 flex-1 max-w-[560px] items-center gap-2 rounded-full border border-line bg-ground pl-5 pr-1.5 md:flex" role="search">
            <input name="q" type="search" placeholder="Traktor, bağ, kartof, şum xidməti…" aria-label="Elan axtar" className="h-full flex-1 bg-transparent text-base outline-none" />
            <button className="h-9 rounded-full bg-ink px-4 text-sm font-bold text-white">Axtar</button>
          </form>
          <Link href="/elanlar" className="ml-auto inline-flex h-11 items-center gap-2 rounded-full bg-field px-5 text-[15px] font-bold text-white hover:bg-field-dark">
            Elan yerləşdir
          </Link>
        </div>
        <nav aria-label="Bölmələr" className="mx-auto flex h-14 max-w-[1280px] items-center gap-1 overflow-x-auto px-3">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} className="shrink-0 rounded-xl px-3.5 py-2.5 text-base font-medium text-ink-2 hover:bg-field-soft">
              {n.label}
            </Link>
          ))}
        </nav>
      </header>
      <main className="mx-auto max-w-[1280px] px-5 py-6">{children}</main>
    </>
  );
}
