import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useUrlTab } from "@/hooks/use-url-tab";
import { cn } from "@/lib/utils";
import { fieldsPage, localizedText, protocolTemplate } from "@/lib/study-designer/protocol-template";
import type { FieldValue, TemplateField } from "@/lib/study-designer/template-fields";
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

  return (
    <div className="space-y-6">
      <SectionHeader title={localizedText(page.label, locale) || page.id} description={localizedText(page.help, locale) || undefined} />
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
