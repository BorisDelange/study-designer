import { useProtocolStatuses } from "@/hooks/use-protocol-statuses";
import { pageLanguage } from "@/hooks/use-badge-categories";
import { isUnknownStatus, statusName, statusStyle } from "@/lib/study-designer/protocol-statuses";
import { uiLabel } from "@/lib/ui-labels";
import { cn } from "@/lib/utils";

/**
 * A protocol's status as a chip in its colour (dashboard cards, General information, Summary), after
 * Linkr's project-status pill. The label is the instance's (`protocol-statuses.ts`); a status the
 * instance no longer has shows its id, in grey, marked unknown.
 */
export function StatusPill({ status, label }: { status: string; label?: string }) {
  const { statuses } = useProtocolStatuses();
  const s = statusStyle(status, statuses);
  const unknown = isUnknownStatus(status, statuses);
  return (
    <span title={unknown ? uiLabel("sd.status.unknown") : undefined} className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium", s.pill, unknown && "italic")}>
      <span className={cn("h-1.5 w-1.5 rounded-full", s.dot)} />
      {label ?? statusName(status, pageLanguage(), statuses)}
    </span>
  );
}
