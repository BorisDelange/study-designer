import { useStudyDesigner } from "../context/StudyDesignerContext";
import { SectionHeader } from "../ui/SectionHeader";
import { MarkdownEditor } from "../ui/MarkdownEditor";
import { cn } from "@/lib/utils";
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

  // Editing, the text takes the full height of the page (`fill` in BUILTIN_SECTIONS).
  const fill = !readOnly;

  return (
    <div className={cn("space-y-6", fill && "flex flex-1 flex-col")}>
      <SectionHeader title={t("sd.regulatory.title")} description={t("sd.regulatory.desc")} />
      <div className={cn("rounded-lg border border-border bg-card p-6", fill && "flex flex-1 flex-col")}>
        <MarkdownEditor hideLabel label={t("sd.regulatory.regulatoryProcedures")} value={data.regulatoryProcedures} onChange={(v) => update({ regulatoryProcedures: v })} readOnly={readOnly} references={refs} fill={fill} />
      </div>
    </div>
  );
}
