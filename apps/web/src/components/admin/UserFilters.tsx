"use client";

import Form from "next/form";
import Link from "next/link";
import { useState } from "react";
import { useFormStatus } from "react-dom";
import { selectClass } from "@/components/browse/FilterForm";
import { Button, buttonClass } from "@/components/ui/Button";
import { Field, Input } from "@/components/ui/Field";
import type { AdminStrings } from "@/i18n/admin";
import { QUERY_MAX, ROLES, USERS_PATH, usersHref, type UserFilters as Filters } from "./users";

function Submit({ s }: { s: AdminStrings }) {
  const { pending } = useFormStatus();
  return <Button type="submit" size="lg" aria-busy={pending || undefined}>{pending ? s.working : s.usersSearch}</Button>;
}

/** Search and filters live in the address, so a result can be reloaded, bookmarked and reached with "back". */
export function UserFilters({ filters, s }: { filters: Filters; s: AdminStrings }) {
  const [value, setValue] = useState(filters);
  const [shown, setShown] = useState(filters);
  // The address changed (search, "clear" or "back"): the fields follow it.
  if (shown.q !== filters.q || shown.role !== filters.role || shown.status !== filters.status) {
    setShown(filters);
    setValue(filters);
  }
  const roleNames = { user: s.roleUser, moderator: s.roleModerator, admin: s.roleAdmin };

  return (
    <Form action={USERS_PATH} role="search" className="mb-6 grid gap-4 rounded-[var(--radius-card)] border border-line bg-white p-4 sm:grid-cols-2 sm:p-6 xl:grid-cols-[minmax(0,1fr)_200px_200px_auto] xl:items-start">
      <div className="sm:col-span-2 xl:col-span-1">
        <Field label={s.usersQuery} hint={s.usersQueryHint} htmlFor="users-q">
          <Input id="users-q" name="q" type="search" autoComplete="off" maxLength={QUERY_MAX} value={value.q} onChange={(e) => setValue({ ...value, q: e.target.value })} />
        </Field>
      </div>
      <Field label={s.role} htmlFor="users-role">
        <select id="users-role" name="role" value={value.role} onChange={(e) => setValue({ ...value, role: e.target.value as Filters["role"] })} className={selectClass}>
          <option value="">{s.allRoles}</option>
          {ROLES.map((r) => <option key={r} value={r}>{roleNames[r]}</option>)}
        </select>
      </Field>
      <Field label={s.status} htmlFor="users-status">
        <select id="users-status" name="status" value={value.status} onChange={(e) => setValue({ ...value, status: e.target.value as Filters["status"] })} className={selectClass}>
          <option value="">{s.allStatuses}</option>
          <option value="active">{s.statusActive}</option>
          <option value="blocked">{s.blocked}</option>
        </select>
      </Field>
      <div className="flex flex-wrap gap-2 sm:col-span-2 xl:col-span-1 xl:pt-[30px]">
        <Submit s={s} />
        {usersHref(filters) !== USERS_PATH && <Link href={USERS_PATH} className={buttonClass("ghost", "lg")}>{s.usersClear}</Link>}
      </div>
    </Form>
  );
}
