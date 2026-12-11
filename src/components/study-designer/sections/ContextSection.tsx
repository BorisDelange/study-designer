import { useStudyDesigner } from "../context/StudyDesignerContext";
import { SectionHeader } from "../ui/SectionHeader";
import { MarkdownEditor } from "../ui/MarkdownEditor";
import { cn } from "@/lib/utils";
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

  // Editing, the text takes the full height of the page (`fill` in BUILTIN_SECTIONS).
  const fill = !readOnly;

  return (
    <div className={cn("space-y-6", fill && "flex flex-1 flex-col")}>
      <SectionHeader title={t("sd.context.title")} description={t("sd.context.desc")} />
      <div className={cn("rounded-lg border border-border bg-card p-6", fill && "flex flex-1 flex-col")}>
        <MarkdownEditor hideLabel label={t("sd.context.title")} value={data.content} onChange={(v) => update({ content: v })} readOnly={readOnly} references={refs} fill={fill} minRows={8} />
      </div>
    </div>
  );
}
