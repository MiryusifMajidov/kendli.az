import { ListingCard, type ListingCardData } from "@/components/ListingCard";
import { ButtonLink } from "@/components/ui/Button";
import { redirect } from "next/navigation";
import { serverApi, ServerApiError } from "@/lib/server/api";
import { t } from "@/i18n";
import { common } from "@/i18n/common";
import { AccountSidebar } from "./AccountSidebar";
import { endSessionOn, loadAccount } from "./data";
import type { Page } from "./types";

type ReactionItem = Omit<ListingCardData, "photoUrl"> & { coverUrl: string | null };

/**
 * GET /me/likes|saves returns the photo's object prefix as coverUrl ("…/listings/<id>/<photo>"), not a
 * rendition file; the 400px WebP lives under it. Already-complete URLs are kept as they are.
 */
function cardPhoto(coverUrl: string | null): string | null {
  if (!coverUrl) return null;
  return /\.(webp|jpe?g|png)$/i.test(coverUrl) ? coverUrl : `${coverUrl.replace(/\/+$/, "")}/400.webp`;
}

/** Saved or liked listings of the signed-in user, as a card grid next to the account menu. */
export async function ReactionsPage({ kind, cursor, basePath }: { kind: "saves" | "likes"; cursor?: string; basePath: string }) {
  const [{ s, errors, lang, me, verification }, c, page] = await Promise.all([
    loadAccount(),
    t(common),
    serverApi<Page<ReactionItem>>(`/me/${kind}?limit=24${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`).catch((e: unknown) => {
      // A stale or edited ?cursor= link: start again from the first page.
      if (cursor && e instanceof ServerApiError && e.status === 400) redirect(basePath);
      return endSessionOn(e);
    }),
  ]);
  const title = kind === "saves" ? s.savedTitle : s.likedTitle;
  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[300px_minmax(0,1fr)]">
      <div className="max-lg:order-2">
        <AccountSidebar me={me} verification={verification} active={kind === "saves" ? "saved" : "liked"} s={s} errors={errors} lang={lang} />
      </div>
      <div className="flex min-w-0 flex-col gap-5">
        <h1 className="text-[28px] font-extrabold tracking-tight">{title}</h1>
        {page.items.length === 0 ? (
          <p className="rounded-[var(--radius-card)] border border-line bg-white px-5 py-12 text-center text-lg text-ink-2">
            {kind === "saves" ? s.savedEmpty : s.likedEmpty}
          </p>
        ) : (
          <ul className="grid grid-cols-1 gap-4 min-[480px]:grid-cols-2 xl:grid-cols-3">
            {page.items.map(({ coverUrl, ...item }) => (
              <li key={item.id}>
                <ListingCard item={{ ...item, photoUrl: cardPhoto(coverUrl) }} viewsLabel={c.views} negotiable={c.negotiable} lang={lang} />
              </li>
            ))}
          </ul>
        )}
        {page.nextCursor && (
          <ButtonLink href={`${basePath}?cursor=${encodeURIComponent(page.nextCursor)}`} variant="secondary" className="self-center">{s.loadMore}</ButtonLink>
        )}
      </div>
    </div>
  );
}
