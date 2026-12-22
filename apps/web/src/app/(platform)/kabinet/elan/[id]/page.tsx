import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { getClientConfig } from "@/lib/server/config";
import { requireSession } from "@/lib/server/session";
import { serverApi } from "@/lib/server/api";
import { getLang, t } from "@/i18n";
import { account, fill } from "@/i18n/account";
import { ButtonLink } from "@/components/ui/Button";
import { StatsChart } from "@/components/account/StatsChart";
import { StatusBadge } from "@/components/account/StatusBadge";
import { notFoundOn } from "@/components/account/data";
import type { ListingFullDto } from "@/components/account/types";

export const metadata: Metadata = { title: "Statistika · Статистика", robots: { index: false } };

type Props = { params: Promise<{ id: string }> };

interface Counts { views: number; phoneClicks: number; whatsappClicks: number; messages: number; saves: number }
interface StatsDto {
  totals: Counts;
  today: Counts;
  daily: Array<{ day: string; views: number }>;
}

function Tile({ label, value, today, scope, isPublic }: { label: string; value: number; today: string; scope: string; isPublic: boolean }) {
  return (
    <div className="flex flex-col gap-1 rounded-[var(--radius-card)] border border-line bg-white p-4 sm:p-5">
      <p className="text-base font-semibold text-muted">{label}</p>
      <p className="text-[30px] font-extrabold tabular-nums leading-tight tracking-tight">{value.toLocaleString("az-AZ")}</p>
      <p className="text-sm font-semibold text-field">{today}</p>
      <p className={`mt-1 inline-flex w-fit items-center gap-1 rounded-full px-2 py-0.5 text-sm font-bold ${isPublic ? "bg-field-soft text-field-dark" : "bg-[#e8ede5] text-ink-2"}`}>
        {scope}
      </p>
    </div>
  );
}

async function Stats({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await requireSession(`/kabinet/elan/${id}`);
  const [s, lang, stats, full, { promotions }] = await Promise.all([
    t(account),
    getLang(),
    serverApi<StatsDto>(`/listings/${encodeURIComponent(id)}/stats`).catch(notFoundOn),
    serverApi<ListingFullDto>(`/listings/${encodeURIComponent(id)}/full`).catch(notFoundOn),
    getClientConfig(),
  ]);
  const l = full.listing;
  const locale = lang === "ru" ? "ru-RU" : "az-AZ";
  const series = stats.daily.map((d) => ({
    label: new Date(`${d.day}T12:00:00Z`).toLocaleDateString(locale, { weekday: "short", timeZone: "UTC" }),
    value: d.views,
  }));
  const weekTotal = series.reduce((a, d) => a + d.value, 0);
  const max = Math.max(0, ...series.map((d) => d.value));
  const tiles: { key: keyof Counts; label: string; isPublic: boolean }[] = [
    { key: "views", label: s.statsViews, isPublic: true },
    // Without a number nobody can call, so these would always stay at zero.
    ...(full.seller.hasPhone
      ? [
          { key: "phoneClicks" as const, label: s.statsPhone, isPublic: false },
          { key: "whatsappClicks" as const, label: s.statsWhatsapp, isPublic: false },
        ]
      : []),
    { key: "messages", label: s.statsMessages, isPublic: false },
    { key: "saves", label: s.statsSaves, isPublic: false },
  ];

  return (
    <div className="mx-auto flex max-w-[960px] flex-col gap-6">
      <Link href="/kabinet" className="inline-flex min-h-11 w-fit items-center gap-2 text-base font-bold text-field hover:underline">← {s.backToDashboard}</Link>
      <div className="flex flex-col gap-2">
        <h1 className="text-[28px] font-extrabold tracking-tight">{s.statsTitle}</h1>
        <p className="flex flex-wrap items-center gap-2 text-lg font-semibold text-ink-2">
          <span className="min-w-0">{l.title}</span>
          <StatusBadge status={l.status} label={s[`status_${l.status}`]} />
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-5">
        {tiles.map((tile) => (
          <Tile
            key={tile.key}
            label={tile.label}
            value={stats.totals[tile.key]}
            today={fill(s.statsToday, { n: stats.today[tile.key] })}
            scope={tile.isPublic ? s.statsPublic : s.statsPrivate}
            isPublic={tile.isPublic}
          />
        ))}
      </div>

      <section className="rounded-[var(--radius-card)] border border-line bg-white p-4 sm:p-6">
        <StatsChart
          data={series}
          title={s.statsChartTitle}
          summary={fill(s.statsChartSummary, { n: weekTotal, max })}
          dayLabel={s.statsDay}
          valueLabel={s.statsViews}
        />
      </section>

      <p className="flex items-start gap-3 rounded-2xl bg-field-soft p-4 text-base leading-relaxed text-field-dark">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true" className="mt-0.5 shrink-0">
          <circle cx="12" cy="12" r="10" /><path d="M12 16v-4M12 8h.01" />
        </svg>
        {full.seller.hasPhone ? s.statsNote : s.statsNoteNoPhone}
      </p>

      <div className="flex flex-wrap gap-3">
        <ButtonLink href={`/elan/${l.id}`} variant="secondary">{s.openListing}</ButtonLink>
        {l.status !== "archived" && <ButtonLink href={`/kabinet/elan/${l.id}/redakte`} variant="secondary">{s.actEdit}</ButtonLink>}
        {promotions && l.status === "active" && <ButtonLink href={`/kabinet/elan/${l.id}/one-cixar`} variant="wheat">{s.actPromote}</ButtonLink>}
      </div>
    </div>
  );
}

export default function ListingStatsPage({ params }: Props) {
  return (
    <Suspense fallback={<div className="mx-auto h-[600px] max-w-[960px] animate-pulse rounded-[var(--radius-card)] bg-line" />}>
      <Stats params={params} />
    </Suspense>
  );
}
