import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

/** The review statuses of the data dictionary app, in workflow order. */
export const REVIEW_STATUSES = ["draft", "pending_review", "needs_revision", "approved", "expert_approved", "deprecated"];

// As Linkr shows them; `expert_approved` (INDICATE) reads as approved.
const STATUS_CLASS: Record<string, string> = {
  draft: "bg-muted text-muted-foreground",
  pending_review: "bg-amber-500/15 text-amber-700 dark:text-amber-400",
  approved: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400",
  expert_approved: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400",
  needs_revision: "bg-warning/15 text-warning",
  deprecated: "bg-destructive/10 text-destructive",
};

/** A status's label; one this app does not know reads as written (`in_review` → `in review`). */
export function reviewStatusLabel(status: string, t: (key: string) => string): string {
  const key = `sd.conceptSets.reviewStatus.${status}`;
  const label = t(key);
  return label === key ? status.replace(/_/g, " ") : label;
}

export default function ReviewStatusBadge({ status, label }: { status: string; label: string }) {
  return (
    <Badge variant="secondary" className={cn("max-w-full truncate px-2.5 py-1 leading-none", STATUS_CLASS[status])}>
      {label}
    </Badge>
  );
}
