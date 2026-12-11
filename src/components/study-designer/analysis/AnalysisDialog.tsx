import { useState } from "react";
import { useStudyDesigner } from "../context/StudyDesignerContext";
import type { AnalysisType, AnalysisItem, VariableDefinition } from "@/lib/study-designer/types";
import { generateId } from "@/lib/study-designer/defaults";
import { X } from "lucide-react";
import { FieldInfo } from "../ui/FormField";
import { INPUT_CLASS } from "@/components/ui/input";
import { TEXTAREA_CLASS } from "@/components/ui/textarea";
import { asLabelLanguage, labelInLanguage, localizedLabel, withLabel, type LabelLanguage } from "@/lib/study-designer/localized-labels";
import { LanguageSwitch } from "../ui/LanguageSwitch";

const ANALYSIS_TYPES: AnalysisType[] = [
  "table_1",
  "logistic_regression",
  "linear_regression",
  "cox_regression",
  "kaplan_meier",
  "psm",
  "random_forest",
  "neural_network",
  "xgboost",
  "chi2_fisher",
  "ttest_wilcoxon",
  "anova",
  "other",
];

/**
 * Which variable fields to show per analysis type.
 *  - outcome: single select (outcome / dependent variable)
 *  - covariates: multi-select (all explanatory variables)
 *  - groupVariable: single select (group / stratification)
 *  - timeVariable: single select (time-to-event)
 *  - variableIds: multi-select (variables to display)
 *  - variable1 / variable2: single select (e.g. chi2)
 */
type FieldSet =
  | "outcome"
  | "covariates"
  | "groupVariable"
  | "timeVariable"
  | "variableIds"
  | "variable1"
  | "variable2";

const FIELDS_BY_TYPE: Record<AnalysisType, FieldSet[]> = {
  table_1: ["variableIds", "groupVariable"],
  logistic_regression: ["outcome", "covariates"],
  linear_regression: ["outcome", "covariates"],
  cox_regression: ["outcome", "covariates", "timeVariable"],
  kaplan_meier: ["outcome", "groupVariable"],
  psm: ["outcome", "covariates"],
  random_forest: ["outcome", "covariates"],
  neural_network: ["outcome", "covariates"],
  xgboost: ["outcome", "covariates"],
  chi2_fisher: ["variable1", "variable2"],
  ttest_wilcoxon: ["outcome", "groupVariable"],
  anova: ["outcome", "groupVariable"],
  other: [],
};

interface AnalysisDialogProps {
  open: boolean;
  onClose: () => void;
  onSave: (item: AnalysisItem) => void;
  variables: VariableDefinition[];
  existingItem?: AnalysisItem;
}

