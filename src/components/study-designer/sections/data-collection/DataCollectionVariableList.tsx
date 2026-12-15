import { Variable } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import type { DataCollectionTableColumn } from "@/lib/study-designer/data-collection";

interface DataCollectionVariableListProps {
  /** The table's variable columns, in the variables' order. */
  columns: DataCollectionTableColumn[];
  t: (key: string) => string;
}

/**
 * The columns the variables add, after the protocol's own: read here, defined and ordered on
 * the Variables page. One line each: its name, its identifier, then what it holds (its four
 * dimensions), cut to the line and listed in full on hover.
 */
export default function DataCollectionVariableList({ columns, t }: DataCollectionVariableListProps) {
  if (columns.length === 0) {
    return <p className="text-sm text-muted-foreground italic">{t("sd.dataCollection.noVariables")}</p>;
  }
  return (
    <TooltipProvider delayDuration={300}>
      <ul className="space-y-1.5">
        {columns.map((c) => {
          const dims = (c.details ?? []).filter((d) => d.value !== "—");
          return (
            <li key={c.key} data-testid="data-collection-variable" className="flex items-center gap-2 rounded-md border border-dashed border-border bg-muted/30 px-2 py-1.5">
              <Tooltip>
                <TooltipTrigger asChild>
                  <div className="flex min-w-0 flex-1 items-baseline gap-2" tabIndex={0}>
                    <span className="max-w-[40%] shrink-0 truncate text-sm text-foreground">{c.label}</span>
                    <span className="shrink-0 font-mono text-xs text-muted-foreground">{c.name}</span>
                    {dims.length > 0 && (
                      <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">{dims.map((d) => d.value).join(" · ")}</span>
                    )}
                  </div>
                </TooltipTrigger>
                {dims.length > 0 && (
                  <TooltipContent side="top" align="start" className="max-w-sm">
                    <dl className="space-y-0.5">
                      {dims.map((d) => (
                        <div key={d.label} className="flex gap-1.5">
                          <dt className="shrink-0 opacity-70">{d.label}</dt>
                          <dd>{d.value}</dd>
                        </div>
                      ))}
                    </dl>
                  </TooltipContent>
                )}
              </Tooltip>
              <Badge variant="outline" className="shrink-0 gap-1 border-emerald-500/40 text-emerald-700 dark:text-emerald-400">
                <Variable size={12} />
                {t("sd.dataCollection.fromVariables")}
              </Badge>
            </li>
          );
        })}
      </ul>
    </TooltipProvider>
  );
}
