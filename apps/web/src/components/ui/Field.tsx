import type { ComponentProps, ReactNode } from "react";

/** Label above, optional hint and error below; 16px+ text and 52px+ targets for older users. */
export function Field({ label, hint, error, htmlFor, children }: { label: string; hint?: ReactNode; error?: string; htmlFor?: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={htmlFor} className="text-[15px] font-semibold text-ink">{label}</label>
      {children}
      {error ? <p role="alert" className="text-sm font-semibold text-danger">{error}</p> : hint ? <p className="text-[13px] text-muted">{hint}</p> : null}
    </div>
  );
}

export function Input({ className = "", invalid, ...props }: ComponentProps<"input"> & { invalid?: boolean }) {
  return (
    <input
      aria-invalid={invalid || undefined}
      className={`h-14 w-full min-w-0 rounded-2xl border-[1.5px] bg-white px-4 text-[17px] font-medium text-ink outline-none transition placeholder:text-muted focus:border-field focus:ring-4 focus:ring-field/15 ${invalid ? "border-danger" : "border-line-strong"} ${className}`}
      {...props}
    />
  );
}

export function Textarea({ className = "", ...props }: ComponentProps<"textarea">) {
  return <textarea className={`w-full rounded-2xl border-[1.5px] border-line-strong bg-white p-4 text-base leading-relaxed text-ink outline-none focus:border-field focus:ring-4 focus:ring-field/15 ${className}`} {...props} />;
}
