const MAP: Record<string, string> = {
  ə: "e", ı: "i", ö: "o", ü: "u", ğ: "g", ş: "sh", ç: "ch",
  а: "a", б: "b", в: "v", г: "g", д: "d", е: "e", ё: "e", ж: "zh", з: "z", и: "i", й: "y", к: "k", л: "l", м: "m",
  н: "n", о: "o", п: "p", р: "r", с: "s", т: "t", у: "u", ф: "f", х: "kh", ц: "ts", ч: "ch", ш: "sh", щ: "sch",
  ъ: "", ы: "y", ь: "", э: "e", ю: "yu", я: "ya",
};

/** Type slug from the Azerbaijani name: "Qoz ağacı" → "qoz-agaci". Matches the API's /^[a-z0-9][a-z0-9_-]{1,47}$/. */
export function slugify(name: string): string {
  return name
    .replace(/[İI]/g, "i")
    .toLowerCase()
    .split("")
    .map((ch) => MAP[ch] ?? ch)
    .join("")
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48)
    .replace(/-+$/g, "");
}

export const SLUG_RE = /^[a-z0-9][a-z0-9_-]{1,47}$/;
