import { useState } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { mappingSummary } from "@/lib/study-designer/data-model-library";
import type { SchemaMapping } from "@/lib/study-designer/types";
import DataModelMappingView from "./DataModelMappingView";

interface DataModelSummaryProps {
  mapping: SchemaMapping;
  t: (key: string) => string;
}

const empty = (t: (key: string) => string) => <span className="text-muted-foreground">{t("sd.dataModels.summaryNone")}</span>;

/**
 * A data model in a few lines: the tables the SQL reads, then every column on demand
 * (the mapping, as Linkr shows it).
 */
export default function DataModelSummary({ mapping, t }: DataModelSummaryProps) {
  const [details, setDetails] = useState(false);
  const s = mappingSummary(mapping);
  const table = (name: string) => (name ? <code className="font-mono text-xs">{name}</code> : empty(t));

  return (
    <div className="space-y-3">
      <dl data-testid="data-model-summary" className="grid grid-cols-1 gap-x-6 gap-y-2 text-sm sm:grid-cols-[auto_1fr]">
        <dt className="font-medium text-foreground/80">{t("sd.schema.patientTable")}</dt>
        <dd>
          {table(s.patient)}
          {mapping.patientTable.idColumn && <span className="ml-2 text-xs text-muted-foreground">({mapping.patientTable.idColumn})</span>}
        </dd>
        <dt className="font-medium text-foreground/80">{t("sd.schema.visitTable")}</dt>
        <dd>
          {table(s.visit)}
          {mapping.visitTable.idColumn && <span className="ml-2 text-xs text-muted-foreground">({mapping.visitTable.idColumn})</span>}
        </dd>
        <dt className="font-medium text-foreground/80">{t("sd.schema.eventTables")}</dt>
        <dd className="flex flex-wrap gap-1.5">
          {s.events.length === 0
            ? empty(t)
            : s.events.map((e) => (
                <span key={e.label} className="inline-flex items-center gap-1 rounded-md border bg-muted/40 px-1.5 py-0.5 text-xs">
                  {e.label}
                  <span className="text-muted-foreground">→</span>
                  <code className="font-mono">{e.table || "?"}</code>
                </span>
              ))}
        </dd>
        <dt className="font-medium text-foreground/80">{t("sd.schema.conceptTables")}</dt>
        <dd className="flex flex-wrap gap-1.5">
          {s.concepts.length === 0 ? empty(t) : s.concepts.map((c) => <code key={c} className="font-mono text-xs">{c}</code>)}
        </dd>
      </dl>

      <Button variant="ghost" className="-ml-2 gap-1 text-muted-foreground" aria-expanded={details} onClick={() => setDetails((d) => !d)}>
        {details ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
        {t("sd.dataModels.showColumns")}
      </Button>
      {details && <DataModelMappingView mapping={mapping} t={t} />}
    </div>
  );
}
