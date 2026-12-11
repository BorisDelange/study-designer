import { Calculator, FileText } from "lucide-react";
import { useUrlTab } from "@/hooks/use-url-tab";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useStudyDesigner } from "../context/StudyDesignerContext";
import { SectionHeader } from "../ui/SectionHeader";
import { MarkdownEditor } from "../ui/MarkdownEditor";
import type { SampleSizeSection as SampleSizeData } from "@/lib/study-designer/types";
import { SampleSizeCalculator } from "./sample-size/SampleSizeCalculator";

const SAMPLE_SIZE_TABS = ["text", "calculator"] as const;

/**
 * The justification text and, while editing, the calculator, in two tabs rather than one
 * under the other. Inserting a result goes back to the text, where it landed.
 */
export default function SampleSizeSection() {
  const { activeProject, dispatch, state, t } = useStudyDesigner();
  const [tab, setTab] = useUrlTab({ key: `sample-size:${activeProject?.id}`, tabs: SAMPLE_SIZE_TABS, defaultTab: "text" });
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
    setTab("text");
  }

  const text = (
    <div className="rounded-lg border border-border bg-card p-6">
      <MarkdownEditor hideLabel label={t("sd.sampleSize.contentLabel")} value={data.content} onChange={(v) => update({ content: v })} readOnly={readOnly} references={refs} minRows={8} />
    </div>
  );

  return (
    <div className="space-y-6">
      <SectionHeader title={t("sd.sampleSize.title")} description={t("sd.sampleSize.desc")} />
      {readOnly ? (
        text
      ) : (
        <Tabs value={tab} onValueChange={(v) => setTab(v as (typeof SAMPLE_SIZE_TABS)[number])}>
          <TabsList>
            <TabsTrigger value="text" className="gap-1.5 px-3">
              <FileText size={14} />
              {t("sd.sampleSize.tabText")}
            </TabsTrigger>
            <TabsTrigger value="calculator" className="gap-1.5 px-3">
              <Calculator size={14} />
              {t("sd.sampleSize.calculator")}
            </TabsTrigger>
          </TabsList>
          <TabsContent value="text">{text}</TabsContent>
          <TabsContent value="calculator">
            <SampleSizeCalculator t={t} onInsert={handleInsert} />
          </TabsContent>
        </Tabs>
      )}
    </div>
  );
}
