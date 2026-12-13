"use client";

import type { ComponentProps, ReactNode } from "react";
import { Chip } from "@/components/ui/Choice";
import { Input } from "@/components/ui/Field";

/** A labelled group of chips or toggles; the error sits right under the choices. */
export function Group({ id, legend, error, hint, children }: { id: string; legend: string; error?: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <fieldset id={id} tabIndex={-1} className="flex min-w-0 flex-col gap-2 outline-none" aria-describedby={error ? `${id}-err` : undefined}>
      <legend className="mb-2 text-[15px] font-semibold text-ink">{legend}</legend>
      {children}
      {error ? (
        <p id={`${id}-err`} role="alert" className="text-sm font-semibold text-danger">{error}</p>
      ) : hint ? (
        <p className="text-[13px] text-muted">{hint}</p>
      ) : null}
    </fieldset>
  );
}

/** On/off option shown as a chip with a check mark, e.g. "Su var". */
export function Toggle({ on, onChange, children }: { on: boolean; onChange: (v: boolean) => void; children: ReactNode }) {
  return (
    <Chip selected={on} onClick={() => onChange(!on)}>
      <span className="inline-flex items-center gap-1.5">
        {on && (
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M20 6 9 17l-5-5" />
          </svg>
        )}
        {children}
      </span>
    </Chip>
  );
}

/** Text input for numbers: a numeric keyboard on phones, while still accepting "1 250,5". */
export function NumberInput({ decimal = true, suffix, className = "", ...props }: ComponentProps<typeof Input> & { decimal?: boolean; suffix?: string }) {
  const input = <Input type="text" inputMode={decimal ? "decimal" : "numeric"} autoComplete="off" {...props} className={`${suffix ? "pr-12" : ""} ${className}`} />;
  if (!suffix) return input;
  return (
    <div className="relative">
      {input}
      <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-4 flex items-center text-[17px] font-bold text-muted">{suffix}</span>
    </div>
  );
}

export function Counter({ value, max, template }: { value: number; max: number; template: string }) {
  return <span className={`text-[13px] tabular-nums ${value > max ? "font-bold text-danger" : "text-muted"}`}>{template.replace("{n}", String(value))}</span>;
}
