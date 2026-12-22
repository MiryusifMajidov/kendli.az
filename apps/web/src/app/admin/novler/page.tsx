import { Suspense } from "react";
import { t } from "@/i18n";
import { admin } from "@/i18n/admin";
import { Card, CategoryTabs, EmptyState, ErrorState, PageTitle, Skeleton } from "@/components/admin/ui";
import { CreateTypeForm } from "@/components/admin/CreateTypeForm";
import { CATEGORIES, categoryLabel, getListingTypes, getStaff, parseCategory } from "@/components/admin/data";

async function Types({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const me = await getStaff();
  if (!me) return null;
  const category = parseCategory((await searchParams).category);
  const s = await t(admin);

  let types: Awaited<ReturnType<typeof getListingTypes>>;
  const isAdmin = me.role === "admin";
  try {
    types = (await getListingTypes(category)).filter((x) => x.category === category);
  } catch {
    return <ErrorState>{s.loadError}</ErrorState>;
  }

  return (
    <>
      <CategoryTabs
        basePath="/admin/novler"
        current={category}
        label={s.categoryFilter}
        items={CATEGORIES.map((c) => ({ value: c, label: categoryLabel(s, c) }))}
      />
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_420px]">
        {types.length === 0 ? (
          <EmptyState>{s.typesEmpty}</EmptyState>
        ) : (
          <Card className="h-fit p-0 sm:p-0">
            <table className="w-full border-collapse text-left text-base">
              <caption className="sr-only">{s.typesTitle}: {categoryLabel(s, category)}</caption>
              <thead>
                <tr className="border-b border-line text-sm text-muted">
                  <th scope="col" className="px-4 py-3 font-semibold">{s.nameAz}</th>
                  <th scope="col" className="px-4 py-3 font-semibold">{s.nameRu}</th>
                  <th scope="col" className="hidden px-4 py-3 font-semibold sm:table-cell">{s.slug}</th>
                </tr>
              </thead>
              <tbody>
                {types.map((ty) => (
                  <tr key={ty.id} className="border-b border-line last:border-0">
                    <td className="px-4 py-3 font-semibold text-ink">
                      <span className="break-words">{ty.nameAz}</span>
                      {ty.isOther && (
                        <span className="ml-2 inline-flex h-6 items-center rounded-md bg-[#e8ede5] px-2 text-xs font-bold text-ink-2">{s.otherBadge}</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-ink-2" lang="ru">{ty.nameRu}</td>
                    <td className="hidden px-4 py-3 font-mono text-sm text-muted sm:table-cell">{ty.slug}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        )}
        <Card className="h-fit">
          <h2 className="mb-4 text-xl font-extrabold text-ink">{s.createTypeTitle}</h2>
          {isAdmin ? <CreateTypeForm key={category} category={category} s={s} /> : <p className="text-base text-ink-2">{s.adminOnly}</p>}
        </Card>
      </div>
    </>
  );
}

async function Title() {
  const s = await t(admin);
  return <PageTitle title={s.typesTitle} intro={s.typesIntro} />;
}

export default function TypesPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return (
    <>
      <Suspense fallback={<div className="mb-6 h-9 w-64 animate-pulse rounded-xl bg-line" />}>
        <Title />
      </Suspense>
      <Suspense fallback={<Skeleton />}>
        <Types searchParams={searchParams} />
      </Suspense>
    </>
  );
}
