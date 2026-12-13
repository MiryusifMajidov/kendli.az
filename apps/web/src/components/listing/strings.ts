import "server-only";
import { getLang, type Lang } from "@/i18n";
import { listingDicts, type ListingStrings } from "@/i18n/listing";

/** The listing dictionary in the visitor's language, plus the language itself for number/date formatting. */
export async function listingStrings(): Promise<{ s: ListingStrings; lang: Lang }> {
  const lang = await getLang();
  return { s: listingDicts[lang], lang };
}
