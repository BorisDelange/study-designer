import { useId, useState } from "react";
import { useStudyDesigner } from "../context/StudyDesignerContext";
import type { AnalysisType, AnalysisItem, VariableDefinition } from "@/lib/study-designer/types";
import { generateId } from "@/lib/study-designer/defaults";
import { DialogShell } from "@/components/ui/dialog-shell";
import { FieldInfo } from "../ui/FormField";
import { INPUT_CLASS } from "@/components/ui/input";
import { TEXTAREA_CLASS } from "@/components/ui/textarea";
import { asLabelLanguage, labelInLanguage, localizedLabel, withLabel } from "@/lib/study-designer/localized-labels";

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
  // Name and description are written in the page's language (Linkr's rule).
  const lang = asLabelLanguage(locale);
  const [endpointType, setEndpointType] = useState<"primary" | "secondary" | "other" | "">(existingItem?.endpointType || "");
  const [outcomeVariableId, setOutcomeVariableId] = useState(existingItem?.outcomeVariableId || "");
  const [covariateVariableIds, setCovariateVariableIds] = useState<string[]>(mergedCovariates);
  const [groupVariableId, setGroupVariableId] = useState(existingItem?.groupVariableId || "");
  const [timeVariableId, setTimeVariableId] = useState(existingItem?.timeVariableId || "");
  const [variableIds, setVariableIds] = useState<string[]>(existingItem?.variableIds || []);
  const [variable1Id, setVariable1Id] = useState(existingItem?.variable1Id || "");
  const [variable2Id, setVariable2Id] = useState(existingItem?.variable2Id || "");

  const fieldId = useId();
  const idOf = (field: string) => `${fieldId}-${field}`;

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
  function renderSingleSelect(field: string, label: string, value: string, onChange: (v: string) => void, info?: string) {
    return (
      <div className="space-y-1.5">
        <div className="flex items-center gap-1">
          <label htmlFor={idOf(field)} className="text-sm font-medium text-foreground/80">{label}</label>
          {info && <FieldInfo text={info} />}
        </div>
        {variables.length === 0 ? (
          <p className="text-xs text-muted-foreground italic">{t("sd.analysis.noVariables")}</p>
        ) : (
          <select
            id={idOf(field)}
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
  function renderMultiSelect(field: string, label: string, selected: string[], setSelected: (v: string[]) => void, info?: string) {
    const allSelected = variables.length > 0 && variables.every((v) => selected.includes(v.id));
    return (
      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1">
            <span id={idOf(field)} className="text-sm font-medium text-foreground/80">{label}</span>
            {info && <FieldInfo text={info} />}
          </div>
          {variables.length > 0 && (
            <button
              type="button"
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
          <div role="group" aria-labelledby={idOf(field)} className="flex flex-wrap gap-1.5">
            {variables.map((v) => (
              <button
                key={v.id}
                type="button"
                aria-pressed={selected.includes(v.id)}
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
    <DialogShell
      open={open}
      onOpenChange={(next) => { if (!next) onClose(); }}
      kind="settings"
      className="sm:max-w-3xl"
      contentClassName="max-h-[65vh] overflow-y-auto pr-1"
      title={existingItem ? t("sd.analysis.analysisType") : t("sd.analysis.addAnalysis")}
      onConfirm={handleSave}
      confirmLabel={existingItem ? t("sd.save") : t("sd.analysis.addAnalysis")}
      cancelLabel={t("sd.cancel")}
    >
      {/* Type */}
      <div className="space-y-1.5">
        <div className="flex items-center gap-1">
          <label htmlFor={idOf("type")} className="text-sm font-medium text-foreground/80">{t("sd.analysis.analysisType")}</label>
          <FieldInfo text={t("sd.analysis.analysisTypeInfo")} />
        </div>
        <select
          id={idOf("type")}
          value={type}
          onChange={(e) => setType(e.target.value as AnalysisType)}
          className={INPUT_CLASS}
        >
          {ANALYSIS_TYPES.map((at) => (
            <option key={at} value={at}>{t(`sd.analysis.type.${at}`)}</option>
          ))}
        </select>
      </div>

      {/* Name, in the page's language */}
      <div className="space-y-1.5">
        <label htmlFor={idOf("name")} className="text-sm font-medium text-foreground/80">{t("sd.analysis.analysisName")}</label>
        <input
          id={idOf("name")}
          value={labelInLanguage(labels, "name", lang)}
          onChange={(e) => setLabel("name", e.target.value)}
          placeholder={localizedLabel(labels, "name", lang) || t(`sd.analysis.type.${type}`)}
          className={INPUT_CLASS}
        />
      </div>

      {/* Endpoint type */}
      <div className="space-y-1.5">
        <div className="flex items-center gap-1">
          <label htmlFor={idOf("endpoint")} className="text-sm font-medium text-foreground/80">{t("sd.analysis.endpointType")}</label>
          <FieldInfo text={t("sd.analysis.endpointTypeInfo")} />
        </div>
        <select
          id={idOf("endpoint")}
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
        <label htmlFor={idOf("description")} className="text-sm font-medium text-foreground/80">{t("sd.analysis.analysisDescription")}</label>
        <textarea
          id={idOf("description")}
          value={labelInLanguage(labels, "description", lang)}
          onChange={(e) => setLabel("description", e.target.value)}
          rows={2}
          className={TEXTAREA_CLASS}
        />
      </div>

      {/* Dynamic variable fields based on analysis type */}
      {fields.includes("outcome") && renderSingleSelect("outcome", t("sd.analysis.outcome"), outcomeVariableId, setOutcomeVariableId, t("sd.analysis.outcomeInfo"))}
      {fields.includes("covariates") && renderMultiSelect("covariates", t("sd.analysis.covariates"), covariateVariableIds, setCovariateVariableIds, t("sd.analysis.covariatesInfo"))}
      {fields.includes("groupVariable") && renderSingleSelect("group", t("sd.analysis.groupVariable"), groupVariableId, setGroupVariableId, t("sd.analysis.groupVariableInfo"))}
      {fields.includes("timeVariable") && renderSingleSelect("time", t("sd.analysis.timeVariable"), timeVariableId, setTimeVariableId, t("sd.analysis.timeVariableInfo"))}
      {fields.includes("variableIds") && renderMultiSelect("variables", t("sd.analysis.variablesToShow"), variableIds, setVariableIds)}
      {fields.includes("variable1") && renderSingleSelect("variable1", t("sd.analysis.variable1"), variable1Id, setVariable1Id)}
      {fields.includes("variable2") && renderSingleSelect("variable2", t("sd.analysis.variable2"), variable2Id, setVariable2Id)}
    </DialogShell>
  );
}
