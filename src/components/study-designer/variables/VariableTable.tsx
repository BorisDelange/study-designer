import type { VariableDefinition } from "@/lib/study-designer/types";
import { useStudyDesigner } from "../context/StudyDesignerContext";
import { Pencil, Trash2, Eye } from "lucide-react";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { localizedLabel } from "@/lib/study-designer/localized-labels";
import { getConceptSetName } from "@/lib/study-designer/concept-sets";
import { toSqlId } from "@/lib/study-designer/data-collection";


interface VariableTableProps {
  variables: VariableDefinition[];
  onEdit: (variable: VariableDefinition) => void;
  onDelete: (id: string) => void;
  onViewConcepts: (variable: VariableDefinition) => void;
  readOnly?: boolean;
}

/**
 * The protocol's variables, one line each: the name (its identifier and description on
 * hover), what it measures, its anchor, its time window and its aggregation.
 */
export default function VariableTable({
  variables,
  onEdit,
  onDelete,
  onViewConcepts,
  readOnly,
}: VariableTableProps) {
  const { t, activeProject, locale } = useStudyDesigner();
  // The concept set's name in the page's language; the name stored with the variable when the set is gone.
  const conceptSetLabel = (v: VariableDefinition) => {
    const set = activeProject?.conceptSets.find((c) => c.id === v.conceptSetId);
    return set ? getConceptSetName(set, locale) : v.conceptSetName;
  };
  const anchors = activeProject?.anchors ?? [];
  const anchorName = (id: string) => {
    const a = anchors.find((x) => x.id === id);
    return (a && localizedLabel(a, "name", locale)) || id;
  };

  if (variables.length === 0) {
    return (
      <p className="text-sm text-muted-foreground italic py-4">
        {t("sd.variables.empty")}
      </p>
    );
  }

  const cell = "px-3 py-2 whitespace-nowrap";
  return (
    <TooltipProvider delayDuration={300}>
    <div className="overflow-auto rounded-lg border border-border">
      <table className="w-full table-fixed text-xs">
        <colgroup>
          <col />
          <col className="hidden w-[24%] sm:table-column" />
          <col className="hidden w-[16%] sm:table-column" />
          <col className="hidden w-[14%] md:table-column" />
          <col className="hidden w-[12%] md:table-column" />
          <col className="w-24" />
        </colgroup>
        <thead>
          <tr className="border-b border-border bg-muted/30">
            <th className="px-3 py-2 text-left font-medium text-muted-foreground">{t("sd.variables.name")}</th>
            <th className="hidden px-3 py-2 text-left font-medium text-muted-foreground sm:table-cell">{t("sd.variables.measure")}</th>
            <th className="hidden px-3 py-2 text-left font-medium text-muted-foreground sm:table-cell">{t("sd.variables.temporalAnchor")}</th>
            <th className="hidden px-3 py-2 text-left font-medium text-muted-foreground md:table-cell">{t("sd.variables.timeWindow")}</th>
            <th className="hidden px-3 py-2 text-left font-medium text-muted-foreground md:table-cell">{t("sd.variables.aggregateFunction")}</th>
            <th className="w-24 px-3 py-2" />
          </tr>
        </thead>
        <tbody>
          {variables.map((v) => {
            const name = localizedLabel(v, "name", locale);
            const description = localizedLabel(v, "description", locale);
            const identifier = (v.sqlId || toSqlId(v.name)).trim();
            const measure =
              v.variableType === "computed"
                ? v.computedKind
                  ? t(`sd.variables.computedKind.${v.computedKind}`)
                  : ""
                : v.conceptSetName
                  ? conceptSetLabel(v)
                  : "";
            return (
              <tr key={v.id} data-testid="variable-row" className="border-b border-border transition-colors last:border-b-0 hover:bg-accent/30">
                <td className={cell}>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <span className="block truncate font-medium text-foreground" tabIndex={0}>
                        {name}
                        {v.unit && <span className="ml-1 font-normal text-muted-foreground">({v.unit})</span>}
                      </span>
                    </TooltipTrigger>
                    <TooltipContent side="top" align="start" className="max-w-sm">
                      <div className="space-y-1">
                        <div className="font-medium">{name}</div>
                        {identifier && <div className="font-mono text-[11px] opacity-80">{identifier}</div>}
                        {description && <div className="whitespace-pre-line opacity-90">{description}</div>}
                      </div>
                    </TooltipContent>
                  </Tooltip>
                </td>
                <td className={`${cell} hidden text-muted-foreground sm:table-cell`}>
                  <span className="block truncate" title={measure || undefined}>
                    <span className={v.variableType === "computed" ? "italic" : undefined}>{measure || "—"}</span>
                    {v.variableType !== "computed" && v.excludedConceptIds.length > 0 && (
                      <span className="ml-1 text-red-500">(-{v.excludedConceptIds.length})</span>
                    )}
                  </span>
                </td>
                <td className={`${cell} hidden truncate text-muted-foreground sm:table-cell`}>
                  {v.temporalAnchor ? anchorName(v.temporalAnchor) : "—"}
                </td>
                <td className={`${cell} hidden truncate text-muted-foreground md:table-cell`}>
                  {v.timeWindowStart != null || v.timeWindowEnd != null
                    ? `${v.timeWindowStart ?? "∞"} → ${v.timeWindowEnd ?? "∞"} ${t(`sd.timeUnit.${v.timeWindowUnit}`)}`
                    : "—"}
                </td>
                <td className={`${cell} hidden truncate text-muted-foreground md:table-cell`}>
                  {v.aggregateFunction ? t(`sd.agg.${v.aggregateFunction}`) : "—"}
                </td>
                <td className="px-3 py-1.5">
                  <div className="flex items-center justify-end gap-0.5">
                    {v.variableType === "concept_set" && v.conceptSetId && (
                      <button
                        onClick={() => onViewConcepts(v)}
                        className="rounded p-1 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                        title={t("sd.variables.conceptDetail")}
                        aria-label={t("sd.variables.conceptDetail")}
                      >
                        <Eye className="h-3 w-3" />
                      </button>
                    )}
                    {!readOnly && (
                      <>
                        <button
                          onClick={() => onEdit(v)}
                          aria-label={t("sd.variables.editVariable")}
                          className="rounded p-1 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                        >
                          <Pencil className="h-3 w-3" />
                        </button>
                        <button
                          onClick={() => onDelete(v.id)}
                          aria-label={t("sd.variables.deleteVariable")}
                          className="rounded p-1 text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </>
                    )}
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
    </TooltipProvider>
  );
}
