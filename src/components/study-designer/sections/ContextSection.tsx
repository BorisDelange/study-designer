import { useStudyDesigner } from "../context/StudyDesignerContext";
import { MarkdownEditor } from "../ui/MarkdownEditor";
import type { ContextSection as ContextData } from "@/lib/study-designer/types";

export default function ContextSection() {
  const { activeProject, dispatch, state, t } = useStudyDesigner();
  if (!activeProject) return null;

  const data = activeProject.context;
  const readOnly = !state.editMode;
  const refs = activeProject.references;

  function update(changes: Partial<ContextData>) {
    dispatch({
      type: "UPDATE_SECTION",
      projectId: activeProject!.id,
      section: "context",
      data: { ...data, ...changes },
    });
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-foreground">{t("sd.context.title")}</h2>
        <p className="text-sm text-muted-foreground mt-1">{t("sd.context.desc")}</p>
      </div>
      <div className="rounded-lg border border-border bg-card p-6 space-y-4">
        <MarkdownEditor label={t("sd.context.title")} value={data.content} onChange={(v) => update({ content: v })} readOnly={readOnly} references={refs} minRows={8} />
      </div>
    </div>
  );
}
