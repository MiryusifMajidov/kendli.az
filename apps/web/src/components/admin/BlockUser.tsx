"use client";

import { useState, useTransition } from "react";
import { ConfirmDialog } from "@/components/account/ConfirmDialog";
import { Button } from "@/components/ui/Button";
import { blockAccount } from "@/lib/actions/admin";
import { networkFail } from "@/lib/network-fail";
import { adminErrorText, type AdminStrings } from "@/i18n/admin";

/** Blocks the reported person's account after a confirmation. The report itself stays open. */
export function BlockUser({ userId, name, s }: { userId: string; name: string; s: AdminStrings }) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  return (
    <div>
      <Button type="button" variant="ghost" className="text-danger hover:bg-[#fde7e4]" onClick={() => setOpen(true)}>{s.blockUser}</Button>
      <ConfirmDialog
        open={open}
        title={s.blockUserTitle.replace("{name}", () => name)}
        text={s.blockUserText}
        confirmLabel={s.blockUser}
        cancelLabel={s.cancelAction}
        danger
        pending={pending}
        error={error}
        onClose={() => {
          setOpen(false);
          setError(null);
        }}
        onConfirm={() =>
          start(async () => {
            setError(null);
            const r = await blockAccount(userId).catch(networkFail);
            if (r.ok) setOpen(false);
            else setError(adminErrorText(s, r.code));
          })
        }
      />
    </div>
  );
}
