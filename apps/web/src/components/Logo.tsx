import Link from "next/link";

const STEM = "M62 40H77.5V100H62Z";
/** The dot of the "i" is a leaf, so the letter reads as a seedling. */
const LEAF = "M84 3C84 22 76 32.5 59 33.5C59 14.5 67 4 84 3Z";

/** The "siftə" wordmark. The letters follow the text colour, `leafClass` colours the leaf. */
export function LogoMark({ className = "h-9", leafClass = "fill-current" }: { className?: string; leafClass?: string }) {
  return (
    <svg viewBox="1 3 228 98" className={`w-auto ${className}`} aria-hidden="true">
      <path d="M42.5 55.5C38.5 50.3 32.5 47.75 25.5 47.75C16 47.75 10 51.7 10 58.6C10 66.2 17.5 68 26.5 69.8C36 71.7 43.5 74 43.5 81.6C43.5 88.8 36.5 92.25 26.5 92.25C18.3 92.25 11.5 89.3 7 83.8M100.5 100V27C100.5 16 106.5 11.75 115 11.75H122M140.5 20V78C140.5 88.5 146 92.25 154 92.25H160M220.4 70H176A22.2 22.2 0 1 0 182.8 54" fill="none" stroke="currentColor" strokeWidth="15.5" />
      <path d={`${STEM}M87 40H160V54H87Z`} fill="currentColor" />
      <path d={LEAF} className={leafClass} />
    </svg>
  );
}

/** The leaf-dotted "i" on its own, for empty states. */
export function LogoSprout({ className = "h-16" }: { className?: string }) {
  return (
    <svg viewBox="59 3 25 97" className={`w-auto ${className}`} fill="currentColor" aria-hidden="true">
      <path d={STEM} />
      <path d={LEAF} />
    </svg>
  );
}

/** `compact`: smaller on phones, where the platform header also holds search, account and the post button. */
export function Logo({ href = "/", compact = false }: { href?: string; compact?: boolean }) {
  return (
    <Link href={href} className="inline-flex min-h-11 shrink-0 items-center text-field" aria-label="siftə.az ana səhifə">
      <LogoMark leafClass="fill-leaf" className={compact ? "h-[28px] sm:h-10" : "h-[36px] sm:h-10"} />
    </Link>
  );
}
