"use client";

import { createContext, useContext, useEffect, useId, useRef, useState, useTransition, type ReactNode } from "react";
import { ConfirmDialog } from "@/components/account/ConfirmDialog";
import { Button } from "@/components/ui/Button";
import { adminErrorText, type AdminStrings } from "@/i18n/admin";
import { setUserRole } from "@/lib/actions/admin";
import { networkFail } from "@/lib/network-fail";
import { BlockUser } from "./BlockUser";
import type { Role } from "./users";

type Notify = (text: string, isError?: boolean) => void;
const NotifyContext = createContext<Notify>(() => {});

/**
 * Says above the list what the last action did. After an action the row can leave the filtered list together with the
 * focused button; the message then takes the focus, so keyboard users are not sent to the top of the page.
 */
export function UserNotices({ view, children }: { view: string; children: ReactNode }) {
  const [notice, setNotice] = useState<{ text: string; isError: boolean; view: string } | null>(null);
  const ref = useRef<HTMLParagraphElement>(null);
  const focused = useRef<unknown>(null);
  // A message belongs to the search it was shown in.
  const current = notice?.view === view ? notice : null;

  useEffect(() => {
    if (!current || focused.current === current || document.activeElement !== document.body) return;
    ref.current?.focus();
    if (document.activeElement === ref.current) focused.current = current;
  });

  return (
    <NotifyContext value={(text, isError = false) => setNotice({ text, isError, view })}>
      <p
        ref={ref}
        role="status"
        tabIndex={-1}
        className={current ? `mb-4 rounded-xl px-4 py-3 text-base font-semibold ${current.isError ? "bg-[#fde7e4] text-[#9a1c12]" : "bg-field-soft text-field-dark"}` : ""}
      >
        {current?.text}
      </p>
      {children}
    </NotifyContext>
  );
}

/** Role change and block / unblock of one account. Not rendered on the administrator's own row. */
export function UserActions({ userId, name, role, blocked, choices, s }: {
  userId: string;
  name: string;
  role: Role;
  blocked: boolean;
  choices: Role[];
  s: AdminStrings;
}) {
  const notify = useContext(NotifyContext);
  return (
    <div role="group" aria-label={s.userActions.replace("{name}", () => name)} className="flex flex-wrap gap-2">
      {choices.length > 0 && <ChangeRole userId={userId} name={name} role={role} choices={choices} notify={notify} s={s} />}
      {/* An administrator is demoted first. */}
      {(role !== "admin" || blocked) && (
        <BlockUser
          userId={userId}
          name={name}
          blocked={blocked}
          text={s.blockAccountText}
          onResult={(code) =>
            notify(code ? adminErrorText(s, code) : (blocked ? s.userUnblocked : s.userBlocked).replace("{name}", () => name), !!code)
          }
          s={s}
        />
      )}
    </div>
  );
}

function ChangeRole({ userId, name, role, choices, notify, s }: {
  userId: string;
  name: string;
  role: Role;
  choices: Role[];
  notify: Notify;
  s: AdminStrings;
}) {
  const [open, setOpen] = useState(false);
  const [choice, setChoice] = useState<Role | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const id = useId();
  const names: Record<Role, string> = { user: s.roleUser, moderator: s.roleModerator, admin: s.roleAdmin };
  const allows: Record<Role, string> = { user: s.roleUserText, moderator: s.roleModeratorText, admin: s.roleAdminText };

  function close() {
    setOpen(false);
    setChoice(null);
    setError(null);
  }

  function confirm() {
    if (!choice || !choices.includes(choice)) return setError(s.roleRequired);
    setError(null);
    start(async () => {
      const r = await setUserRole(userId, choice).catch(networkFail);
      if (r.ok) {
        close();
        notify(s.roleChanged.replace("{name}", () => name).replace("{role}", () => names[choice]));
      } else {
        setError(adminErrorText(s, r.code));
        notify(adminErrorText(s, r.code), true);
      }
    });
  }

  return (
    <>
      <Button type="button" variant="secondary" onClick={() => { setError(null); setOpen(true); }}>{s.changeRole}</Button>
      <ConfirmDialog
        open={open}
        title={s.changeRoleTitle.replace("{name}", () => name)}
        text={`${s.currentRole}: ${names[role]}`}
        confirmLabel={pending ? s.working : s.changeRole}
        cancelLabel={s.cancelAction}
        pending={pending}
        error={error}
        onClose={close}
        onConfirm={confirm}
      >
        <fieldset disabled={pending} className="flex flex-col gap-2">
          <legend className="mb-2 text-[15px] font-semibold text-ink">{s.newRole}</legend>
          {choices.map((r) => (
            <label key={r} className="flex cursor-pointer items-start gap-3 rounded-2xl border-[1.5px] border-line-strong p-3 has-checked:border-field has-checked:bg-field-soft">
              <input
                type="radio"
                name={`${id}-role`}
                value={r}
                checked={choice === r}
                onChange={() => {
                  setChoice(r);
                  setError(null);
                }}
                aria-labelledby={`${id}-${r}`}
                aria-describedby={`${id}-${r}-text`}
                className="mt-0.5 size-5 shrink-0 accent-field"
              />
              <span className="flex flex-col gap-0.5">
                <span id={`${id}-${r}`} className="text-base font-bold text-ink">{names[r]}</span>
                <span id={`${id}-${r}-text`} className="text-[15px] text-ink-2">{allows[r]}</span>
              </span>
            </label>
          ))}
        </fieldset>
      </ConfirmDialog>
    </>
  );
}
