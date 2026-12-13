import Link from "next/link";
import { Logo } from "@/components/Logo";

const CATEGORIES = [
  { title: "Torpaq sahələri", text: "Əkin sahəsi, bağ, otlaq — satış və icarə. Qiymət sot və ya hektar ilə.", img: "/images/rows.webp", href: "/elanlar?category=land" },
  { title: "Texnika", text: "Traktor, kombayn, kotan. Satış və ya saatlıq, günlük icarə.", img: "/images/tractor.webp", href: "/elanlar?category=machinery" },
  { title: "Bazar", text: "Meyvə, tərəvəz, taxıl, bal və heyvanlar. Kiloqram, ton, ədəd və ya baş ilə.", img: "/images/carrots.webp", href: "/elanlar?category=market" },
  { title: "Xidmətlər", text: "Şum, biçin, istixana quraşdırılması, baytar. Rayonunuzda işləyən ustalar.", img: "/images/greenhouse.webp", href: "/elanlar?category=service" },
];

const STEPS = [
  { n: "1", title: "Nömrə ilə daxil olun", text: "Kodu SMS və ya WhatsApp ilə alırsınız. Parol yoxdur." },
  { n: "2", title: "Şəkil çəkin, qiymət yazın", text: "4 sadə addım. Tətbiq 1 sotun və ya 1 kiloqramın qiymətini özü hesablayır." },
  { n: "3", title: "Alıcı birbaşa zəng edir", text: "Zəng, WhatsApp və ya tətbiqdə mesaj. Vasitəçi yoxdur." },
];

const CREDITS = [
  "Şaftalı bağı: Savannah River Site (public domain)",
  "Traktor: George Chernilevsky (CC BY 4.0)",
  "İstixana: Shixart1985 (CC BY 2.0)",
  "Əkin sahəsi: Nick Pitsas, CSIRO (CC BY 3.0)",
  "Kök: Stephen Ausmus, USDA (public domain)",
  "Qoyunlar: Ninifora (CC BY 4.0)",
];

