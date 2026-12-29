"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { deleteListing, markListingSold } from "@/lib/actions/account";
import { buttonClass } from "@/components/ui/Button";
import { errorText, type AccountErrorStrings } from "@/i18n/account";
import { networkFail } from "@/lib/network-fail";
import { ConfirmDialog } from "./ConfirmDialog";
import type { ListingStatus } from "./StatusBadge";

export interface RowActionLabels {
  stats: string;
  edit: string;
  promote: string;
  sold: string;
  del: string;
  actionsFor: string;
  soldTitle: string;
  soldText: string;
  soldYes: string;
  deleteTitle: string;
  deleteText: string;
  deleteYes: string;
  cancel: string;
}

export function ListingRowActions({
  id,
  title,
  status,
  canPromote,
  labels,
  errors,
}: {
  id: string;
  title: string;
  status: ListingStatus;
  /** False while the server sells no promotions. */
  canPromote: boolean;
  labels: RowActionLabels;
  errors: AccountErrorStrings;
}) {
  const [dialog, setDialog] = useState<"sold" | "delete" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function run() {
    const action = dialog === "sold" ? markListingSold : deleteListing;
    setError(null);
    start(async () => {
      const r = await action(id).catch(networkFail);
      if (r.ok) setDialog(null);
      else setError(errorText(errors, r.code));
    });
  }

  // md (48px) keeps every action at least 44px tall ("sm" is only 40px).
  return (
    <div role="group" aria-label={`${labels.actionsFor} ${title}`} className="flex flex-wrap gap-2">
      <Link href={`/kabinet/elan/${id}`} className={buttonClass("secondary", "md")}>{labels.stats}</Link>
      {status !== "archived" && (
        <Link href={`/kabinet/elan/${id}/redakte`} className={buttonClass("secondary", "md")}>{labels.edit}</Link>
      )}
      {canPromote && status === "active" && (
        <Link href={`/kabinet/elan/${id}/one-cixar`} className={buttonClass("wheat", "md")}>{labels.promote}</Link>
      )}
      {status === "active" && (
        <button type="button" className={buttonClass("secondary", "md")} onClick={() => setDialog("sold")}>{labels.sold}</button>
      )}
      {status !== "archived" && (
        <button type="button" className={buttonClass("ghost", "md", "text-danger hover:bg-[#fde7e4]")} onClick={() => setDialog("delete")}>
          {labels.del}
        </button>
      )}
      <ConfirmDialog
        open={dialog !== null}
        title={dialog === "sold" ? labels.soldTitle : labels.deleteTitle}
        text={dialog === "sold" ? labels.soldText : labels.deleteText}
        confirmLabel={dialog === "sold" ? labels.soldYes : labels.deleteYes}
        cancelLabel={labels.cancel}
        danger={dialog === "delete"}
        pending={pending}
        error={error}
        onConfirm={run}
        onClose={() => {
          setDialog(null);
          setError(null);
        }}
      />
    </div>
  );
}
