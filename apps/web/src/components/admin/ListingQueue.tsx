/* eslint-disable @next/next/no-img-element -- listing photos are already resized WebP renditions served by Caddy. */
import { formatAzn, UNIT_LABEL_AZ, type Unit } from "@sifte/shared";
import { serverApi } from "@/lib/server/api";
import { getLang, t } from "@/i18n";
import { admin, type AdminStrings } from "@/i18n/admin";
import { VerifiedMark } from "@/components/ui/Badge";
import { Card, EmptyState, ErrorState, Pager } from "./ui";
import { ListingDecision } from "./ListingDecision";
import { categoryLabel, formatDate, getDistricts, getListingTypes, getStaff, parseCursor } from "./data";

interface QueueListing {
  id: string;
  /** "pending" = hidden until a moderator looks; "active" = live on the site. */
  status: "pending" | "active";
  category: string;
  typeId: number;
  otherText: string | null;
  title: string;
  description: string | null;
  priceTotalQ: number | null;
  priceUnitQ: number | null;
  unit: string | null;
  quantity: string | null;
  districtId: number | null;
  village: string | null;
  createdAt: string;
  seller: { id: string; name: string | null; phone: string | null; verifiedLevel: number; blockedAt: string | null; createdAt: string };
  flags: { code: string; detail: string | null }[];
}

interface Photo {
  id: string;
  position: number;
  urls: Record<string, string>;
}

const FLAG_KEYS: Record<string, keyof AdminStrings> = {
  banned_words_scam: "flagScam",
  banned_words_offensive: "flagOffensive",
  price_land_too_low: "flagLandLow",
  price_land_too_high: "flagLandHigh",
  price_total_too_high: "flagTotalHigh",
  too_many_listings_24h: "flagTooMany",
  auto_hidden_reports: "flagAutoHidden",
};

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-sm font-semibold text-muted">{label}</dt>
      <dd className="text-base text-ink">{children}</dd>
    </div>
  );
}

/**
 * One moderator listing feed: "Yoxlanılacaq elanlar" (/admin/listings/pending) or "Son elanlar"
 * (/admin/listings/recent). Both return the same item shape; the actions depend on each item's status.
 */
