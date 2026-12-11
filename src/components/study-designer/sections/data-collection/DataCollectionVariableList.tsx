import { Variable } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { TruncatedText } from "@/components/ui/truncated-text";
import type { DataCollectionTableColumn } from "@/lib/study-designer/data-collection";

interface DataCollectionVariableListProps {
  /** The table's variable columns, in the variables' order. */
  columns: DataCollectionTableColumn[];
  t: (key: string) => string;
}

/**
 * The columns the variables add, after the protocol's own: read here, defined and ordered on
 * the Variables page. Each says what it holds (its four dimensions) under its name.
 */
export default function DataCollectionVariableList({ columns, t }: DataCollectionVariableListProps) {
  if (columns.length === 0) {
    return <p className="text-sm text-muted-foreground italic">{t("sd.dataCollection.noVariables")}</p>;
  }
  return (
    <ul className="space-y-1.5">
      {columns.map((c) => (
        <li key={c.key} data-testid="data-collection-variable" className="flex items-center gap-2 rounded-md border border-dashed border-border bg-muted/30 px-2 py-1.5">
          <div className="min-w-0 flex-1">
            <div className="flex min-w-0 items-baseline gap-2">
              <TruncatedText text={c.label} className="min-w-0 text-sm text-foreground" />
              <span className="shrink-0 font-mono text-xs text-muted-foreground">{c.name}</span>
            </div>
            {c.details && (
              <TruncatedText
                text={c.details.map((d) => d.value).filter((v) => v !== "—").join(" · ")}
                className="min-w-0 text-xs text-muted-foreground"
              />
            )}
          </div>
          <Badge variant="outline" className="shrink-0 gap-1 border-emerald-500/40 text-emerald-700 dark:text-emerald-400">
            <Variable size={12} />
            {t("sd.dataCollection.fromVariables")}
          </Badge>
        </li>
      ))}
    </ul>
  );
}
