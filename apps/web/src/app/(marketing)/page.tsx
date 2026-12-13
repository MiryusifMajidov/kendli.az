import { Suspense } from "react";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { getLang } from "@/i18n";
import { marketing } from "@/i18n/marketing";

export const metadata: Metadata = {
  alternates: { canonical: "/" },
};

const HERO_IMAGE = "/images/orchard.webp";

export default function LandingPage() {
  return (
    <Suspense fallback={<LandingFallback />}>
      <Landing />
    </Suspense>
  );
}

/** Hero photo with an empty text block while the language cookie is read. */
function LandingFallback() {
  return (
    <section className="relative isolate overflow-hidden" aria-hidden="true">
      <Image src={HERO_IMAGE} alt="" fill preload sizes="100vw" className="-z-10 object-cover" />
      <div className="absolute inset-0 -z-10 bg-gradient-to-r from-black/70 via-black/45 to-black/10" />
      <div className="mx-auto min-h-[78vh] max-w-[1200px] px-5 py-20" />
    </section>
  );
}

async function Landing() {
  const lang = await getLang();
  const s = marketing[lang];

  const categories = [
    { title: s.catLandTitle, text: s.catLandText, img: "/images/rows.webp", href: "/elanlar?category=land" },
    { title: s.catMachineryTitle, text: s.catMachineryText, img: "/images/tractor.webp", href: "/elanlar?category=machinery" },
    { title: s.catMarketTitle, text: s.catMarketText, img: "/images/carrots.webp", href: "/elanlar?category=market" },
    { title: s.catServiceTitle, text: s.catServiceText, img: "/images/greenhouse.webp", href: "/elanlar?category=service" },
  ];
  const steps = [
    { n: "1", title: s.step1Title, text: s.step1Text },
    { n: "2", title: s.step2Title, text: s.step2Text },
    { n: "3", title: s.step3Title, text: s.step3Text },
  ];
  const trust = [
    { title: s.trust1Title, text: s.trust1Text },
    { title: s.trust2Title, text: s.trust2Text },
    { title: s.trust3Title, text: s.trust3Text },
  ];

  return (
    <div lang={lang}>
      <section className="relative isolate overflow-hidden">
        <Image src={HERO_IMAGE} alt="" fill preload sizes="100vw" className="-z-10 object-cover" />
        <div className="absolute inset-0 -z-10 bg-gradient-to-r from-black/70 via-black/45 to-black/10" />
        <div className="mx-auto flex min-h-[78vh] max-w-[1200px] flex-col justify-center gap-6 px-5 py-20 text-white">
          <h1 className="max-w-[16ch] text-4xl font-extrabold leading-[1.08] tracking-tight sm:text-6xl">{s.heroTitle}</h1>
          <p className="max-w-[46ch] text-lg leading-relaxed text-white/90 sm:text-xl">{s.heroText}</p>
          <div className="flex flex-wrap gap-3">
            <Link href="/elanlar" className="inline-flex h-14 items-center rounded-2xl bg-white px-7 text-lg font-bold text-ink hover:bg-field-soft">
              {s.browse}
            </Link>
            <span className="inline-flex min-h-14 items-center rounded-2xl border border-white/50 px-6 py-2 text-base font-semibold text-white/90">
              {s.appSoon}
            </span>
          </div>
        </div>
      </section>

      <section id="kateqoriyalar" className="mx-auto max-w-[1200px] scroll-mt-24 px-5 py-20">
        <h2 className="text-3xl font-extrabold tracking-tight sm:text-4xl">{s.catTitle}</h2>
        <p className="mt-3 max-w-[60ch] text-lg text-muted">{s.catText}</p>
        <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {categories.map((c) => (
            <Link key={c.href} href={c.href} className="group overflow-hidden rounded-[var(--radius-card)] border border-line bg-white transition hover:-translate-y-0.5 hover:shadow-lg">
              <Image src={c.img} alt="" width={800} height={600} sizes="(min-width: 1024px) 280px, (min-width: 640px) 50vw, 100vw" className="aspect-[4/3] w-full object-cover transition duration-300 group-hover:scale-[1.03]" />
              <div className="p-5">
                <h3 className="text-xl font-bold">{c.title}</h3>
                <p className="mt-2 text-base leading-relaxed text-muted">{c.text}</p>
              </div>
            </Link>
          ))}
        </div>
      </section>

      <section id="nece" className="scroll-mt-24 bg-white py-20">
        <div className="mx-auto grid max-w-[1200px] items-center gap-12 px-5 lg:grid-cols-2">
          <div>
            <h2 className="text-3xl font-extrabold tracking-tight sm:text-4xl">{s.stepsTitle}</h2>
            <ol className="mt-8 flex flex-col gap-6">
              {steps.map((step) => (
                <li key={step.n} className="flex gap-4">
                  <span className="grid size-11 shrink-0 place-items-center rounded-full bg-field text-lg font-extrabold text-white" aria-hidden="true">{step.n}</span>
                  <span>
                    <span className="block text-lg font-bold">{step.title}</span>
                    <span className="mt-1 block text-base leading-relaxed text-muted">{step.text}</span>
                  </span>
                </li>
              ))}
            </ol>
          </div>
          <Image src="/images/combine.webp" alt={s.combineAlt} width={800} height={1000} sizes="(min-width: 1024px) 560px, 100vw" className="aspect-[4/5] w-full rounded-3xl object-cover lg:max-h-[560px]" />
        </div>
      </section>

      <section id="etibar" className="mx-auto max-w-[1200px] scroll-mt-24 px-5 py-20">
        <h2 className="text-3xl font-extrabold tracking-tight sm:text-4xl">{s.trustTitle}</h2>
        <div className="mt-10 grid gap-5 md:grid-cols-3">
          {trust.map((item) => (
            <div key={item.title} className="rounded-[var(--radius-card)] border border-line bg-white p-6">
              <h3 className="text-lg font-bold">{item.title}</h3>
              <p className="mt-2 text-base leading-relaxed text-muted">{item.text}</p>
            </div>
          ))}
        </div>
        <p className="mt-6 text-base">
          <Link href="/qaydalar" className="inline-flex min-h-11 items-center font-semibold text-field underline-offset-4 hover:underline">
            {s.footerRules} →
          </Link>
        </p>
      </section>

      <section className="relative isolate overflow-hidden">
        <Image src="/images/sheep.webp" alt="" fill sizes="100vw" className="-z-10 object-cover" />
        <div className="absolute inset-0 -z-10 bg-field/85" />
        <div className="mx-auto flex max-w-[1200px] flex-col items-start gap-5 px-5 py-20 text-white">
          <h2 className="max-w-[20ch] text-3xl font-extrabold tracking-tight sm:text-4xl">{s.ctaTitle}</h2>
          <p className="max-w-[50ch] text-lg text-white/90">{s.ctaText}</p>
          <Link href="/elanlar" className="inline-flex h-14 items-center rounded-2xl bg-white px-7 text-lg font-bold text-field-dark hover:bg-field-soft">{s.browse}</Link>
        </div>
      </section>
    </div>
  );
}
