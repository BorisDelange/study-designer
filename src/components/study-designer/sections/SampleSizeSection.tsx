import { useStudyDesigner } from "../context/StudyDesignerContext";
import { SectionHeader } from "../ui/SectionHeader";
import { MarkdownEditor } from "../ui/MarkdownEditor";
import type { SampleSizeSection as SampleSizeData } from "@/lib/study-designer/types";
import { SampleSizeCalculator } from "./sample-size/SampleSizeCalculator";

export default function SampleSizeSection() {
  const { activeProject, dispatch, state, t } = useStudyDesigner();
  if (!activeProject) return null;

  const data = activeProject.sampleSize;
  const readOnly = !state.editMode;
  const refs = activeProject.references;

  function update(changes: Partial<SampleSizeData>) {
    dispatch({
      type: "UPDATE_SECTION",
      projectId: activeProject!.id,
      section: "sampleSize",
      data: { ...data, ...changes },
    });
  }

  function handleInsert(markdown: string) {
    update({ content: data.content ? data.content + "\n\n" + markdown : markdown });
  }

  return (
    <div className="space-y-6">
      <SectionHeader title={t("sd.sampleSize.title")} description={t("sd.sampleSize.desc")} />

      <div className="rounded-lg border border-border bg-card p-6">
        <MarkdownEditor hideLabel label={t("sd.sampleSize.contentLabel")} value={data.content} onChange={(v) => update({ content: v })} readOnly={readOnly} references={refs} minRows={8} />
      </div>

      {!readOnly && <SampleSizeCalculator t={t} onInsert={handleInsert} />}
    </div>
  );
}
