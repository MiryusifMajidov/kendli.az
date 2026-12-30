import Link from "next/link";
import type { ReactNode } from "react";
import { buttonClass } from "@/components/ui/Button";

export function PageTitle({ title, intro }: { title: string; intro?: string }) {
  return (
    <header className="mb-6 flex flex-col gap-2">
      <h1 className="text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">{title}</h1>
      {intro && <p className="max-w-[70ch] text-base text-ink-2">{intro}</p>}
    </header>
  );
}

export function EmptyState({ children }: { children: ReactNode }) {
  return <p className="rounded-[var(--radius-card)] border border-line bg-white p-8 text-center text-lg text-ink-2">{children}</p>;
}

export function ErrorState({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="rounded-[var(--radius-card)] border border-danger/30 bg-white p-6 text-base font-semibold text-danger">
      {children}
    </p>
  );
}

/** The 403 screen, for the whole panel or for one administrator-only page inside it. */
export function Forbidden({ title, text, backLabel }: { title: string; text: string; backLabel: string }) {
  return (
    <div className="mx-auto flex max-w-xl flex-col items-center gap-4 px-4 py-16 text-center">
      <p className="text-6xl font-extrabold text-line-strong" aria-hidden="true">403</p>
      <h1 className="text-2xl font-extrabold text-ink">{title}</h1>
      <p className="text-lg text-ink-2">{text}</p>
      <Link href="/" className="inline-flex h-12 items-center rounded-2xl bg-field px-5 text-base font-bold text-white hover:bg-field-dark">
        {backLabel}
      </Link>
    </div>
  );
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <section className={`rounded-[var(--radius-card)] border border-line bg-white p-4 sm:p-6 ${className}`}>{children}</section>;
}

/** Keyset paging: the API only knows "next", so "back" returns to the start of the queue. */
export function Pager({ basePath, nextCursor, hasCursor, extra = {}, nextLabel, firstLabel }: {
  basePath: string;
  nextCursor: string | null;
  hasCursor: boolean;
  extra?: Record<string, string>;
  nextLabel: string;
  firstLabel: string;
}) {
  if (!nextCursor && !hasCursor) return null;
  const href = (cursor?: string) => {
    const q = new URLSearchParams(extra);
    if (cursor) q.set("cursor", cursor);
    const s = q.toString();
    return s ? `${basePath}?${s}` : basePath;
  };
  return (
    <div className="mt-6 flex flex-wrap gap-3">
      {hasCursor && <Link href={href()} className={buttonClass("secondary")}>{firstLabel}</Link>}
      {nextCursor && <Link href={href(nextCursor)} className={buttonClass("secondary")}>{nextLabel}</Link>}
    </div>
  );
}

export function CategoryTabs({ basePath, current, items, label }: {
  basePath: string;
  current: string;
  items: { value: string; label: string }[];
  label: string;
}) {
  return (
    <nav aria-label={label} className="mb-6">
      <ul className="flex flex-wrap gap-2">
        {items.map((i) => (
          <li key={i.value}>
            <Link
              href={`${basePath}?category=${i.value}`}
              aria-current={i.value === current ? "page" : undefined}
              className={`inline-flex h-11 items-center rounded-full border-[1.5px] px-4 text-[15px] font-semibold transition ${
                i.value === current ? "border-field bg-field-soft text-field-dark" : "border-line-strong bg-white text-ink hover:bg-ground"
              }`}
            >
              {i.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export function Skeleton() {
  return (
    <div className="flex flex-col gap-4" aria-hidden="true">
      <div className="h-9 w-64 animate-pulse rounded-xl bg-line" />
      <div className="h-48 animate-pulse rounded-[var(--radius-card)] bg-line" />
      <div className="h-48 animate-pulse rounded-[var(--radius-card)] bg-line" />
    </div>
  );
}
