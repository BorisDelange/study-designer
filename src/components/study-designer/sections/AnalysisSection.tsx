import { useState } from "react";
import { useConfirmDelete } from "../ui/useConfirmDelete";
import { useStudyDesigner } from "../context/StudyDesignerContext";
import { MarkdownEditor } from "../ui/MarkdownEditor";
import AnalysisDialog from "../analysis/AnalysisDialog";
import type { AnalysisSection as AnalysisData, AnalysisItem } from "@/lib/study-designer/types";
import { Plus, Trash2, Pencil } from "lucide-react";

export default function AnalysisSection() {
  const { activeProject, dispatch, state, t } = useStudyDesigner();
  const { confirmDelete, dialog: confirmDialog } = useConfirmDelete(t);
  if (!activeProject) return null;

  const data = activeProject.analysis;
  const readOnly = !state.editMode;
  const refs = activeProject.references;
  const variables = activeProject.variables;

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<AnalysisItem | undefined>(undefined);

  function update(changes: Partial<AnalysisData>) {
    dispatch({
      type: "UPDATE_SECTION",
      projectId: activeProject!.id,
      section: "analysis",
      data: { ...data, ...changes },
    });
  }

  function handleSaveAnalysis(item: AnalysisItem) {
    const existing = data.analyses.find((a) => a.id === item.id);
    if (existing) {
      update({ analyses: data.analyses.map((a) => (a.id === item.id ? item : a)) });
    } else {
      update({ analyses: [...data.analyses, { ...item, order: data.analyses.length }] });
    }
    setEditingItem(undefined);
  }

  function removeAnalysis(id: string) {
    update({
      analyses: data.analyses
        .filter((a) => a.id !== id)
        .map((a, i) => ({ ...a, order: i })),
    });
  }

  function getVariableName(id: string): string {
    const v = variables.find((v) => v.id === id);
    return v?.name || id;
  }

  const sortedAnalyses = [...data.analyses].sort((a, b) => a.order - b.order);

  /** Render variable chips for an analysis based on its type */
  function renderVariableChips(analysis: AnalysisItem) {
    const chips: { label: string; names: string }[] = [];

    // Types that use outcome/covariates
    const regressionTypes = ["logistic_regression", "linear_regression", "cox_regression", "psm", "random_forest", "neural_network", "xgboost"];
    if (regressionTypes.includes(analysis.type)) {
      if (analysis.outcomeVariableId) chips.push({ label: t("sd.analysis.outcome"), names: getVariableName(analysis.outcomeVariableId) });
      if (analysis.covariateVariableIds.length > 0) chips.push({ label: t("sd.analysis.covariates"), names: analysis.covariateVariableIds.map(getVariableName).join(", ") });
      if (analysis.type === "cox_regression" && analysis.timeVariableId) chips.push({ label: t("sd.analysis.timeVariable"), names: getVariableName(analysis.timeVariableId) });
    }
    // table_1
    else if (analysis.type === "table_1") {
      if (analysis.variableIds && analysis.variableIds.length > 0) chips.push({ label: t("sd.analysis.variablesToShow"), names: analysis.variableIds.map(getVariableName).join(", ") });
      if (analysis.groupVariableId) chips.push({ label: t("sd.analysis.groupVariable"), names: getVariableName(analysis.groupVariableId) });
    }
    // kaplan_meier, ttest_wilcoxon, anova
    else if (["kaplan_meier", "ttest_wilcoxon", "anova"].includes(analysis.type)) {
      if (analysis.outcomeVariableId) chips.push({ label: t("sd.analysis.outcome"), names: getVariableName(analysis.outcomeVariableId) });
      if (analysis.groupVariableId) chips.push({ label: t("sd.analysis.groupVariable"), names: getVariableName(analysis.groupVariableId) });
    }
    // chi2_fisher
    else if (analysis.type === "chi2_fisher") {
      if (analysis.variable1Id) chips.push({ label: t("sd.analysis.variable1"), names: getVariableName(analysis.variable1Id) });
      if (analysis.variable2Id) chips.push({ label: t("sd.analysis.variable2"), names: getVariableName(analysis.variable2Id) });
    }

    return chips;
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-foreground">{t("sd.analysis.title")}</h2>
        <p className="text-sm text-muted-foreground mt-1">{t("sd.analysis.desc")}</p>
      </div>

      {/* Structured analyses — first */}
      <div className="rounded-lg border border-border bg-card p-6 space-y-4">
        <div>
          <h3 className="text-base font-semibold text-foreground">{t("sd.analysis.structuredTitle")}</h3>
          <p className="text-xs text-muted-foreground mt-0.5">{t("sd.analysis.structuredDesc")}</p>
        </div>

        {sortedAnalyses.length === 0 && !readOnly && (
          <p className="text-sm text-muted-foreground italic">—</p>
        )}

        {sortedAnalyses.map((analysis) => {
          const chips = renderVariableChips(analysis);
          return (
            <div key={analysis.id} className="rounded-md border border-border p-3 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center rounded-full bg-violet-100 dark:bg-violet-900/30 px-2 py-0.5 text-xs font-medium text-violet-700 dark:text-violet-300">
                      {t(`sd.analysis.type.${analysis.type}`)}
                    </span>
                    {analysis.endpointType && (
                      <span className="inline-flex items-center rounded-full bg-blue-100 dark:bg-blue-900/30 px-2 py-0.5 text-xs font-medium text-blue-700 dark:text-blue-300">
                        {t(`sd.analysis.endpointType.${analysis.endpointType}`)}
                      </span>
                    )}
                    <span className="text-sm font-medium text-foreground truncate">{analysis.name}</span>
                  </div>
                  {analysis.description && (
                    <p className="text-xs text-muted-foreground mt-1">{analysis.description}</p>
                  )}
                </div>
                {!readOnly && (
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      onClick={() => { setEditingItem(analysis); setDialogOpen(true); }}
                      className="rounded p-1 text-muted-foreground hover:text-foreground hover:bg-accent transition-colors"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      onClick={() => confirmDelete(analysis.name, () => removeAnalysis(analysis.id))}
                      aria-label={t("sd.confirm.delete")}
                      className="rounded p-1 text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}
              </div>

              {/* Variable chips */}
              {chips.length > 0 && (
                <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
                  {chips.map((chip, i) => (
                    <span key={i} className="text-muted-foreground">
                      <span className="font-medium">{chip.label}:</span> {chip.names}
                    </span>
                  ))}
                </div>
              )}
            </div>
          );
        })}

        {!readOnly && (
          <button
            onClick={() => { setEditingItem(undefined); setDialogOpen(true); }}
            className="inline-flex items-center gap-1 rounded-md bg-gray-900 dark:bg-gray-100 text-white dark:text-gray-900 px-3 py-1.5 text-xs font-medium hover:opacity-90 transition-opacity"
          >
            <Plus className="h-3 w-3" />
            {t("sd.analysis.addAnalysis")}
          </button>
        )}
      </div>

      {/* Software — second */}
      <div className="rounded-lg border border-border bg-card p-6">
        <MarkdownEditor label={t("sd.analysis.software")} value={data.software} onChange={(v) => update({ software: v })} readOnly={readOnly} references={refs} />
      </div>

      <AnalysisDialog
        key={editingItem?.id ?? "__new__"}
        open={dialogOpen}
        onClose={() => { setDialogOpen(false); setEditingItem(undefined); }}
        onSave={handleSaveAnalysis}
        variables={variables}
        existingItem={editingItem}
      />
      {confirmDialog}
    </div>
  );
}
