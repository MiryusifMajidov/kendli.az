import Link from "next/link";
import type { ReactNode } from "react";
import { getLang, type Lang } from "@/i18n";
import { infoPages, marketing, type InfoSection } from "@/i18n/marketing";
import { CONTACT_EMAIL, INFO_PAGES, type InfoPageKey } from "./site";

/** Shared frame for the four information pages: title, lead, content and a side list of the other pages. */
function InfoFrame({ lang, current, title, lead, children, navTitles, navLabel, footer }: {
  lang: Lang;
  current: InfoPageKey;
  title: string;
  lead: string;
  children: ReactNode;
  navTitles: Record<InfoPageKey, string>;
  navLabel: string;
  footer: ReactNode;
}) {
  return (
    <div lang={lang} className="mx-auto grid grid-cols-1 max-w-[1200px] gap-10 px-5 py-12 sm:py-16 lg:grid-cols-[minmax(0,1fr)_260px]">
      <article className="min-w-0 max-w-[760px]">
        <h1 className="hyphens-auto break-words text-[32px] font-extrabold leading-tight tracking-tight sm:text-4xl">{title}</h1>
        <p className="mt-4 text-lg leading-relaxed text-ink-2 sm:text-xl">{lead}</p>
        <div className="mt-10 flex flex-col gap-10">{children}</div>
        {footer}
      </article>
      <nav aria-label={navLabel} className="order-first lg:order-none">
        <ul className="flex gap-2 overflow-x-auto pb-1 lg:sticky lg:top-24 lg:flex-col lg:overflow-visible">
          {INFO_PAGES.map((p) => {
            const active = p.key === current;
            return (
              <li key={p.href} className="shrink-0">
                <Link
                  href={p.href}
                  aria-current={active ? "page" : undefined}
                  className={`flex min-h-11 items-center rounded-xl px-4 text-base font-semibold transition ${active ? "bg-field text-white" : "border border-line bg-white text-ink-2 hover:bg-field-soft lg:border-transparent lg:bg-transparent"}`}
                >
                  {navTitles[p.key]}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}

function Section({ section }: { section: InfoSection }) {
  return (
    <section>
      <h2 className="text-2xl font-extrabold tracking-tight">{section.heading}</h2>
      {section.paragraphs.map((p) => (
        <p key={p} className="mt-3 text-[17px] leading-relaxed text-ink-2">{p}</p>
      ))}
      {section.list && (
        <ul className="mt-3 flex list-disc flex-col gap-2 pl-6 text-[17px] leading-relaxed text-ink-2 marker:text-field">
          {section.list.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      )}
    </section>
  );
}

function HelpCard({ title, text, linkLabel }: { title: string; text: string; linkLabel: string }) {
  return (
    <aside className="mt-12 flex flex-col items-start gap-3 rounded-[var(--radius-card)] border border-line bg-field-soft p-6">
      <h2 className="text-xl font-extrabold">{title}</h2>
      <p className="text-base leading-relaxed text-ink-2">{text}</p>
      <Link href="/elanlar" className="inline-flex h-12 items-center rounded-2xl bg-field px-5 text-base font-bold text-white hover:bg-field-dark">
        {linkLabel}
      </Link>
    </aside>
  );
}

async function load() {
  const lang = await getLang();
  const s = marketing[lang];
  const navTitles: Record<InfoPageKey, string> = { about: s.navAbout, rules: s.footerRules, privacy: s.footerPrivacy, deletion: s.footerDeletion, help: s.navHelp };
  return { lang, s, pages: infoPages[lang], navTitles };
}

export async function InfoPageView({ page }: { page: Exclude<InfoPageKey, "help"> }) {
  const { lang, s, pages, navTitles } = await load();
  const content = pages[page];
  return (
    <InfoFrame
      lang={lang}
      current={page}
      title={content.title}
      lead={content.lead}
      navTitles={navTitles}
      navLabel={s.infoNavLabel}
      footer={<HelpCard title={s.stillQuestions} text={s.stillQuestionsText} linkLabel={s.browse} />}
    >
      {content.sections.map((section) => (
        <Section key={section.heading} section={section} />
      ))}
      {CONTACT_EMAIL && (page === "privacy" || page === "deletion") && (
        <section>
          <h2 className="text-2xl font-extrabold tracking-tight">{s.contactTitle}</h2>
          <p className="mt-3 text-[17px] leading-relaxed text-ink-2">
            {s.contactText} <a className="font-semibold text-field underline" href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>
          </p>
        </section>
      )}
    </InfoFrame>
  );
}

export async function FaqView() {
  const { lang, s, pages, navTitles } = await load();
  const faq = pages.help;
  // Our own static FAQ text, escaped so no "<" can close the script tag.
  const jsonLd = JSON.stringify({
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faq.items.map((item) => ({
      "@type": "Question",
      name: item.question,
      acceptedAnswer: { "@type": "Answer", text: item.answer.join(" ") },
    })),
  }).replace(/</g, "\\u003c");
  return (
    <InfoFrame
      lang={lang}
      current="help"
      title={faq.title}
      lead={faq.lead}
      navTitles={navTitles}
      navLabel={s.infoNavLabel}
      footer={<HelpCard title={s.stillQuestions} text={s.stillQuestionsText} linkLabel={s.browse} />}
    >
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd }} />
      <div className="flex flex-col gap-3">
        {faq.items.map((item) => (
          <details key={item.id} id={item.id} className="group scroll-mt-24 rounded-[var(--radius-card)] border border-line bg-white">
            <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 rounded-[var(--radius-card)] px-5 py-3 text-lg font-bold [&::-webkit-details-marker]:hidden">
              {item.question}
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="shrink-0 text-field transition group-open:rotate-180">
                <path d="m6 9 6 6 6-6" />
              </svg>
            </summary>
            <div className="flex flex-col gap-3 px-5 pb-5">
              {item.answer.map((p) => (
                <p key={p} className="text-[17px] leading-relaxed text-ink-2">{p}</p>
              ))}
            </div>
          </details>
        ))}
      </div>
    </InfoFrame>
  );
}

/** Placeholder while the language cookie is read. */
export function InfoPageSkeleton() {
  return (
    <div className="mx-auto max-w-[1200px] px-5 py-12 sm:py-16" aria-hidden="true">
      <div className="h-10 w-2/3 max-w-md animate-pulse rounded-xl bg-line" />
      <div className="mt-5 h-6 w-full max-w-2xl animate-pulse rounded-lg bg-line" />
      <div className="mt-3 h-6 w-4/5 max-w-xl animate-pulse rounded-lg bg-line" />
      <div className="mt-12 h-8 w-1/2 max-w-sm animate-pulse rounded-xl bg-line" />
      <div className="mt-4 h-24 w-full max-w-2xl animate-pulse rounded-xl bg-line" />
    </div>
  );
}
