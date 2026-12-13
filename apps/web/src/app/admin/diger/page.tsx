import { Suspense } from "react";
import { serverApi } from "@/lib/server/api";
import { getLang, t } from "@/i18n";
import { admin } from "@/i18n/admin";
import { Card, CategoryTabs, EmptyState, ErrorState, PageTitle, Skeleton } from "@/components/admin/ui";
import { OtherGroupActions } from "@/components/admin/OtherGroupActions";
import { CATEGORIES, categoryLabel, getListingTypes, getStaff, parseCategory } from "@/components/admin/data";

interface OtherGroup {
  normalizedText: string;
  count: number;
  sampleTexts: string[];
  sampleListingIds: string[];
}

async function Groups({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const me = await getStaff();
  if (!me) return null;
  const category = parseCategory((await searchParams).category);
  const [s, lang] = await Promise.all([t(admin), getLang()]);

  let groups: OtherGroup[];
  let types: Awaited<ReturnType<typeof getListingTypes>>;
  const canCreate = me.role === "admin";
  try {
    [groups, types] = await Promise.all([
      serverApi<OtherGroup[]>(`/admin/other-groups?category=${category}`),
      getListingTypes(category),
    ]);
  } catch {
    return <ErrorState>{s.loadError}</ErrorState>;
  }

  const options = types
    .filter((ty) => !ty.isOther && ty.category === category)
    .map((ty) => ({ id: ty.id, name: lang === "ru" ? ty.nameRu : ty.nameAz }));

  return (
    <>
      <CategoryTabs
        basePath="/admin/diger"
        current={category}
        label={s.categoryFilter}
        items={CATEGORIES.map((c) => ({ value: c, label: categoryLabel(s, c) }))}
      />
      {groups.length === 0 ? (
        <EmptyState>{s.otherEmpty}</EmptyState>
      ) : (
        <ul className="flex flex-col gap-4">
          {groups.map((g, i) => (
            <li key={g.normalizedText}>
              <Card>
                <article aria-labelledby={`og-${i}`} className="flex flex-col gap-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h2 id={`og-${i}`} className="break-words text-xl font-extrabold text-ink">{g.normalizedText}</h2>
                    <span className="inline-flex h-9 items-center rounded-full bg-field-soft px-3 text-base font-bold text-field-dark">
                      {g.count} {s.listingsCount}
                    </span>
                  </div>
                  <div>
                    <h3 className="mb-1.5 text-sm font-semibold text-muted">{s.samples}</h3>
                    <ul className="flex flex-wrap gap-2">
                      {g.sampleTexts.map((text) => (
                        <li key={text} className="break-words rounded-full bg-ground px-3 py-1.5 text-[15px] text-ink">{text}</li>
                      ))}
                    </ul>
                  </div>
                  <OtherGroupActions category={category} normalizedText={g.normalizedText} types={options} canCreate={canCreate} s={s} />
                </article>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

async function Title() {
  const s = await t(admin);
  return <PageTitle title={s.otherTitle} intro={s.otherIntro} />;
}

export default function OtherGroupsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return (
    <>
      <Suspense fallback={<div className="mb-6 h-9 w-64 animate-pulse rounded-xl bg-line" />}>
        <Title />
      </Suspense>
      <Suspense fallback={<Skeleton />}>
        <Groups searchParams={searchParams} />
      </Suspense>
    </>
  );
}
