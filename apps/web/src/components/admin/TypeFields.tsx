"use client";

import { useId } from "react";
import { Field, Input } from "@/components/ui/Field";
import type { AdminStrings } from "@/i18n/admin";
import { SLUG_RE, slugify } from "./slug";

export interface TypeDraft {
  nameAz: string;
  nameRu: string;
  slug: string;
  /** Once the moderator edits the slug by hand, the name stops overwriting it. */
  slugTouched: boolean;
}

export const emptyDraft: TypeDraft = { nameAz: "", nameRu: "", slug: "", slugTouched: false };

export type TypeErrors = Partial<Record<"nameAz" | "nameRu" | "slug", string>>;

export function validateDraft(d: TypeDraft, s: AdminStrings): TypeErrors {
  const e: TypeErrors = {};
  if (!d.nameAz.trim()) e.nameAz = s.nameRequired;
  if (!d.nameRu.trim()) e.nameRu = s.nameRequired;
  if (!SLUG_RE.test(d.slug.trim())) e.slug = s.slugInvalid;
  return e;
}

export function TypeFields({ value, onChange, errors, s }: {
  value: TypeDraft;
  onChange: (d: TypeDraft) => void;
  errors: TypeErrors;
  s: AdminStrings;
}) {
  const id = useId();
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label={s.nameAz} htmlFor={`${id}-az`} error={errors.nameAz}>
        <Input
          id={`${id}-az`}
          maxLength={60}
          value={value.nameAz}
          invalid={!!errors.nameAz}
          onChange={(e) => {
            const nameAz = e.target.value;
            onChange({ ...value, nameAz, slug: value.slugTouched ? value.slug : slugify(nameAz) });
          }}
        />
      </Field>
      <Field label={s.nameRu} htmlFor={`${id}-ru`} error={errors.nameRu}>
        <Input
          id={`${id}-ru`}
          maxLength={60}
          lang="ru"
          value={value.nameRu}
          invalid={!!errors.nameRu}
          onChange={(e) => onChange({ ...value, nameRu: e.target.value })}
        />
      </Field>
      <div className="sm:col-span-2">
        <Field label={s.slug} htmlFor={`${id}-slug`} error={errors.slug} hint={s.slugHint}>
          <Input
            id={`${id}-slug`}
            maxLength={48}
            value={value.slug}
            invalid={!!errors.slug}
            autoCapitalize="none"
            spellCheck={false}
            className="font-mono"
            onChange={(e) => onChange({ ...value, slug: e.target.value.toLowerCase(), slugTouched: true })}
          />
        </Field>
      </div>
    </div>
  );
}
