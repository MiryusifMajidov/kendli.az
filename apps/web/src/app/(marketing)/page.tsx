import { Suspense } from "react";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { getLang } from "@/i18n";
import { marketing } from "@/i18n/marketing";
import { searchDicts } from "@/i18n/search";
import { SearchCombobox } from "@/components/search/SearchCombobox";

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

/**
 * The photo's top-left corner repeats the curve of the leaf in the logo. It sits flush with the right and bottom
 * edges, so the yellow reads as the sky above the field.
 */
function HeroPhoto() {
  return (
    <div className="relative min-h-[300px] overflow-hidden rounded-tl-[55%] sm:min-h-[380px] lg:min-h-[620px]">
      <Image src={HERO_IMAGE} alt="" fill preload sizes="(min-width: 1024px) 50vw, 100vw" className="object-cover" />
    </div>
  );
}

/** Same hero with an empty text block while the language cookie is read. */
function LandingFallback() {
  return (
    <section className="grid bg-wheat lg:grid-cols-2" aria-hidden="true">
      <div className="min-h-[420px]" />
      <HeroPhoto />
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
      <section className="grid grid-cols-1 bg-wheat lg:grid-cols-2">
        <div className="flex min-w-0 flex-col justify-center gap-6 px-5 py-12 sm:py-16 lg:py-20 lg:pl-[max(1.25rem,calc(100%-600px+1.25rem))] lg:pr-12">
          <h1 className="text-balance text-[clamp(2.4rem,5.2vw,4.5rem)] font-extrabold leading-[1.02] tracking-[-0.035em] text-field-dark">{s.heroTitle}</h1>
          <p className="max-w-[44ch] text-lg leading-relaxed text-ink sm:text-xl">{s.heroText}</p>
          <div className="max-w-[560px]">
            <SearchCombobox
              s={searchDicts[lang]}
              lang={lang}
              variant="page"
              categoryLabels={{ land: s.catLandTitle, machinery: s.catMachineryTitle, market: s.catMarketTitle, service: s.catServiceTitle }}
            />
          </div>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
            <Link href="/elanlar" className="inline-flex h-14 items-center rounded-2xl bg-field px-7 text-lg font-bold text-white hover:bg-field-dark">
              {s.browse}
            </Link>
            <span className="text-base font-semibold text-ink">{s.appSoon}</span>
          </div>
        </div>
        <HeroPhoto />
      </section>

      <section id="kateqoriyalar" className="mx-auto max-w-[1200px] scroll-mt-24 px-5 py-16 sm:py-24">
        <h2 className="text-3xl font-extrabold tracking-tight sm:text-[44px] sm:leading-tight">{s.catTitle}</h2>
        <p className="mt-3 max-w-[60ch] text-lg text-muted">{s.catText}</p>
        <div className="mt-10 grid gap-x-5 gap-y-10 sm:grid-cols-2 lg:grid-cols-6">
          {categories.map((c, i) => (
            <Link key={c.href} href={c.href} className={`group block ${i < 2 ? "lg:col-span-3" : i === 2 ? "lg:col-span-2" : "lg:col-span-4"}`}>
              <Image
                src={c.img}
                alt=""
                width={1200}
                height={800}
                sizes="(min-width: 1024px) 600px, (min-width: 640px) 50vw, 100vw"
                className="h-60 w-full rounded-[var(--radius-card)] object-cover lg:h-[300px]"
              />
              <h3 className="mt-4 text-2xl font-extrabold tracking-tight text-field underline-offset-4 group-hover:underline">{c.title}</h3>
              <p className="mt-1.5 max-w-[48ch] text-base leading-relaxed text-ink-2">{c.text}</p>
            </Link>
          ))}
        </div>
      </section>

      <section id="nece" className="scroll-mt-24 bg-field py-16 text-white sm:py-24">
        <div className="mx-auto grid max-w-[1200px] items-center gap-12 px-5 lg:grid-cols-2">
          <div>
            <h2 className="text-3xl font-extrabold tracking-tight sm:text-4xl">{s.stepsTitle}</h2>
            <ol className="mt-10 flex flex-col gap-9">
              {steps.map((step) => (
                <li key={step.n} className="grid grid-cols-[52px_1fr] gap-4">
                  <span className="text-[56px] font-extrabold leading-[0.8] tracking-tighter text-wheat" aria-hidden="true">{step.n}</span>
                  <span>
                    <span className="block text-xl font-bold">{step.title}</span>
                    <span className="mt-1 block text-base leading-relaxed text-white/85">{step.text}</span>
                  </span>
                </li>
              ))}
            </ol>
          </div>
          <Image src="/images/combine.webp" alt={s.combineAlt} width={800} height={1000} sizes="(min-width: 1024px) 560px, 100vw" className="aspect-[4/5] w-full rounded-[var(--radius-card)] object-cover lg:max-h-[600px]" />
        </div>
      </section>

      <section id="etibar" className="mx-auto max-w-[1200px] scroll-mt-24 px-5 py-20">
        <h2 className="text-3xl font-extrabold tracking-tight sm:text-4xl">{s.trustTitle}</h2>
        <div className="mt-10 grid gap-x-10 gap-y-8 md:grid-cols-3">
          {trust.map((item) => (
            <div key={item.title} className="border-t-[3px] border-field pt-5">
              <h3 className="text-xl font-bold">{item.title}</h3>
              <p className="mt-2 text-base leading-relaxed text-muted">{item.text}</p>
            </div>
          ))}
        </div>
        <p className="mt-6 text-base">
          <Link href="/qaydalar" className="inline-flex min-h-11 items-center font-semibold text-field underline-offset-4 hover:underline">
            {s.footerRules}
          </Link>
        </p>
      </section>

      <section className="bg-wheat">
        <div className="mx-auto flex max-w-[1200px] flex-col items-start gap-6 px-5 py-16 sm:py-24">
          <h2 className="text-balance text-[clamp(2.25rem,6vw,5rem)] font-extrabold leading-[1.02] tracking-[-0.035em] text-field-dark">{s.ctaTitle}</h2>
          <p className="max-w-[54ch] text-lg leading-relaxed text-ink">{s.ctaText}</p>
          <Link href="/elan-yerlesdir" className="inline-flex h-14 items-center rounded-2xl bg-field px-7 text-lg font-bold text-white hover:bg-field-dark">{s.post}</Link>
        </div>
      </section>
    </div>
  );
}
