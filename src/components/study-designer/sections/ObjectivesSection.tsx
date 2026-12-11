import { useUrlTab } from "@/hooks/use-url-tab";
import { useStudyDesigner } from "../context/StudyDesignerContext";
import { SectionHeader } from "../ui/SectionHeader";
import { FormDynamicListSortable } from "../ui/FormField";
import { MarkdownEditor } from "../ui/MarkdownEditor";
import type { ObjectivesSection as ObjectivesData } from "@/lib/study-designer/types";
import { Target, ListChecks, Flag, ListTodo } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";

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

  // Editing, the primary objective and endpoint share the rest of the page's height
  // (`fill` in BUILTIN_SECTIONS). The secondary tab is two lists, which grow with their items.
  const fill = !readOnly && tab === "primary";

  return (
    <div className={cn("space-y-6", fill && "flex flex-1 flex-col")}>
      <SectionHeader title={t("sd.objectives.title")} description={t("sd.objectives.desc")} />
      {/* Two tabs rather than one long page: the primary objective and its endpoint
          are what a reader looks for first, the secondary ones come after. */}
      <Tabs className={cn(fill && "flex-1")} value={tab} onValueChange={(v) => setTab(v as (typeof OBJECTIVE_TABS)[number])}>
        <TabsList>
          <TabsTrigger value="primary" className="gap-1.5 px-3">
            <Target size={14} />
            {t("sd.objectives.tabPrimary")}
          </TabsTrigger>
          <TabsTrigger value="secondary" className="gap-1.5 px-3">
            <ListChecks size={14} />
            {t("sd.objectives.tabSecondary")}
            {secondaryCount > 0 && <Badge variant="secondary" className="px-1.5">{secondaryCount}</Badge>}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="primary" className={cn(fill && "flex flex-1 flex-col")}>
          <div className={cn("rounded-lg border border-border bg-card p-6 space-y-6", fill && "flex flex-1 flex-col")}>
            <MarkdownEditor label={t("sd.objectives.primaryObjective")} icon={{ icon: Target, color: "text-violet-500" }} info={t("sd.objectives.primaryObjectiveInfo")} value={data.primaryObjective} onChange={(v) => update({ primaryObjective: v })} readOnly={readOnly} references={refs} fill={fill} minRows={5} />
            <MarkdownEditor label={t("sd.objectives.primaryEndpoint")} icon={{ icon: Flag, color: "text-amber-500" }} info={t("sd.objectives.primaryEndpointInfo")} value={data.primaryEndpoint} onChange={(v) => update({ primaryEndpoint: v })} readOnly={readOnly} references={refs} fill={fill} minRows={5} />
          </div>
        </TabsContent>

        <TabsContent value="secondary">
          <div className="rounded-lg border border-border bg-card p-6 space-y-6">
            <FormDynamicListSortable label={t("sd.objectives.secondaryObjectives")} icon={{ icon: ListChecks, color: "text-violet-500" }} info={t("sd.objectives.secondaryObjectivesInfo")} items={data.secondaryObjectives} onChange={(v) => update({ secondaryObjectives: v })} addLabel={t("sd.objectives.addObjective")} readOnly={readOnly} />
            <FormDynamicListSortable label={t("sd.objectives.secondaryEndpoints")} icon={{ icon: ListTodo, color: "text-amber-500" }} info={t("sd.objectives.secondaryEndpointsInfo")} items={data.secondaryEndpoints} onChange={(v) => update({ secondaryEndpoints: v })} addLabel={t("sd.objectives.addEndpoint")} readOnly={readOnly} />
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