export default function LandingPage() {
  return (
    <>
      <header className="sticky top-0 z-20 border-b border-line bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-[72px] max-w-[1200px] items-center gap-4 px-5">
          <Logo />
          <nav className="ml-auto hidden items-center gap-6 text-[15px] font-semibold text-ink-2 md:flex" aria-label="Əsas menyu">
            <a href="#kateqoriyalar" className="hover:text-field">Nə satmaq olar</a>
            <a href="#nece" className="hover:text-field">Necə işləyir</a>
            <a href="#etibar" className="hover:text-field">Təhlükəsizlik</a>
          </nav>
          <Link href="/elanlar" className="ml-auto inline-flex h-11 items-center rounded-full bg-field px-5 text-[15px] font-bold text-white hover:bg-field-dark md:ml-0">
            Elanlara bax
          </Link>
        </div>
      </header>

      <main>
        <section className="relative isolate overflow-hidden">
          <img src="/images/orchard.webp" alt="" className="absolute inset-0 -z-10 size-full object-cover" />
          <div className="absolute inset-0 -z-10 bg-gradient-to-r from-black/70 via-black/45 to-black/10" />
          <div className="mx-auto flex min-h-[78vh] max-w-[1200px] flex-col justify-center gap-6 px-5 py-20 text-white">
            <h1 className="max-w-[16ch] text-4xl font-extrabold leading-[1.08] tracking-tight sm:text-6xl">
              Kənd təsərrüfatı elanları, bir yerdə
            </h1>
            <p className="max-w-[46ch] text-lg leading-relaxed text-white/90 sm:text-xl">
              Torpaq, texnika, məhsul, heyvan və xidmət. Elanı 4 addımda yerləşdirin, alıcı sizə birbaşa zəng etsin.
            </p>
            <div className="flex flex-wrap gap-3">
              <Link href="/elanlar" className="inline-flex h-14 items-center rounded-2xl bg-white px-7 text-lg font-bold text-ink hover:bg-field-soft">
                Elanlara bax
              </Link>
              <span className="inline-flex h-14 items-center rounded-2xl border border-white/50 px-6 text-base font-semibold text-white/90">
                Android və iOS tətbiqi tezliklə
              </span>
            </div>
          </div>
        </section>

        <section id="kateqoriyalar" className="mx-auto max-w-[1200px] scroll-mt-24 px-5 py-20">
          <h2 className="text-3xl font-extrabold tracking-tight sm:text-4xl">Nə satmaq olar</h2>
          <p className="mt-3 max-w-[60ch] text-lg text-muted">Dörd bölmə, hər biri öz sadə forması ilə.</p>
          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {CATEGORIES.map((c) => (
              <Link key={c.title} href={c.href} className="group overflow-hidden rounded-[var(--radius-card)] border border-line bg-white transition hover:-translate-y-0.5 hover:shadow-lg">
                <img src={c.img} alt="" className="aspect-[4/3] w-full object-cover transition duration-300 group-hover:scale-[1.03]" />
                <div className="p-5">
                  <h3 className="text-xl font-bold">{c.title}</h3>
                  <p className="mt-2 text-[15px] leading-relaxed text-muted">{c.text}</p>
                </div>
              </Link>
            ))}
          </div>
        </section>

        <section id="nece" className="scroll-mt-24 bg-white py-20">
          <div className="mx-auto grid max-w-[1200px] items-center gap-12 px-5 lg:grid-cols-2">
            <div>
              <h2 className="text-3xl font-extrabold tracking-tight sm:text-4xl">Elan 3 dəqiqəyə hazırdır</h2>
              <ol className="mt-8 flex flex-col gap-6">
                {STEPS.map((s) => (
                  <li key={s.n} className="flex gap-4">
                    <span className="grid size-11 shrink-0 place-items-center rounded-full bg-field text-lg font-extrabold text-white">{s.n}</span>
                    <span>
                      <span className="block text-lg font-bold">{s.title}</span>
                      <span className="mt-1 block text-[16px] leading-relaxed text-muted">{s.text}</span>
                    </span>
                  </li>
                ))}
              </ol>
            </div>
            <img src="/images/combine.webp" alt="Buğda biçini" className="aspect-[4/5] w-full rounded-3xl object-cover lg:max-h-[560px]" />
          </div>
        </section>

        <section id="etibar" className="mx-auto max-w-[1200px] scroll-mt-24 px-5 py-20">
          <h2 className="text-3xl font-extrabold tracking-tight sm:text-4xl">Etibarlı alış-veriş</h2>
          <div className="mt-10 grid gap-5 md:grid-cols-3">
            {[
              ["Hər elan yoxlanılır", "Moderator elanı dərcdən əvvəl yoxlayır. Şübhəli elanlar gizlədilir."],
              ["Təsdiqlənmiş satıcılar", "Mavi nişan: nömrə, 30 günlük təmiz tarixçə və şəxsiyyət vəsiqəsi yoxlanılıb."],
              ["Şikayət bir toxunuşla", "Elandan, şərhdən və ya yazışmadan şikayət edin. Adınız satıcıya göstərilmir."],
            ].map(([t, d]) => (
              <div key={t} className="rounded-[var(--radius-card)] border border-line bg-white p-6">
                <h3 className="text-lg font-bold">{t}</h3>
                <p className="mt-2 text-[15px] leading-relaxed text-muted">{d}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="relative isolate overflow-hidden">
          <img src="/images/sheep.webp" alt="" className="absolute inset-0 -z-10 size-full object-cover" />
          <div className="absolute inset-0 -z-10 bg-field/85" />
          <div className="mx-auto flex max-w-[1200px] flex-col items-start gap-5 px-5 py-20 text-white">
            <h2 className="max-w-[20ch] text-3xl font-extrabold tracking-tight sm:text-4xl">Satacağınız bir şey var?</h2>
            <p className="max-w-[50ch] text-lg text-white/90">Elan yerləşdirmək pulsuzdur. Daha çox alıcı görsün deyə istəsəniz, VIP edə bilərsiniz.</p>
            <Link href="/elanlar" className="inline-flex h-14 items-center rounded-2xl bg-white px-7 text-lg font-bold text-field-dark hover:bg-field-soft">Elanlara bax</Link>
          </div>
        </section>
      </main>

      <footer className="border-t border-line bg-white">
        <div className="mx-auto flex max-w-[1200px] flex-col gap-4 px-5 py-10 text-sm text-muted">
          <Logo />
          <p>© 2026 kəndli.az</p>
          <p className="text-xs leading-relaxed">Şəkillər: {CREDITS.join(" · ")} — Wikimedia Commons.</p>
        </div>
      </footer>
    </>
  );
}
