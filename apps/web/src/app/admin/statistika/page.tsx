import { Suspense } from "react";
import Link from "next/link";
import { serverApi } from "@/lib/server/api";
import { getLang, t } from "@/i18n";
import { admin } from "@/i18n/admin";
import { ErrorState, PageTitle, Skeleton } from "@/components/admin/ui";
import { countText } from "@/components/listing/format";
import { getStaff } from "@/components/admin/data";

interface Stats {
  users: { total: number; new7d: number; blocked: number };
  listings: { active: number; pending: number; new7d: number };
  reports: { open: number };
  verifications: { pending: number };
  messages: { last7d: number };
}

interface TileData {
  label: string;
  value: number;
  /** The queue where this number is worked off. */
  href?: string;
}

function Tile({ label, value, href, openLabel, lang }: TileData & { openLabel: string; lang: "az" | "ru" }) {
  const body = (
    <>
      <span className="text-base font-semibold text-muted">{label}</span>
      <span className="text-[28px] font-extrabold tabular-nums tracking-tight text-ink">{countText(value, lang)}</span>
      {href && <span className="text-base font-semibold text-field">{openLabel} <span aria-hidden="true">→</span></span>}
    </>
  );
  const box = "flex h-full flex-col gap-1 rounded-[var(--radius-card)] border bg-white p-4 sm:p-5";
  if (!href) return <div className={`${box} border-line`}>{body}</div>;
  return <Link href={href} className={`${box} hover:bg-field-soft ${value > 0 ? "border-field" : "border-line"}`}>{body}</Link>;
}

async function Statistics() {
  if (!(await getStaff())) return null;
  const [s, lang] = await Promise.all([t(admin), getLang()]);
  let d: Stats;
  try {
    d = await serverApi<Stats>("/admin/stats");
  } catch {
    return <ErrorState>{s.loadError}</ErrorState>;
  }
  const groups: { id: string; title: string; tiles: TileData[] }[] = [
    {
      id: "work",
      title: s.statsWork,
      tiles: [
        { label: s.statsPendingListings, value: d.listings.pending, href: "/admin" },
        { label: s.statsOpenReports, value: d.reports.open, href: "/admin/sikayetler" },
        { label: s.statsPendingVerifications, value: d.verifications.pending, href: "/admin/tesdiq" },
      ],
    },
    {
      id: "users",
      title: s.usersTitle,
      tiles: [
        { label: s.statsUsersTotal, value: d.users.total },
        { label: s.statsNew7d, value: d.users.new7d },
        { label: s.statsUsersBlocked, value: d.users.blocked },
      ],
    },
    {
      id: "activity",
      title: s.statsActivity,
      tiles: [
        { label: s.statsActiveListings, value: d.listings.active },
        { label: s.statsNewListings, value: d.listings.new7d },
        { label: s.statsMessages, value: d.messages.last7d },
      ],
    },
  ];

  return (
    <div className="flex flex-col gap-8">
      {groups.map((g) => (
        <section key={g.id} aria-labelledby={`stats-${g.id}`}>
          <h2 id={`stats-${g.id}`} className="mb-3 text-xl font-extrabold text-ink">{g.title}</h2>
          <ul className="grid grid-cols-1 gap-3 min-[480px]:grid-cols-2 md:grid-cols-3">
            {g.tiles.map((tile) => <li key={tile.label}><Tile {...tile} openLabel={s.statsOpenQueue} lang={lang} /></li>)}
          </ul>
        </section>
      ))}
    </div>
  );
}

async function Title() {
  const s = await t(admin);
  return <PageTitle title={s.statsTitle} intro={s.statsIntro} />;
}

export default function StatisticsPage() {
  return (
    <>
      <Suspense fallback={<div className="mb-6 h-9 w-64 animate-pulse rounded-xl bg-line" />}>
        <Title />
      </Suspense>
      <Suspense fallback={<Skeleton />}>
        <Statistics />
      </Suspense>
    </>
  );
}
