/**
 * Hand-built bar chart (no chart library). The SVG carries a text summary for screen readers and a
 * visually hidden table gives the exact per-day numbers.
 */
export function StatsChart({
  data,
  title,
  summary,
  dayLabel,
  valueLabel,
}: {
  data: { label: string; value: number }[];
  title: string;
  summary: string;
  dayLabel: string;
  valueLabel: string;
}) {
  // A narrow viewBox keeps the labels readable on a 360px phone (the SVG scales down to ~0.75×).
  const W = 420;
  const H = 220;
  const top = 28;
  const bottom = 36;
  const max = Math.max(1, ...data.map((d) => d.value));
  const slot = W / Math.max(1, data.length);
  const barW = Math.min(40, slot * 0.62);
  const plotH = H - top - bottom;

  return (
    <figure className="flex flex-col gap-3">
      <figcaption className="text-lg font-extrabold">{title}</figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={summary} className="mx-auto h-auto w-full max-w-[620px]">
        <line x1="0" x2={W} y1={H - bottom} y2={H - bottom} stroke="var(--color-line-strong)" strokeWidth="1.5" />
        {data.map((d, i) => {
          const h = d.value === 0 ? 2 : Math.max(4, (d.value / max) * plotH);
          const x = i * slot + (slot - barW) / 2;
          const y = H - bottom - h;
          const last = i === data.length - 1;
          return (
            <g key={i}>
              <rect x={x} y={y} width={barW} height={h} rx="6" fill={last ? "var(--color-field)" : "var(--color-field-soft)"} stroke="var(--color-field)" strokeWidth={last ? 0 : 1.5} />
              <text x={x + barW / 2} y={y - 8} textAnchor="middle" fontSize="17" fontWeight="800" fill="var(--color-ink)">{d.value}</text>
              <text x={x + barW / 2} y={H - 10} textAnchor="middle" fontSize="16" fill="var(--color-muted)">{d.label}</text>
            </g>
          );
        })}
      </svg>
      <table className="sr-only">
        <caption>{title}</caption>
        <thead>
          <tr><th scope="col">{dayLabel}</th><th scope="col">{valueLabel}</th></tr>
        </thead>
        <tbody>
          {data.map((d, i) => (
            <tr key={i}><td>{d.label}</td><td>{d.value}</td></tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
