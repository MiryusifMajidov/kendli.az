"use client";

import Link, { useLinkStatus } from "next/link";
import { buttonClass } from "@/components/ui/Button";

function Label({ idle, pending }: { idle: string; pending: string }) {
  const status = useLinkStatus();
  return <span aria-live="polite">{status.pending ? pending : idle}</span>;
}

/** "Daha çox göstər": keeps the scroll position and shows that the next results are on their way. */
export function LoadMoreLink({ href, label, pendingLabel }: { href: string; label: string; pendingLabel: string }) {
  return (
    <Link href={href} scroll={false} className={buttonClass("secondary", "lg", "w-full max-w-sm")}>
      <Label idle={label} pending={pendingLabel} />
    </Link>
  );
}