export async function ListingQueue({ searchParams, source, basePath }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
  source: "pending" | "recent";
  basePath: string;
}) {
  if (!(await getStaff())) return null;
  const cursor = parseCursor((await searchParams).cursor);
  const [s, lang] = await Promise.all([t(admin), getLang()]);

  let data: { items: QueueListing[]; nextCursor: string | null };
  try {
    data = await serverApi(`/admin/listings/${source}${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ""}`);
  } catch {
    return <ErrorState>{s.loadError}</ErrorState>;
  }
  if (data.items.length === 0 && !cursor) return <EmptyState>{source === "pending" ? s.pendingEmpty : s.recentEmpty}</EmptyState>;

  const [types, districts, photos] = await Promise.all([
    getListingTypes().catch(() => []),
    getDistricts(lang),
    Promise.all(data.items.map((l) => serverApi<Photo[]>(`/media/listings/${l.id}/photos`).catch(() => [] as Photo[]))),
  ]);
  const typeName = new Map(types.map((ty) => [ty.id, lang === "ru" ? ty.nameRu : ty.nameAz]));
  const districtName = new Map(districts.map((d) => [d.id, d.name]));

  return (
    <>
      <ol className="flex flex-col gap-6">
        {data.items.map((l, i) => {
          const unit = l.unit ? UNIT_LABEL_AZ[l.unit as Unit] ?? l.unit : null;
          const place = [l.village, l.districtId != null ? districtName.get(l.districtId) : null].filter(Boolean).join(", ");
          const pics = photos[i].sort((a, b) => a.position - b.position);
          return (
            <li key={l.id}>
              <Card>
                <article aria-labelledby={`l-${l.id}`} className="flex flex-col gap-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex min-w-0 flex-col gap-1">
                      <p
                        className={`w-fit rounded-full px-3 py-0.5 text-sm font-bold ${
                          l.status === "active" ? "bg-field-soft text-field-dark" : "bg-[#fff1d6] text-[#7a4e00]"
                        }`}
                      >
                        {l.status === "active" ? s.statusLive : s.statusHidden}
                      </p>
                      <p className="text-sm font-semibold text-muted">
                        {categoryLabel(s, l.category)} · {typeName.get(l.typeId) ?? "—"}
                      </p>
                      <h2 id={`l-${l.id}`} className="break-words text-xl font-extrabold text-ink sm:text-2xl">{l.title}</h2>
                    </div>
                    <p className="text-right">
                      <span className="block text-2xl font-extrabold text-ink">{l.priceTotalQ != null ? formatAzn(l.priceTotalQ) : s.negotiable}</span>
                      {l.priceUnitQ != null && unit && <span className="block text-sm font-bold text-field">{formatAzn(l.priceUnitQ)} / {unit}</span>}
                    </p>
                  </div>

                  <section aria-label={s.flagsTitle} className={`rounded-2xl p-4 ${l.flags.length ? "bg-[#fff1d6]" : "bg-field-soft"}`}>
                    {l.flags.length ? (
                      <>
                        <h3 className="mb-2 text-base font-bold text-[#7a4e00]">{s.flagsTitle}</h3>
                        <ul className="flex flex-col gap-1.5">
                          {l.flags.map((f) => (
                            <li key={f.code} className="text-base text-ink">
                              <span className="font-semibold">{s[FLAG_KEYS[f.code] ?? "flagUnknown"]}</span>
                              {f.detail && <span className="text-ink-2"> — {f.detail}</span>}
                            </li>
                          ))}
                        </ul>
                      </>
                    ) : (
                      <p className="text-base font-semibold text-field-dark">{s.noFlags}</p>
                    )}
                  </section>

                  {pics.length ? (
                    <ul aria-label={s.photosLabel} className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-4">
                      {pics.map((p, n) => (
                        <li key={p.id}>
                          <a href={p.urls["1600"] ?? p.urls["960"]} target="_blank" rel="noopener noreferrer" className="block overflow-hidden rounded-xl">
                            <img
                              src={p.urls["400"] ?? p.urls["960"]}
                              alt={`${s.photoAlt} ${n + 1}`}
                              loading="lazy"
                              className="aspect-[4/3] w-full bg-line object-cover transition hover:opacity-90"
                            />
                          </a>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="rounded-xl bg-ground p-4 text-base text-muted">{s.noPhotos}</p>
                  )}

                  <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
                    <div className="flex flex-col gap-4">
                      <dl className="grid gap-4 sm:grid-cols-2">
                        {l.quantity && <Row label={s.quantity}>{l.quantity} {unit ?? ""}</Row>}
                        {l.otherText && <Row label={s.otherText}>{l.otherText}</Row>}
                        {place && <Row label={s.place}>{place}</Row>}
                        <Row label={s.posted}>{formatDate(l.createdAt, lang, true)}</Row>
                      </dl>
                      <div>
                        <h3 className="mb-1 text-sm font-semibold text-muted">{s.description}</h3>
                        <p className="max-w-[72ch] whitespace-pre-line break-words text-base leading-relaxed text-ink">
                          {l.description?.trim() || s.noDescription}
                        </p>
                      </div>
                    </div>
                    <section aria-label={s.seller} className="h-fit rounded-2xl border border-line p-4">
                      <h3 className="mb-3 text-sm font-semibold text-muted">{s.seller}</h3>
                      <p className="flex items-center gap-1.5 text-lg font-bold text-ink">
                        {l.seller.name ?? s.noName}
                        {l.seller.verifiedLevel >= 2 && <VerifiedMark label={s.verified} />}
                      </p>
                      <dl className="mt-3 flex flex-col gap-3">
                        <Row label={s.phone}>
                          {l.seller.phone ? <a href={`tel:${l.seller.phone}`} className="font-semibold text-field underline-offset-2 hover:underline">{l.seller.phone}</a> : s.noPhone}
                        </Row>
                        <Row label={s.memberSince}>{formatDate(l.seller.createdAt, lang)}</Row>
                        <Row label={s.verified}>{l.seller.verifiedLevel >= 2 ? s.verified : s.notVerified}</Row>
                      </dl>
                      {l.seller.blockedAt && <p className="mt-3 font-bold text-danger">{s.blocked}</p>}
                    </section>
                  </div>

                  <ListingDecision id={l.id} s={s} live={l.status === "active"} />
                </article>
              </Card>
            </li>
          );
        })}
      </ol>
      <Pager basePath={basePath} nextCursor={data.nextCursor} hasCursor={!!cursor} nextLabel={s.nextPage} firstLabel={s.firstPage} />
    </>
  );
}
