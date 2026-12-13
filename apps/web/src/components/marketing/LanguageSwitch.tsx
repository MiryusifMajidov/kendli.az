import { switchLanguage } from "./actions";
import type { Lang } from "@/i18n";

/** Plain form + server action: works without JavaScript and keeps the URL clean. */
export function LanguageSwitch({ current, label, hint, groupLabel }: { current: Lang; label: string; hint: string; groupLabel: string }) {
  const next: Lang = current === "ru" ? "az" : "ru";
  return (
    <form action={switchLanguage} className="flex items-center gap-3">
      <span className="text-[15px] text-muted">{groupLabel}:</span>
      <input type="hidden" name="lang" value={next} />
      <button
        type="submit"
        lang={next}
        title={hint}
        className="inline-flex h-11 items-center gap-2 rounded-full border-[1.5px] border-line-strong bg-white px-4 text-[15px] font-bold text-ink hover:bg-ground"
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="12" cy="12" r="10" />
          <path d="M2 12h20M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
        </svg>
        {label}
      </button>
    </form>
  );
}
