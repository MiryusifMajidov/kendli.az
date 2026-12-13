const TONES = {
  vip: "bg-wheat text-ink",
  sale: "bg-ink text-white",
  rent: "bg-field text-white",
  active: "bg-field-soft text-field-dark",
  pending: "bg-[#fff1d6] text-[#7a4e00]",
  rejected: "bg-[#fde7e4] text-[#9a1c12]",
  muted: "bg-[#ece9e1] text-ink-2",
} as const;

export function Badge({ tone, children }: { tone: keyof typeof TONES; children: React.ReactNode }) {
  return <span className={`inline-flex h-6 items-center rounded-md px-2 text-[11px] font-extrabold uppercase tracking-wide ${TONES[tone]}`}>{children}</span>;
}

export function VerifiedMark({ label = "Təsdiqlənmiş satıcı" }: { label?: string }) {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" role="img" aria-label={label}>
      <path fill="#2E7CF6" d="M3.85 8.62a4 4 0 0 1 4.78-4.77 4 4 0 0 1 6.74 0 4 4 0 0 1 4.78 4.78 4 4 0 0 1 0 6.74 4 4 0 0 1-4.77 4.78 4 4 0 0 1-6.75 0 4 4 0 0 1-4.78-4.77 4 4 0 0 1 0-6.76" />
      <path d="m16 9-5.5 5.5L8 12" stroke="#fff" strokeWidth="2.4" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
