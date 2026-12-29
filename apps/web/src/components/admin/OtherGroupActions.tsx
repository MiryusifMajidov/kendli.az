"use client";

import { useId, useState, useTransition } from "react";
import { Button } from "@/components/ui/Button";
import { Segmented } from "@/components/ui/Choice";
import { createTypeAndMove, moveOtherGroup } from "@/lib/actions/admin";
import { adminErrorText, type AdminStrings } from "@/i18n/admin";
import { networkFail } from "@/lib/network-fail";
import { emptyDraft, TypeFields, validateDraft, type TypeDraft, type TypeErrors } from "./TypeFields";

type Category = "land" | "machinery" | "market" | "service";

export function OtherGroupActions({ category, normalizedText, types, canCreate, s }: {
  category: Category;
  normalizedText: string;
  types: { id: number; name: string }[];
  canCreate: boolean;
  s: AdminStrings;
}) {
  const selectId = useId();
  const [mode, setMode] = useState<"existing" | "new">("existing");
  const [typeId, setTypeId] = useState("");
  const [typeError, setTypeError] = useState<string>();
  const [draft, setDraft] = useState<TypeDraft>(emptyDraft);
  const [errors, setErrors] = useState<TypeErrors>({});
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();

  const submit = () => {
    setError(undefined);
    if (mode === "existing") {
      const idNum = Number(typeId);
      if (!idNum) return setTypeError(s.typeRequired);
      setTypeError(undefined);
      start(async () => {
        const r = await moveOtherGroup(category, normalizedText, idNum).catch(networkFail);
        if (!r.ok) setError(adminErrorText(s, r.code));
      });
      return;
    }
    const e = validateDraft(draft, s);
    setErrors(e);
    if (Object.keys(e).length) return;
    start(async () => {
      const r = await createTypeAndMove(
        { category, slug: draft.slug.trim(), nameAz: draft.nameAz.trim(), nameRu: draft.nameRu.trim() },
        normalizedText,
      ).catch(networkFail);
      if (!r.ok) {
        if (r.code === "slug_taken") setErrors({ slug: s.errSlugTaken });
        else setError(r.code === "forbidden" ? s.adminOnly : adminErrorText(s, r.code));
      }
    });
  };

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      {canCreate && (
        <div className="max-w-md">
          <Segmented
            label={s.chooseType}
            value={mode}
            onChange={setMode}
            options={[{ value: "existing", label: s.useExisting }, { value: "new", label: s.newType }]}
          />
        </div>
      )}

      {mode === "existing" ? (
        <div className="flex flex-col gap-2">
          <label htmlFor={selectId} className="text-[15px] font-semibold text-ink">{s.chooseType}</label>
          <select
            id={selectId}
            value={typeId}
            onChange={(e) => {
              setTypeId(e.target.value);
              setTypeError(undefined);
            }}
            aria-invalid={typeError ? true : undefined}
            aria-describedby={typeError ? `${selectId}-err` : undefined}
            className={`h-14 w-full max-w-md rounded-2xl border-[1.5px] bg-white px-4 text-[17px] font-medium text-ink outline-none focus:border-field focus:ring-4 focus:ring-field/15 ${typeError ? "border-danger" : "border-line-strong"}`}
          >
            <option value="">{s.choosePlaceholder}</option>
            {types.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
          {typeError && <p id={`${selectId}-err`} role="alert" className="text-sm font-semibold text-danger">{typeError}</p>}
        </div>
      ) : (
        <TypeFields value={draft} onChange={setDraft} errors={errors} s={s} />
      )}

      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={pending}>{pending ? s.working : mode === "existing" ? s.move : s.createAndMove}</Button>
        {!canCreate && <p className="text-sm text-muted">{s.adminOnly}</p>}
      </div>
      {error && <p role="alert" className="text-base font-semibold text-danger">{error}</p>}
    </form>
  );
}
