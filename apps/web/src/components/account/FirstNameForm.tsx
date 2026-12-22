"use client";

import { unstable_rethrow } from "next/navigation";
import { useId, useState, useTransition } from "react";
import { saveFirstName } from "@/lib/actions/auth";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Field, Input } from "@/components/ui/Field";
import { errorText, type AccountErrorStrings, type AccountStrings } from "@/i18n/account";

/** Name step of a new account, prefilled with the Google name. The name is public, so the user decides on it. */
export function FirstNameForm({ suggested, next, s, errors }: { suggested: string; next: string; s: AccountStrings; errors: AccountErrorStrings }) {
  const id = useId();
  const [value, setValue] = useState(suggested);
  const [error, setError] = useState<string | undefined>();
  const [pending, start] = useTransition();
  return (
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        const name = value.trim();
        if (name.length < 1 || name.length > 80) {
          setError(s.nameInvalid);
          return;
        }
        setError(undefined);
        start(async () => {
          try {
            const r = await saveFirstName(name, next);
            if (r && !r.ok) setError(errorText(errors, r.code));
          } catch (err) {
            unstable_rethrow(err);
            setError(errors.network);
          }
        });
      }}
    >
      <Field label={s.nameLabel} htmlFor={id} hint={s.nameHint} error={error}>
        <Input id={id} value={value} maxLength={80} autoComplete="name" invalid={!!error} onChange={(e) => setValue(e.target.value)} />
      </Field>
      <Button type="submit" size="lg" disabled={pending} aria-busy={pending || undefined}>{pending ? s.saving : s.nameStepSave}</Button>
      <ButtonLink href={next} variant="ghost">{s.nameStepSkip}</ButtonLink>
    </form>
  );
}
