import { useStudyDesigner } from "../context/StudyDesignerContext";
import { MarkdownEditor } from "../ui/MarkdownEditor";
import type { MissingDataSection as MissingDataData } from "@/lib/study-designer/types";

export default function MissingDataSection() {
  const { activeProject, dispatch, state, t } = useStudyDesigner();
  if (!activeProject) return null;

  const data = activeProject.missingData;
  const readOnly = !state.editMode;
  const refs = activeProject.references;

  function update(changes: Partial<MissingDataData>) {
    dispatch({
      type: "UPDATE_SECTION",
      projectId: activeProject!.id,
      section: "missingData",
      data: { ...data, ...changes },
    });
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-foreground">{t("sd.missingData.title")}</h2>
        <p className="text-sm text-muted-foreground mt-1">{t("sd.missingData.desc")}</p>
      </div>
      <div className="rounded-lg border border-border bg-card p-6">
        <MarkdownEditor label={t("sd.missingData.contentLabel")} value={data.content} onChange={(v) => update({ content: v })} readOnly={readOnly} references={refs} minRows={8} />
      </div>
    </div>
  );
}