export default function AnalysisDialog({
  open,
  onClose,
  onSave,
  variables,
  existingItem,
}: AnalysisDialogProps) {
  const { t, locale } = useStudyDesigner();

  // Merge legacy exposureVariableIds into covariateVariableIds
  const mergedCovariates = [
    ...(existingItem?.covariateVariableIds || []),
    ...(existingItem?.exposureVariableIds || []).filter(
      (id) => !(existingItem?.covariateVariableIds || []).includes(id),
    ),
  ];

  const [type, setType] = useState<AnalysisType>(existingItem?.type || "table_1");
  // The name and description, in each language (localized-labels.ts).
  const [labels, setLabels] = useState<Pick<AnalysisItem, "name" | "description" | "translations">>({
    name: existingItem?.name || "",
    description: existingItem?.description || "",
    ...(existingItem?.translations ? { translations: existingItem.translations } : {}),
  });
  const [lang, setLang] = useState<LabelLanguage>(() => asLabelLanguage(locale));
  const [endpointType, setEndpointType] = useState<"primary" | "secondary" | "other" | "">(existingItem?.endpointType || "");
  const [outcomeVariableId, setOutcomeVariableId] = useState(existingItem?.outcomeVariableId || "");
  const [covariateVariableIds, setCovariateVariableIds] = useState<string[]>(mergedCovariates);
  const [groupVariableId, setGroupVariableId] = useState(existingItem?.groupVariableId || "");
  const [timeVariableId, setTimeVariableId] = useState(existingItem?.timeVariableId || "");
  const [variableIds, setVariableIds] = useState<string[]>(existingItem?.variableIds || []);
  const [variable1Id, setVariable1Id] = useState(existingItem?.variable1Id || "");
  const [variable2Id, setVariable2Id] = useState(existingItem?.variable2Id || "");

  if (!open) return null;

  const fields = FIELDS_BY_TYPE[type];

  const setLabel = (field: "name" | "description", value: string) => setLabels((prev) => withLabel(prev, field, lang, value));

  function handleSave() {
    // An analysis left unnamed takes its type's name, in the language being written.
    const named = labels.name.trim() ? labels : withLabel(labels, "name", lang, t(`sd.analysis.type.${type}`));
    const item: AnalysisItem = {
      id: existingItem?.id || generateId(),
      type,
      name: named.name,
      ...(named.translations ? { translations: named.translations } : {}),
      endpointType,
      description: named.description,
      outcomeVariableId: fields.includes("outcome") ? outcomeVariableId : "",
      exposureVariableIds: [],
      covariateVariableIds: fields.includes("covariates") ? covariateVariableIds : [],
      groupVariableId: fields.includes("groupVariable") ? groupVariableId : undefined,
      timeVariableId: fields.includes("timeVariable") ? timeVariableId : undefined,
      variableIds: fields.includes("variableIds") ? variableIds : undefined,
      variable1Id: fields.includes("variable1") ? variable1Id : undefined,
      variable2Id: fields.includes("variable2") ? variable2Id : undefined,
      order: existingItem?.order || 0,
    };
    onSave(item);
    onClose();
  }

  function toggleVariable(list: string[], setList: (v: string[]) => void, id: string) {
    if (list.includes(id)) setList(list.filter((v) => v !== id));
    else setList([...list, id]);
  }

  /** Render a single-select dropdown for a variable */
  function renderSingleSelect(label: string, value: string, onChange: (v: string) => void, info?: string) {
    return (
      <div className="space-y-1.5">
        <div className="flex items-center gap-1">
          <label className="text-sm font-medium text-foreground/80">{label}</label>
          {info && <FieldInfo text={info} />}
        </div>
        {variables.length === 0 ? (
          <p className="text-xs text-muted-foreground italic">{t("sd.analysis.noVariables")}</p>
        ) : (
          <select
            value={value}
            onChange={(e) => onChange(e.target.value)}
            className={INPUT_CLASS}
          >
            <option value="">{t("sd.analysis.selectVariable")}</option>
            {variables.map((v) => (
              <option key={v.id} value={v.id}>{localizedLabel(v, "name", locale) || v.id}</option>
            ))}
          </select>
        )}
      </div>
    );
  }

  /** Render a multi-select chip list for variables with select/deselect all */
  function renderMultiSelect(label: string, selected: string[], setSelected: (v: string[]) => void, info?: string) {
    const allSelected = variables.length > 0 && variables.every((v) => selected.includes(v.id));
    return (
      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1">
            <label className="text-sm font-medium text-foreground/80">{label}</label>
            {info && <FieldInfo text={info} />}
          </div>
          {variables.length > 0 && (
            <button
              onClick={() => {
                if (allSelected) setSelected([]);
                else setSelected(variables.map((v) => v.id));
              }}
              className="text-[10px] text-muted-foreground hover:text-foreground transition-colors"
            >
              {allSelected ? t("sd.analysis.deselectAll") : t("sd.analysis.selectAll")}
            </button>
          )}
        </div>
        {variables.length === 0 ? (
          <p className="text-xs text-muted-foreground italic">{t("sd.analysis.noVariables")}</p>
        ) : (
          <div className="flex flex-wrap gap-1.5">
            {variables.map((v) => (
              <button
                key={v.id}
                onClick={() => toggleVariable(selected, setSelected, v.id)}
                className={`rounded-full px-2.5 py-0.5 text-xs border transition-colors ${
                  selected.includes(v.id)
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border text-muted-foreground hover:text-foreground hover:bg-accent"
                }`}
              >
                {localizedLabel(v, "name", locale) || v.id}
              </button>
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />
      <div className="relative w-full max-w-3xl mx-4 max-h-[85vh] flex flex-col rounded-lg border border-border bg-card shadow-xl">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-border shrink-0">
          <h3 className="text-sm font-semibold text-foreground">
            {existingItem ? t("sd.analysis.analysisType") : t("sd.analysis.addAnalysis")}
          </h3>
          <button onClick={onClose} className="rounded p-1 text-muted-foreground hover:text-foreground">
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
          {/* Type */}
          <div className="space-y-1.5">
            <div className="flex items-center gap-1">
              <label className="text-sm font-medium text-foreground/80">{t("sd.analysis.analysisType")}</label>
              <FieldInfo text={t("sd.analysis.analysisTypeInfo")} />
            </div>
            <select
              value={type}
              onChange={(e) => setType(e.target.value as AnalysisType)}
              className={INPUT_CLASS}
            >
              {ANALYSIS_TYPES.map((at) => (
                <option key={at} value={at}>{t(`sd.analysis.type.${at}`)}</option>
              ))}
            </select>
          </div>

          {/* Name, in the language picked at its right */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label className="text-sm font-medium text-foreground/80">{t("sd.analysis.analysisName")}</label>
              <LanguageSwitch value={lang} onChange={setLang} missing={(l) => !labelInLanguage(labels, "name", l).trim()} t={t} />
            </div>
            <input
              value={labelInLanguage(labels, "name", lang)}
              onChange={(e) => setLabel("name", e.target.value)}
              placeholder={localizedLabel(labels, "name", lang) || t(`sd.analysis.type.${type}`)}
              className={INPUT_CLASS}
            />
          </div>

          {/* Endpoint type */}
          <div className="space-y-1.5">
            <div className="flex items-center gap-1">
              <label className="text-sm font-medium text-foreground/80">{t("sd.analysis.endpointType")}</label>
              <FieldInfo text={t("sd.analysis.endpointTypeInfo")} />
            </div>
            <select
              value={endpointType}
              onChange={(e) => setEndpointType(e.target.value as typeof endpointType)}
              className={INPUT_CLASS}
            >
              <option value="">—</option>
              <option value="primary">{t("sd.analysis.endpointType.primary")}</option>
              <option value="secondary">{t("sd.analysis.endpointType.secondary")}</option>
              <option value="other">{t("sd.analysis.endpointType.other")}</option>
            </select>
          </div>

          {/* Description */}
          <div className="space-y-1.5">
            <label className="text-sm font-medium text-foreground/80">{t("sd.analysis.analysisDescription")}</label>
            <textarea
              value={labelInLanguage(labels, "description", lang)}
              onChange={(e) => setLabel("description", e.target.value)}
              rows={2}
              className={TEXTAREA_CLASS}
            />
          </div>

          {/* Dynamic variable fields based on analysis type */}
          {fields.includes("outcome") && renderSingleSelect(t("sd.analysis.outcome"), outcomeVariableId, setOutcomeVariableId, t("sd.analysis.outcomeInfo"))}
          {fields.includes("covariates") && renderMultiSelect(t("sd.analysis.covariates"), covariateVariableIds, setCovariateVariableIds, t("sd.analysis.covariatesInfo"))}
          {fields.includes("groupVariable") && renderSingleSelect(t("sd.analysis.groupVariable"), groupVariableId, setGroupVariableId, t("sd.analysis.groupVariableInfo"))}
          {fields.includes("timeVariable") && renderSingleSelect(t("sd.analysis.timeVariable"), timeVariableId, setTimeVariableId, t("sd.analysis.timeVariableInfo"))}
          {fields.includes("variableIds") && renderMultiSelect(t("sd.analysis.variablesToShow"), variableIds, setVariableIds)}
          {fields.includes("variable1") && renderSingleSelect(t("sd.analysis.variable1"), variable1Id, setVariable1Id)}
          {fields.includes("variable2") && renderSingleSelect(t("sd.analysis.variable2"), variable2Id, setVariable2Id)}
        </div>

        {/* Footer */}
        <div className="flex justify-end gap-2 px-4 py-3 border-t border-border shrink-0">
          <button
            onClick={onClose}
            className="rounded-md border border-border px-3 py-1.5 text-xs text-muted-foreground hover:text-foreground hover:bg-accent transition-colors"
          >
            {t("sd.cancel")}
          </button>
          <button
            onClick={handleSave}
            className="rounded-md bg-gray-900 dark:bg-gray-100 text-white dark:text-gray-900 px-4 py-1.5 text-xs font-medium hover:opacity-90 transition-opacity"
          >
            {existingItem ? t("sd.save") : t("sd.analysis.addAnalysis")}
          </button>
        </div>
      </div>
    </div>
  );
}
