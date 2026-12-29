"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/Button";
import { createListingType } from "@/lib/actions/admin";
import { adminErrorText, type AdminStrings } from "@/i18n/admin";
import { networkFail } from "@/lib/network-fail";
import { emptyDraft, TypeFields, validateDraft, type TypeDraft, type TypeErrors } from "./TypeFields";

type Category = "land" | "machinery" | "market" | "service";

export function CreateTypeForm({ category, s }: { category: Category; s: AdminStrings }) {
  const [draft, setDraft] = useState<TypeDraft>(emptyDraft);
  const [errors, setErrors] = useState<TypeErrors>({});
  const [error, setError] = useState<string>();
  const [success, setSuccess] = useState(false);
  const [pending, start] = useTransition();

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        setError(undefined);
        setSuccess(false);
        const v = validateDraft(draft, s);
        setErrors(v);
        if (Object.keys(v).length) return;
        start(async () => {
          const r = await createListingType({ category, slug: draft.slug.trim(), nameAz: draft.nameAz.trim(), nameRu: draft.nameRu.trim() }).catch(networkFail);
          if (r.ok) {
            setDraft(emptyDraft);
            setSuccess(true);
          } else if (r.code === "slug_taken") setErrors({ slug: s.errSlugTaken });
          else setError(r.code === "forbidden" ? s.adminOnly : adminErrorText(s, r.code));
        });
      }}
    >
      <TypeFields value={draft} onChange={(d) => { setDraft(d); setSuccess(false); }} errors={errors} s={s} />
      <div>
        <Button type="submit" disabled={pending}>{pending ? s.working : s.createType}</Button>
      </div>
      <p aria-live="polite" className="text-base font-semibold text-field-dark">{success ? s.typeCreated : ""}</p>
      {error && <p role="alert" className="text-base font-semibold text-danger">{error}</p>}
    </form>
  );
}
