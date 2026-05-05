import { useStudyDesigner } from "../context/StudyDesignerContext";
import { FormDynamicListSortable } from "../ui/FormField";
import { MarkdownEditor } from "../ui/MarkdownEditor";
import type { ObjectivesSection as ObjectivesData } from "@/lib/study-designer/types";

export default function ObjectivesSection() {
  const { activeProject, dispatch, state, t } = useStudyDesigner();
  if (!activeProject) return null;

  const data = activeProject.objectives;
  const readOnly = !state.editMode;
  const refs = activeProject.references;

  function update(changes: Partial<ObjectivesData>) {
    dispatch({
      type: "UPDATE_SECTION",
      projectId: activeProject!.id,
      section: "objectives",
      data: { ...data, ...changes },
    });
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-foreground">{t("sd.objectives.title")}</h2>
        <p className="text-sm text-muted-foreground mt-1">{t("sd.objectives.desc")}</p>
      </div>
      <div className="rounded-lg border border-border bg-card p-6 space-y-6">
        <MarkdownEditor label={t("sd.objectives.primaryObjective")} value={data.primaryObjective} onChange={(v) => update({ primaryObjective: v })} readOnly={readOnly} references={refs} />
        <MarkdownEditor label={t("sd.objectives.primaryEndpoint")} value={data.primaryEndpoint} onChange={(v) => update({ primaryEndpoint: v })} readOnly={readOnly} references={refs} />
        <FormDynamicListSortable label={t("sd.objectives.secondaryObjectives")} items={data.secondaryObjectives} onChange={(v) => update({ secondaryObjectives: v })} addLabel={t("sd.objectives.addObjective")} readOnly={readOnly} />
        <FormDynamicListSortable label={t("sd.objectives.secondaryEndpoints")} items={data.secondaryEndpoints} onChange={(v) => update({ secondaryEndpoints: v })} addLabel={t("sd.objectives.addEndpoint")} readOnly={readOnly} />
      </div>
    </div>
  );
}
