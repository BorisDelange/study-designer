import { useUrlTab } from "@/hooks/use-url-tab";
import { useStudyDesigner } from "../context/StudyDesignerContext";
import { FormDynamicListSortable } from "../ui/FormField";
import { MarkdownEditor } from "../ui/MarkdownEditor";
import type { ObjectivesSection as ObjectivesData } from "@/lib/study-designer/types";
import { Target, ListChecks } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

const OBJECTIVE_TABS = ["primary", "secondary"] as const;

export default function ObjectivesSection() {
  const { activeProject, dispatch, state, t } = useStudyDesigner();
  const [tab, setTab] = useUrlTab({ key: `objectives:${activeProject?.id}`, tabs: OBJECTIVE_TABS, defaultTab: "primary" });
  if (!activeProject) return null;

  const data = activeProject.objectives;
  const readOnly = !state.editMode;
  const refs = activeProject.references;
  const secondaryCount = data.secondaryObjectives.filter((x) => x.trim()).length + data.secondaryEndpoints.filter((x) => x.trim()).length;

  function update(changes: Partial<ObjectivesData>) {
    dispatch({
      type: "UPDATE_SECTION",
      projectId: activeProject!.id,
      section: "objectives",
      data: { ...data, ...changes },
    });
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-foreground">{t("sd.objectives.title")}</h2>
        <p className="text-sm text-muted-foreground mt-1">{t("sd.objectives.desc")}</p>
      </div>
      {/* Two tabs rather than one long page: the primary objective and its endpoint
          are what a reader looks for first, the secondary ones come after. */}
      <Tabs value={tab} onValueChange={(v) => setTab(v as (typeof OBJECTIVE_TABS)[number])}>
        <TabsList className="w-full">
          <TabsTrigger value="primary" className="flex-1 gap-1.5">
            <Target size={14} />
            {t("sd.objectives.tabPrimary")}
          </TabsTrigger>
          <TabsTrigger value="secondary" className="flex-1 gap-1.5">
            <ListChecks size={14} />
            {t("sd.objectives.tabSecondary")}
            {secondaryCount > 0 && <Badge variant="secondary" className="px-1.5">{secondaryCount}</Badge>}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="primary">
          <div className="rounded-lg border border-border bg-card p-6 space-y-6">
            <MarkdownEditor label={t("sd.objectives.primaryObjective")} value={data.primaryObjective} onChange={(v) => update({ primaryObjective: v })} readOnly={readOnly} references={refs} minRows={5} />
            <MarkdownEditor label={t("sd.objectives.primaryEndpoint")} value={data.primaryEndpoint} onChange={(v) => update({ primaryEndpoint: v })} readOnly={readOnly} references={refs} minRows={5} />
          </div>
        </TabsContent>

        <TabsContent value="secondary">
          <div className="rounded-lg border border-border bg-card p-6 space-y-6">
            <FormDynamicListSortable label={t("sd.objectives.secondaryObjectives")} items={data.secondaryObjectives} onChange={(v) => update({ secondaryObjectives: v })} addLabel={t("sd.objectives.addObjective")} readOnly={readOnly} />
            <FormDynamicListSortable label={t("sd.objectives.secondaryEndpoints")} items={data.secondaryEndpoints} onChange={(v) => update({ secondaryEndpoints: v })} addLabel={t("sd.objectives.addEndpoint")} readOnly={readOnly} />
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
