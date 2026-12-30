import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { serverApi, ServerApiError } from "@/lib/server/api";
import { getLang, t } from "@/i18n";
import { admin, type AdminStrings } from "@/i18n/admin";
import { Badge, VerifiedMark } from "@/components/ui/Badge";
import { ButtonLink } from "@/components/ui/Button";
import { LoadMoreLink } from "@/components/browse/LoadMoreLink";
import { countText } from "@/components/listing/format";
import { EmptyState, ErrorState, Forbidden, PageTitle, Skeleton } from "@/components/admin/ui";
import { UserActions, UserNotices } from "@/components/admin/UserActions";
import { UserFilters } from "@/components/admin/UserFilters";
import { formatDate, getStaff } from "@/components/admin/data";
import { loadUsers, MAX_PAGES, moreHref, parseUsersView, roleChoices, usersHref, type AdminUser, type UsersPage } from "@/components/admin/users";

const COLUMNS = "xl:grid-cols-[minmax(0,1fr)_170px_110px_110px_170px]";

function Row({ u, isSelf, lang, s }: { u: AdminUser; isSelf: boolean; lang: "az" | "ru"; s: AdminStrings }) {
  const name = u.name ?? s.noName;
  const roleName = { user: s.roleUser, moderator: s.roleModerator, admin: s.roleAdmin }[u.role];
  const facts = [
    { label: s.colActiveListings, value: countText(u.activeListings, lang) },
    { label: s.colOpenReports, value: countText(u.openReports, lang), alert: u.openReports > 0 },
    { label: s.memberSince, value: formatDate(u.createdAt, lang) },
  ];
  return (
    <li className="flex flex-col gap-4 rounded-[var(--radius-card)] border border-line bg-white p-4 sm:p-5">
      <div className={`grid grid-cols-1 gap-3 xl:items-center xl:gap-4 ${COLUMNS}`}>
        <div className="flex min-w-0 items-center gap-3">
          <span className="grid size-12 shrink-0 place-items-center overflow-hidden rounded-full bg-[#dce8dc] text-lg font-extrabold text-ink-2">
            {u.avatarUrl ? <img src={u.avatarUrl} alt="" loading="lazy" className="size-full object-cover" /> : <span aria-hidden="true">{name.slice(0, 1).toUpperCase()}</span>}
          </span>
          <div className="min-w-0">
            <h2 className="flex items-center gap-1.5 text-lg font-extrabold text-ink">
              <span className="min-w-0 break-words">{name}</span>
              {u.verifiedLevel >= 2 && <VerifiedMark label={s.verified} />}
            </h2>
            <p className="break-all text-base text-ink-2">{u.email ?? s.noEmail}</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <Badge tone={u.role === "user" ? "muted" : u.role === "admin" ? "sale" : "active"}>{roleName}</Badge>
          {u.blockedAt && <Badge tone="rejected">{s.blocked}</Badge>}
          {isSelf && <Badge tone="pending">{s.itIsYou}</Badge>}
        </div>
        {facts.map((f) => (
          <p key={f.label} className="flex justify-between gap-3 text-base xl:block">
            <span className="text-muted xl:sr-only">{f.label}: </span>
            <span className={`font-semibold tabular-nums ${f.alert ? "text-danger" : "text-ink"}`}>{f.value}</span>
          </p>
        ))}
      </div>
      {(!u.blockedAt || !isSelf) && (
        <div className="flex flex-wrap items-center gap-2 border-t border-line pt-3">
          {/* The public page of a blocked seller does not exist. */}
          {!u.blockedAt && (
            <Link href={`/satici/${u.id}`} target="_blank" aria-label={`${s.openProfile}: ${name}`} className="inline-flex min-h-12 items-center rounded-2xl px-3 text-base font-semibold text-field underline-offset-2 hover:underline">
              {s.openProfile}
            </Link>
          )}
          {!isSelf && <UserActions userId={u.id} name={u.name ?? u.email ?? s.noName} role={u.role} blocked={!!u.blockedAt} choices={roleChoices(u)} s={s} />}
        </div>
      )}
    </li>
  );
}

async function Users({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const me = await getStaff();
  if (!me) return null;
  const [s, lang, view] = await Promise.all([t(admin), getLang(), searchParams.then(parseUsersView)]);
  if (me.role !== "admin") return <Forbidden title={s.forbiddenTitle} text={s.usersAdminOnly} backLabel={s.backToSite} />;

  let data: UsersPage | null = null;
  try {
    data = await loadUsers(view, (path) => serverApi<UsersPage>(path));
  } catch (e) {
    // A stale or edited ?cursor= link: start again from the newest users.
    if (view.cursor && e instanceof ServerApiError && e.status === 400) redirect(usersHref(view));
  }

  return (
    <>
      <PageTitle title={s.usersTitle} intro={s.usersIntro} />
      <UserFilters filters={{ q: view.q, role: view.role, status: view.status }} s={s} />
      {!data ? (
        <ErrorState>{s.loadError}</ErrorState>
      ) : (
        <UserNotices view={usersHref(view)}>
          <p role="status" className={data.items.length ? "mb-3 text-base text-ink-2" : "sr-only"}>
            {data.items.length ? `${s.usersShown}: ${data.items.length}` : s.usersEmpty}
          </p>
          {data.items.length === 0 ? (
            <EmptyState>{s.usersEmpty}</EmptyState>
          ) : (
            <>
              <div aria-hidden="true" className={`mb-2 hidden gap-4 px-5 text-sm font-bold text-muted xl:grid ${COLUMNS}`}>
                <span>{s.targetUser}</span>
                <span>{s.role}</span>
                <span>{s.colActiveListings}</span>
                <span>{s.colOpenReports}</span>
                <span>{s.memberSince}</span>
              </div>
              <ul className="flex flex-col gap-3">
                {data.items.map((u) => <Row key={u.id} u={u} isSelf={u.id === me.id} lang={lang} s={s} />)}
              </ul>
            </>
          )}
          {(view.cursor || data.nextCursor) && (
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              {view.cursor && <ButtonLink href={usersHref(view)} variant="secondary" size="lg">{s.firstPage}</ButtonLink>}
              {/* After the last page of this screen a new one replaces it, so that link opens from the top. */}
              {data.nextCursor && (view.page < MAX_PAGES ? (
                <LoadMoreLink href={moreHref(view, data.nextCursor)} label={s.usersMore} pendingLabel={s.working} />
              ) : (
                <ButtonLink href={moreHref(view, data.nextCursor)} variant="secondary" size="lg">{s.nextPage}</ButtonLink>
              ))}
            </div>
          )}
        </UserNotices>
      )}
    </>
  );
}

/** "İstifadəçilər": administrators find an account, block it or change its role. */
export default function UsersAdminPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return (
    <Suspense fallback={<Skeleton />}>
      <Users searchParams={searchParams} />
    </Suspense>
  );
}
