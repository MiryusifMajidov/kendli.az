import { Suspense } from "react";
import { PostWizard } from "@/components/post/PostWizard";
import type { District, ListingType } from "@/components/post/model";
import { ButtonLink } from "@/components/ui/Button";
import { getLang } from "@/i18n";
import { post, type PostStrings } from "@/i18n/post";
import { serverApi } from "@/lib/server/api";
import { requireSession } from "@/lib/server/session";

async function Wizard() {
  const { userId } = await requireSession("/elan-yerlesdir");
  const lang = await getLang();
  const s: PostStrings = post[lang];
  const data = await Promise.all([
    serverApi<ListingType[]>("/listing-types", { auth: false }),
    serverApi<District[]>(`/geo/districts?lang=${lang}`, { auth: false }),
  ]).catch(() => null);

  if (!data) {
    return (
      <div role="alert" className="mx-auto flex max-w-lg flex-col items-start gap-4 rounded-[var(--radius-card)] border border-line bg-white p-6">
        <h1 className="text-2xl font-extrabold">{s.pageTitle}</h1>
        <p className="text-[17px] text-ink-2">{s.loadError}</p>
        <ButtonLink href="/elan-yerlesdir">{s.reload}</ButtonLink>
      </div>
    );
  }
  const [types, districts] = data;
  return <PostWizard key={userId} userId={userId} s={s} lang={lang} types={types} districts={districts} />;
}

function WizardSkeleton() {
  return (
    <div className="mx-auto flex max-w-[1120px] flex-col gap-6" aria-hidden="true">
      <div className="h-10 w-64 animate-pulse rounded-xl bg-line" />
      <div className="h-2 w-full animate-pulse rounded-full bg-line" />
      <div className="grid grid-cols-2 gap-4 lg:max-w-[760px]">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="aspect-[4/3] animate-pulse rounded-[var(--radius-card)] bg-line" />
        ))}
      </div>
    </div>
  );
}

export default function PostListingPage() {
  return (
    <Suspense fallback={<WizardSkeleton />}>
      <Wizard />
    </Suspense>
  );
}
