import { useId, useState } from "react";
import { useStudyDesigner } from "../../context/StudyDesignerContext";
import { getConceptSetName } from "@/lib/study-designer/concept-sets";
import type { ConceptCriteriaConfig, ConceptSet, ValueOperator } from "@/lib/study-designer/types";
import { ChevronDown, ChevronRight } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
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
  const { activeProject, locale } = useStudyDesigner();
  const projectConceptSets = activeProject?.conceptSets ?? [];
  const fieldId = useId();
  const [valueOpen, setValueOpen] = useState(!!config.valueOperator);
  const [occurrencesOpen, setOccurrencesOpen] = useState(!!config.minOccurrences);
  // The set as the protocol holds it now: the SQL reads it, not the ids copied when it was picked.
  const liveSet = projectConceptSets.find((s) => String(s.id) === config.conceptSetId);
  const conceptCount = liveSet ? liveSet.expression.items.length : config.conceptIds.length;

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
  }

  return (
    <div className="space-y-3">
      {/* Event table */}
      <div className="space-y-1">
        <label htmlFor={`${fieldId}-table`} className="text-xs font-medium">{t("sd.criteria.conceptEventTable")}</label>
        {eventTableKeys.length > 0 ? (
          <select
            id={`${fieldId}-table`}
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
        <label htmlFor={`${fieldId}-set`} className="text-xs font-medium">{t("sd.criteria.concept.set")}</label>
        {projectConceptSets.length > 0 ? (
          <Select
            value={liveSet ? String(liveSet.id) : ""}
            onValueChange={(id) => {
              const set = projectConceptSets.find((s) => String(s.id) === id);
              if (set) handleSelectProjectSet(set);
            }}
          >
            <SelectTrigger id={`${fieldId}-set`} size="xs" className="w-full text-xs">
              <SelectValue placeholder={config.conceptSetName || t("sd.criteria.concept.pickSet")} />
            </SelectTrigger>
            <SelectContent>
              {projectConceptSets.map((set) => (
                <SelectItem key={set.id} value={String(set.id)} className="text-xs">
                  <span className="min-w-0 truncate">{getConceptSetName(set, locale)}</span>
                  <span className="ml-auto text-muted-foreground">
                    {t("sd.criteria.concept.count").replace("{count}", String(set.expression.items.length))}
                  </span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : (
          <p className="text-xs text-muted-foreground italic">{t("sd.conceptSets.empty")}</p>
        )}
      </div>

      {conceptCount > 0 && (
        <p className="text-xs text-muted-foreground">
          {t("sd.criteria.concept.count").replace("{count}", String(conceptCount))}
        </p>
      )}

      {/* Value filter — collapsible */}
      <div>
        <button
          type="button"
          aria-expanded={valueOpen}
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
                aria-label={t("sd.criteria.concept.operator")}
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
                  aria-label={t("sd.criteria.concept.value")}
                  className={cn(INPUT_CLASS, "px-2 text-xs w-24")}
                />
              )}
              {config.valueOperator === "between" && (
                <>
                  <input
                    type="number"
                    value={config.valueMin ?? ""}
                    onChange={(e) => onChange({ ...config, valueMin: e.target.value ? parseFloat(e.target.value) : undefined })}
                    placeholder={t("sd.criteria.concept.valueMin")}
                    aria-label={t("sd.criteria.concept.valueMin")}
                    className={cn(INPUT_CLASS, "px-2 text-xs w-20")}
                  />
                  <span className="text-xs text-muted-foreground">—</span>
                  <input
                    type="number"
                    value={config.valueMax ?? ""}
                    onChange={(e) => onChange({ ...config, valueMax: e.target.value ? parseFloat(e.target.value) : undefined })}
                    placeholder={t("sd.criteria.concept.valueMax")}
                    aria-label={t("sd.criteria.concept.valueMax")}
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
          aria-expanded={occurrencesOpen}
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
              aria-label={t("sd.criteria.concept.occurrences")}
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
