import { Badge } from "@/components/ui/Badge";

export type ListingStatus = "pending" | "active" | "rejected" | "sold" | "archived";

const TONE = { active: "active", pending: "pending", rejected: "rejected", sold: "muted", archived: "muted" } as const;

export function StatusBadge({ status, label }: { status: ListingStatus; label: string }) {
  return <Badge tone={TONE[status] ?? "muted"}>{label}</Badge>;
}
