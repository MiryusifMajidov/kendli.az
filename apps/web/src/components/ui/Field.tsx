"use client";

import { createContext, useContext, useId, type ComponentProps, type ReactNode } from "react";

/** Id of the hint/error text of the enclosing Field, so the control inside announces it. */
const DescribedBy = createContext<string | undefined>(undefined);

/** Label above, optional hint and error below; 16px+ text and 52px+ targets for older users. */
export function Field({ label, hint, error, htmlFor, children }: { label: string; hint?: ReactNode; error?: string; htmlFor?: string; children: ReactNode }) {
  const autoId = useId();
  const descId = `${htmlFor ?? autoId}-desc`;
  const hasDesc = !!error || (hint != null && hint !== false && hint !== "");
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={htmlFor} className="text-[15px] font-semibold text-ink">{label}</label>
      <DescribedBy.Provider value={hasDesc ? descId : undefined}>{children}</DescribedBy.Provider>
      {error ? (
        <p id={descId} role="alert" className="text-sm font-semibold text-danger">{error}</p>
      ) : hasDesc ? (
        <p id={descId} className="text-sm text-muted">{hint}</p>
      ) : null}
    </div>
  );
}

function useDescribedBy(own: string | undefined) {
  const fromField = useContext(DescribedBy);
  if (!fromField) return own;
  return own ? `${own} ${fromField}` : fromField;
}

export function Input({ className = "", invalid, "aria-describedby": describedBy, ...props }: ComponentProps<"input"> & { invalid?: boolean }) {
  const described = useDescribedBy(describedBy);
  return (
    <input
      aria-invalid={invalid || undefined}
      aria-describedby={described}
      className={`h-14 w-full min-w-0 rounded-2xl border-[1.5px] bg-white px-4 text-[17px] font-medium text-ink outline-none transition placeholder:text-muted focus:border-field focus:ring-4 focus:ring-field/15 ${invalid ? "border-danger" : "border-line-strong"} ${className}`}
      {...props}
    />
  );
}

export function Textarea({ className = "", "aria-describedby": describedBy, ...props }: ComponentProps<"textarea">) {
  const described = useDescribedBy(describedBy);
  return (
    <textarea
      aria-describedby={described}
      className={`w-full rounded-2xl border-[1.5px] border-line-strong bg-white p-4 text-base leading-relaxed text-ink outline-none focus:border-field focus:ring-4 focus:ring-field/15 ${className}`}
      {...props}
    />
  );
}
