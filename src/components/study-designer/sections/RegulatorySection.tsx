import { useStudyDesigner } from "../context/StudyDesignerContext";
import { MarkdownEditor } from "../ui/MarkdownEditor";
import type { RegulatorySection as RegulatoryData } from "@/lib/study-designer/types";

export default function RegulatorySection() {
  const { activeProject, dispatch, state, t } = useStudyDesigner();
  if (!activeProject) return null;

  const data = activeProject.regulatory;
  const readOnly = !state.editMode;
  const refs = activeProject.references;

  function update(changes: Partial<RegulatoryData>) {
    dispatch({
      type: "UPDATE_SECTION",
      projectId: activeProject!.id,
      section: "regulatory",
      data: { ...data, ...changes },
    });
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-foreground">{t("sd.regulatory.title")}</h2>
        <p className="text-sm text-muted-foreground mt-1">{t("sd.regulatory.desc")}</p>
      </div>
      <div className="rounded-lg border border-border bg-card p-6">
        <MarkdownEditor label={t("sd.regulatory.regulatoryProcedures")} value={data.regulatoryProcedures} onChange={(v) => update({ regulatoryProcedures: v })} readOnly={readOnly} references={refs} />
      </div>
    </div>
  );
}
