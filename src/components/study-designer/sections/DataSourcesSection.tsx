import { useStudyDesigner } from "../context/StudyDesignerContext";
import { SectionHeader } from "../ui/SectionHeader";
import { MarkdownEditor } from "../ui/MarkdownEditor";
import { FormSelect } from "../ui/FormField";
import type { DataSourcesSection as DataSourcesData } from "@/lib/study-designer/types";
import { cn } from "@/lib/utils";
import { Database, Network } from "lucide-react";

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

  // Editing, the description takes the rest of the page's height (`fill` in BUILTIN_SECTIONS).
  const fill = !readOnly;

  return (
    <div className={cn("space-y-6", fill && "flex flex-1 flex-col")}>
      <SectionHeader title={t("sd.dataSources.title")} description={t("sd.dataSources.desc")} />
      <div className={cn("rounded-lg border border-border bg-card p-6 space-y-6", fill && "flex flex-1 flex-col")}>
        <FormSelect
          label={t("sd.dataSources.studyDesign")}
          icon={{ icon: Network, color: "text-blue-500" }}
          info={t("sd.dataSources.studyDesignInfo")}
          value={data.studyDesign}
          onChange={(v) => update({ studyDesign: v as DataSourcesData["studyDesign"] })}
          options={studyDesignOptions}
          placeholder="—"
          readOnly={readOnly}
        />
        <MarkdownEditor label={t("sd.dataSources.description")} icon={{ icon: Database, color: "text-teal-500" }} info={t("sd.dataSources.descriptionInfo")} value={data.description} onChange={(v) => update({ description: v })} readOnly={readOnly} references={refs} fill={fill} minRows={8} />
      </div>
    </div>
  );
}
