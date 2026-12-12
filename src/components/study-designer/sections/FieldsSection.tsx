import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useUrlTab } from "@/hooks/use-url-tab";
import { cn } from "@/lib/utils";
import { fieldsPage, localizedText, pageFields, protocolTemplate } from "@/lib/study-designer/protocol-template";
import { fieldsCompletion, type FieldValue, type TemplateField } from "@/lib/study-designer/template-fields";
import { useStudyDesigner } from "../context/StudyDesignerContext";
import { SectionHeader } from "../ui/SectionHeader";
import { TemplateFieldInput } from "../fields/TemplateFieldInput";
import { LUCIDE_ICONS } from "../icons";

/**
 * A page of the protocol's template's own, made of fields: in tabs when the template gives
 * it tabs. A value is written to `protocol.fields[fieldId]`; one emptied is removed.
 */
export default function FieldsSection({ pageId }: { pageId: string }) {
  const { activeProject, dispatch, state, t, locale } = useStudyDesigner();
  const page = activeProject ? fieldsPage(protocolTemplate(activeProject), pageId) : undefined;
  const tabIds = page?.tabs?.map((tab) => tab.id) ?? [];
  const [tab, setTab] = useUrlTab({ key: `page:${activeProject?.id}:${pageId}`, tabs: tabIds, defaultTab: tabIds[0] ?? "" });
  if (!activeProject || !page) return null;
  const project = activeProject;
  const readOnly = !state.editMode;

  function setValue(fieldId: string, value: FieldValue | undefined) {
    const next = { ...(project.fields ?? {}) };
    if (value === undefined) delete next[fieldId];
    else next[fieldId] = value;
    dispatch({ type: "UPDATE_SECTION", projectId: project.id, section: "fields", data: next });
  }

  const grid = (fields: TemplateField[]) =>
    fields.length === 0 ? (
      <p className="text-sm text-muted-foreground">{t("sd.fields.emptyPage")}</p>
    ) : (
      <div className="grid grid-cols-1 gap-x-4 gap-y-6 sm:grid-cols-2">
        {fields.map((field) => (
          <div key={field.id} className={cn(field.width !== "half" && "sm:col-span-2")}>
            <TemplateFieldInput
              field={field}
              raw={project.fields?.[field.id]}
              onChange={(v) => setValue(field.id, v)}
              readOnly={readOnly}
              t={t}
              locale={locale}
              references={project.references}
            />
          </div>
        ))}
      </div>
    );

  const card = (fields: TemplateField[]) => <div className="rounded-lg border border-border bg-card p-6">{grid(fields)}</div>;
  const completion = fieldsCompletion(pageFields(page), project.fields);

  return (
    <div className="space-y-6">
      <SectionHeader title={localizedText(page.label, locale) || page.id} description={localizedText(page.help, locale) || undefined} />
      {(completion.required > 0 || completion.problems.length > 0) && (
        <div
          role="status"
          className={cn(
            "flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border px-4 py-2 text-xs",
            completion.problems.length ? "border-amber-500/40 bg-amber-500/5 text-amber-800 dark:text-amber-300" : "border-emerald-500/40 bg-emerald-500/5 text-emerald-800 dark:text-emerald-300",
          )}
        >
          {completion.required > 0 && <span className="font-medium">{t("sd.fields.requiredFilled").replace("{filled}", String(completion.filled)).replace("{required}", String(completion.required))}</span>}
          {completion.problems.length > 0 && (
            <span>
              {t("sd.fields.toReview")}{" "}
              {completion.problems.map(({ field, problems }) => `${localizedText(field.label, locale) || field.id} (${problems.map((p) => t(`sd.fields.problem.${p}`)).join(", ")})`).join(" · ")}
            </span>
          )}
        </div>
      )}
      {page.tabs && page.tabs.length > 0 ? (
        <Tabs value={tab} onValueChange={(v) => setTab(v)}>
          <TabsList>
            {page.tabs.map((x) => {
              const Icon = x.icon ? LUCIDE_ICONS[x.icon] : undefined;
              return (
                <TabsTrigger key={x.id} value={x.id} className="gap-1.5 px-3">
                  {Icon && <Icon size={14} />}
                  {localizedText(x.label, locale) || x.id}
                </TabsTrigger>
              );
            })}
          </TabsList>
          {page.tabs.map((x) => (
            <TabsContent key={x.id} value={x.id}>
              {card(x.fields)}
            </TabsContent>
          ))}
        </Tabs>
      ) : (
        card(page.fields ?? [])
      )}
    </div>
  );
}
