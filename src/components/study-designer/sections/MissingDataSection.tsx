import { useStudyDesigner } from "../context/StudyDesignerContext";
import { SectionHeader } from "../ui/SectionHeader";
import { MarkdownEditor } from "../ui/MarkdownEditor";
import { cn } from "@/lib/utils";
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

  // Editing, the text takes the full height of the page (`fill` in BUILTIN_SECTIONS).
  const fill = !readOnly;

  return (
    <div className={cn("space-y-6", fill && "flex flex-1 flex-col")}>
      <SectionHeader title={t("sd.missingData.title")} description={t("sd.missingData.desc")} />
      <div className={cn("rounded-lg border border-border bg-card p-6", fill && "flex flex-1 flex-col")}>
        <MarkdownEditor hideLabel label={t("sd.missingData.contentLabel")} value={data.content} onChange={(v) => update({ content: v })} readOnly={readOnly} references={refs} fill={fill} minRows={8} />
      </div>
    </div>
  );
}
