import { useStudyDesigner } from "../context/StudyDesignerContext";
import { SectionHeader } from "../ui/SectionHeader";
import { MarkdownEditor } from "../ui/MarkdownEditor";
import { FormSelect } from "../ui/FormField";
import type { DataSourcesSection as DataSourcesData } from "@/lib/study-designer/types";

export default function DataSourcesSection() {
  const { activeProject, dispatch, state, t } = useStudyDesigner();
  if (!activeProject) return null;

  const data = activeProject.dataSources;
  const readOnly = !state.editMode;
  const refs = activeProject.references;

  function update(changes: Partial<DataSourcesData>) {
    dispatch({
      type: "UPDATE_SECTION",
      projectId: activeProject!.id,
      section: "dataSources",
      data: { ...data, ...changes },
    });
  }

  const studyDesignOptions = [
    { value: "monocentric", label: t("sd.dataSources.monocentric") },
    { value: "multicentric", label: t("sd.dataSources.multicentric") },
  ];

  return (
    <div className="space-y-6">
      <SectionHeader title={t("sd.dataSources.title")} description={t("sd.dataSources.desc")} />
      <div className="rounded-lg border border-border bg-card p-6 space-y-4">
        <FormSelect
          label={t("sd.dataSources.studyDesign")}
          info={t("sd.dataSources.studyDesignInfo")}
          value={data.studyDesign}
          onChange={(v) => update({ studyDesign: v as DataSourcesData["studyDesign"] })}
          options={studyDesignOptions}
          placeholder="—"
          readOnly={readOnly}
        />
        <MarkdownEditor label={t("sd.dataSources.description")} info={t("sd.dataSources.descriptionInfo")} value={data.description} onChange={(v) => update({ description: v })} readOnly={readOnly} references={refs} minRows={8} />
      </div>
    </div>
  );
}
