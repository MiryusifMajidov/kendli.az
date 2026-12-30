"use client";

import { useState, useTransition } from "react";
import { ConfirmDialog } from "@/components/account/ConfirmDialog";
import { Button } from "@/components/ui/Button";
import { blockAccount, unblockAccount } from "@/lib/actions/admin";
import { networkFail } from "@/lib/network-fail";
import { adminErrorText, type AdminStrings } from "@/i18n/admin";

/** Blocks an account, or unblocks a blocked one, after a confirmation. Reports about the person stay as they are. */
export function BlockUser({ userId, name, blocked = false, text = "", onResult, s }: {
  userId: string;
  name: string;
  blocked?: boolean;
  /** What blocking means on this page; the reports page has its own default. */
  text?: string;
  /** Called with the error code, or with null when it worked. */
  onResult?: (code: string | null) => void;
  s: AdminStrings;
}) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const label = blocked ? s.unblockUser : s.blockUser;

  return (
    <div>
      <Button type="button" variant={blocked ? "secondary" : "ghost"} className={blocked ? "" : "text-danger hover:bg-[#fde7e4]"} onClick={() => { setError(null); setOpen(true); }}>{label}</Button>
      <ConfirmDialog
        open={open}
        title={(blocked ? s.unblockUserTitle : s.blockUserTitle).replace("{name}", () => name)}
        text={blocked ? s.unblockUserText : text || s.blockUserText}
        confirmLabel={label}
        cancelLabel={s.cancelAction}
        danger={!blocked}
        pending={pending}
        error={error}
        onClose={() => {
          setOpen(false);
          setError(null);
        }}
        onConfirm={() =>
          start(async () => {
            setError(null);
            const r = await (blocked ? unblockAccount : blockAccount)(userId).catch(networkFail);
            if (r.ok) setOpen(false);
            else setError(adminErrorText(s, r.code));
            onResult?.(r.ok ? null : r.code);
          })
        }
      />
    </div>
  );
}
