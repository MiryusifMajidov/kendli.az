"use client";

import { useId } from "react";
import { Chip } from "@/components/ui/Choice";
import { Textarea } from "@/components/ui/Field";

/** Preset chips fill the text box; the moderator can still edit or write their own reason. */
export function ReasonPicker({ value, onChange, presets, label, presetsLabel, hint, error }: {
  value: string;
  onChange: (v: string) => void;
  presets: string[];
  label: string;
  presetsLabel: string;
  hint?: string;
  error?: string;
}) {
  const id = useId();
  return (
    <div className="flex flex-col gap-3">
      <div role="group" aria-label={presetsLabel} className="flex flex-wrap gap-2">
        {presets.map((p) => (
          <Chip key={p} selected={value.trim() === p} onClick={() => onChange(p)}>
            {p}
          </Chip>
        ))}
      </div>
      <div className="flex flex-col gap-2">
        <label htmlFor={id} className="text-[15px] font-semibold text-ink">{label}</label>
        <Textarea
          id={id}
          rows={3}
          maxLength={300}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          aria-invalid={error ? true : undefined}
          aria-describedby={`${id}-msg`}
          className={error ? "border-danger" : ""}
        />
        <p id={`${id}-msg`} role={error ? "alert" : undefined} className={error ? "text-sm font-semibold text-danger" : "text-[13px] text-muted"}>
          {error ?? hint}
        </p>
      </div>
    </div>
  );
}
