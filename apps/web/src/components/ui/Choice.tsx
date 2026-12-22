"use client";

/** Pill chips (multi or single) and a segmented control — the selection patterns used across all forms. */
export function Chip({ selected, onClick, children }: { selected: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={`h-11 rounded-full border-[1.5px] px-4 text-[15px] font-semibold transition ${selected ? "border-field bg-field-soft text-field-dark" : "border-line-strong bg-white text-ink hover:bg-ground"}`}
    >
      {children}
    </button>
  );
}

/**
 * Single choice as a radio group. Keyboard: Tab enters on the checked option (roving tabindex),
 * arrow keys / Home / End move and select, as in a native radio group.
 */
export function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
  "aria-labelledby": labelledBy,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
  label?: string;
  "aria-labelledby"?: string;
}) {
  const current = options.findIndex((o) => o.value === value);
  const focusIndex = current >= 0 ? current : 0;

  function onKeyDown(e: React.KeyboardEvent<HTMLDivElement>) {
    const n = options.length;
    if (!n) return;
    let next: number;
    switch (e.key) {
      case "ArrowRight":
      case "ArrowDown":
        next = (focusIndex + 1) % n;
        break;
      case "ArrowLeft":
      case "ArrowUp":
        next = (focusIndex - 1 + n) % n;
        break;
      case "Home":
        next = 0;
        break;
      case "End":
        next = n - 1;
        break;
      default:
        return;
    }
    e.preventDefault();
    onChange(options[next].value);
    e.currentTarget.querySelectorAll<HTMLButtonElement>("[role=radio]")[next]?.focus();
  }

  return (
    <div
      role="radiogroup"
      aria-label={labelledBy ? undefined : label}
      aria-labelledby={labelledBy}
      onKeyDown={onKeyDown}
      className="grid gap-1 rounded-2xl bg-[#e3e9df] p-1"
      style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
    >
      {options.map((o, i) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          tabIndex={i === focusIndex ? 0 : -1}
          onClick={() => onChange(o.value)}
          className={`h-11 rounded-xl text-[15px] font-bold transition ${value === o.value ? "bg-white text-ink shadow-sm" : "text-ink-2"}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
