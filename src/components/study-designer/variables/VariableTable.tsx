import type { VariableDefinition } from "@/lib/study-designer/types";
import { useStudyDesigner } from "../context/StudyDesignerContext";
import { Pencil, Trash2, Eye } from "lucide-react";
import { localizedLabel } from "@/lib/study-designer/localized-labels";
import { getConceptSetName } from "@/lib/study-designer/concept-sets";


interface VariableTableProps {
  variables: VariableDefinition[];
  onEdit: (variable: VariableDefinition) => void;
  onDelete: (id: string) => void;
  onViewConcepts: (variable: VariableDefinition) => void;
  readOnly?: boolean;
}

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

  return (
    <div className="overflow-auto rounded-lg border border-border">
      <table className="w-full text-xs">
        <thead>
          <tr className="border-b border-border bg-muted/30">
            <th className="px-3 py-2 text-left font-medium text-muted-foreground">
              {t("sd.variables.name")}
            </th>
            <th className="px-3 py-2 text-left font-medium text-muted-foreground hidden sm:table-cell">
              {t("sd.variables.temporalAnchor")}
            </th>
            <th className="px-3 py-2 text-left font-medium text-muted-foreground hidden md:table-cell">
              {t("sd.variables.timeWindow")}
            </th>
            <th className="px-3 py-2 text-left font-medium text-muted-foreground hidden md:table-cell">
              {t("sd.variables.aggregateFunction")}
            </th>
            <th className="w-24 px-3 py-2" />
          </tr>
        </thead>
        <tbody>
          {variables.map((v) => (
            <tr
              key={v.id}
              className="border-b border-border last:border-b-0 hover:bg-accent/30 transition-colors"
            >
              <td className="px-3 py-2">
                <div className="font-medium text-foreground">
                  {localizedLabel(v, "name", locale)}
                  {v.unit && (
                    <span className="text-muted-foreground ml-1">({v.unit})</span>
                  )}
                </div>
                {v.variableType === "computed" && v.computedKind && (
                  <div className="text-[10px] text-muted-foreground mt-0.5 italic">
                    {t(`sd.variables.computedKind.${v.computedKind}`)}
                  </div>
                )}
                {v.variableType !== "computed" && v.conceptSetName && (
                  <div className="text-[10px] text-muted-foreground mt-0.5">
                    {conceptSetLabel(v)}
                    {v.excludedConceptIds.length > 0 && (
                      <span className="text-red-500 ml-1">
                        (-{v.excludedConceptIds.length})
                      </span>
                    )}
                  </div>
                )}
              </td>
              <td className="px-3 py-2 text-muted-foreground hidden sm:table-cell">
                {v.temporalAnchor ? anchorName(v.temporalAnchor) : "—"}
              </td>
              <td className="px-3 py-2 text-muted-foreground hidden md:table-cell">
                {v.timeWindowStart != null || v.timeWindowEnd != null
                  ? `${v.timeWindowStart ?? "∞"} → ${v.timeWindowEnd ?? "∞"} ${t(`sd.timeUnit.${v.timeWindowUnit}`)}`
                  : "—"}
              </td>
              <td className="px-3 py-2 text-muted-foreground hidden md:table-cell">
                {v.aggregateFunction ? t(`sd.agg.${v.aggregateFunction}`) : "—"}
              </td>
              <td className="px-3 py-2">
                <div className="flex items-center gap-0.5 justify-end">
                  {v.variableType === "concept_set" && v.conceptSetId && (
                    <button
                      onClick={() => onViewConcepts(v)}
                      className="rounded p-1 text-muted-foreground hover:text-foreground hover:bg-accent transition-colors"
                      title={t("sd.variables.conceptDetail")}
                    >
                      <Eye className="h-3 w-3" />
                    </button>
                  )}
                  {!readOnly && (
                    <>
                      <button
                        onClick={() => onEdit(v)}
                        className="rounded p-1 text-muted-foreground hover:text-foreground hover:bg-accent transition-colors"
                      >
                        <Pencil className="h-3 w-3" />
                      </button>
                      <button
                        onClick={() => onDelete(v.id)}
                        className="rounded p-1 text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </>
                  )}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
