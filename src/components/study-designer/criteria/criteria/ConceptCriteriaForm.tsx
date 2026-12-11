import { useState } from "react";
import { useStudyDesigner } from "../../context/StudyDesignerContext";
import { getConceptSetName } from "@/lib/study-designer/concept-sets";
import type { ConceptCriteriaConfig, ConceptSet, ValueOperator } from "@/lib/study-designer/types";
import { ChevronDown, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { INPUT_CLASS } from "@/components/ui/input";

interface ConceptCriteriaFormProps {
  config: ConceptCriteriaConfig;
  onChange: (config: ConceptCriteriaConfig) => void;
  t: (key: string) => string;
}

const VALUE_OPERATORS: { value: ValueOperator; label: string }[] = [
  { value: "", label: "—" },
  { value: "gt", label: ">" },
  { value: "gte", label: "≥" },
  { value: "lt", label: "<" },
  { value: "lte", label: "≤" },
  { value: "eq", label: "=" },
  { value: "between", label: "↔" },
];

export function ConceptCriteriaForm({ config, onChange, t }: ConceptCriteriaFormProps) {
  const { activeProject } = useStudyDesigner();
  const projectConceptSets = activeProject?.conceptSets ?? [];
  const [showPicker, setShowPicker] = useState(false);
  const [valueOpen, setValueOpen] = useState(!!config.valueOperator);
  const [occurrencesOpen, setOccurrencesOpen] = useState(!!config.minOccurrences);
  const locale = "fr";

  const eventTableKeys = Object.keys(activeProject?.schema?.eventTables ?? {});

  function handleSelectProjectSet(set: ConceptSet) {
    const ids = set.expression.items
      .filter((item) => !item.isExcluded)
      .map((item) => item.concept.conceptId);
    const names: Record<string, string> = {};
    set.expression.items.forEach((item) => {
      names[item.concept.conceptId] = item.concept.conceptName;
    });
    onChange({
      ...config,
      conceptSetId: String(set.id),
      conceptSetName: getConceptSetName(set, locale),
      conceptIds: ids,
      conceptNames: names,
    });
    setShowPicker(false);
  }

  return (
    <div className="space-y-3">
      {/* Event table */}
      <div className="space-y-1">
        <label className="text-xs font-medium">{t("sd.criteria.conceptEventTable")}</label>
        {eventTableKeys.length > 0 ? (
          <select
            value={config.eventTableLabel}
            onChange={(e) => onChange({ ...config, eventTableLabel: e.target.value })}
            className={cn(INPUT_CLASS, "px-2 text-xs")}
          >
            <option value="">{t("sd.criteria.selectEventTable")}</option>
            {eventTableKeys.map((key) => (
              <option key={key} value={key}>{key}</option>
            ))}
          </select>
        ) : (
          <p className="text-xs text-muted-foreground italic">{t("sd.criteria.noEventTables")}</p>
        )}
      </div>

      {/* Concept set picker */}
      <div className="space-y-1">
        <label className="text-xs font-medium">{t("sd.criteria.concept.set")}</label>
        {projectConceptSets.length > 0 ? (
          <div className="relative">
            <button
              type="button"
              onClick={() => setShowPicker(!showPicker)}
              className={cn(INPUT_CLASS, "flex items-center justify-between border-dashed px-2 text-xs text-muted-foreground hover:text-foreground")}
            >
              <span>{config.conceptSetName || t("sd.analysis.selectVariable") + "…"}</span>
              <ChevronDown className="h-3 w-3" />
            </button>
            {showPicker && (
              <div className="absolute top-full left-0 right-0 z-30 mt-1 rounded-md border border-border bg-card shadow-lg max-h-48 overflow-y-auto">
                {projectConceptSets.map((set) => (
                  <button
                    key={set.id}
                    onClick={() => handleSelectProjectSet(set)}
                    className={`flex w-full items-center justify-between px-3 py-1.5 text-xs text-left hover:bg-accent transition-colors border-b border-border last:border-b-0 ${
                      config.conceptSetId === String(set.id) ? "bg-violet-50 dark:bg-violet-950" : ""
                    }`}
                  >
                    <span>{getConceptSetName(set, locale)}</span>
                    <span className="text-muted-foreground">{set.expression.items.length} concepts</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        ) : (
          <p className="text-xs text-muted-foreground italic">{t("sd.conceptSets.empty")}</p>
        )}
      </div>

      {config.conceptIds.length > 0 && (
        <p className="text-xs text-muted-foreground">
          {config.conceptIds.length} concepts
        </p>
      )}

      {/* Value filter — collapsible */}
      <div>
        <button
          type="button"
          onClick={() => setValueOpen(!valueOpen)}
          className="flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
        >
          {valueOpen
            ? <ChevronDown className="size-3.5 transition-transform" />
            : <ChevronRight className="size-3.5 transition-transform" />
          }
          {t("sd.criteria.concept.value")}
        </button>
        {valueOpen && (
          <div className="pt-2 pl-5 space-y-2">
            <div className="flex items-center gap-2">
              <select
                value={config.valueOperator || ""}
                onChange={(e) => onChange({ ...config, valueOperator: e.target.value as ValueOperator })}
                className={cn(INPUT_CLASS, "px-1 text-xs w-16 text-center")}
              >
                {VALUE_OPERATORS.map((op) => (
                  <option key={op.value} value={op.value}>{op.label}</option>
                ))}
              </select>
              {config.valueOperator && config.valueOperator !== "between" && (
                <input
                  type="number"
                  value={config.valueMin ?? ""}
                  onChange={(e) => onChange({ ...config, valueMin: e.target.value ? parseFloat(e.target.value) : undefined })}
                  placeholder={t("sd.criteria.concept.value")}
                  className={cn(INPUT_CLASS, "px-2 text-xs w-24")}
                />
              )}
              {config.valueOperator === "between" && (
                <>
                  <input
                    type="number"
                    value={config.valueMin ?? ""}
                    onChange={(e) => onChange({ ...config, valueMin: e.target.value ? parseFloat(e.target.value) : undefined })}
                    placeholder="Min"
                    className={cn(INPUT_CLASS, "px-2 text-xs w-20")}
                  />
                  <span className="text-xs text-muted-foreground">—</span>
                  <input
                    type="number"
                    value={config.valueMax ?? ""}
                    onChange={(e) => onChange({ ...config, valueMax: e.target.value ? parseFloat(e.target.value) : undefined })}
                    placeholder="Max"
                    className={cn(INPUT_CLASS, "px-2 text-xs w-20")}
                  />
                </>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Min occurrences — collapsible */}
      <div>
        <button
          type="button"
          onClick={() => setOccurrencesOpen(!occurrencesOpen)}
          className="flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
        >
          {occurrencesOpen
            ? <ChevronDown className="size-3.5 transition-transform" />
            : <ChevronRight className="size-3.5 transition-transform" />
          }
          {t("sd.criteria.concept.occurrences")}
        </button>
        {occurrencesOpen && (
          <div className="pt-2 pl-5">
            <input
              type="number"
              min={0}
              value={config.minOccurrences ?? ""}
              onChange={(e) => onChange({ ...config, minOccurrences: e.target.value ? parseInt(e.target.value) : undefined })}
              className={cn(INPUT_CLASS, "px-2 text-xs w-24")}
            />
          </div>
        )}
      </div>
    </div>
  );
}
