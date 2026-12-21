import type { ReactNode } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useUrlTab } from "@/hooks/use-url-tab";
import { cn } from "@/lib/utils";
import { fieldsPage, localizedText, pageFields, pageWholeBlock, protocolFieldValues, protocolTemplate } from "@/lib/study-designer/protocol-template";
import { blockSpec, targetUpdate } from "@/lib/study-designer/template-builtins";
import { fieldsCompletion, listFills, type FieldValue, type TemplateField } from "@/lib/study-designer/template-fields";
import { useStudyDesigner } from "../context/StudyDesignerContext";
import { fallbackTexts, fieldHolderKey } from "@/lib/study-designer/protocol-texts";
import { PageHeaderContext, PageTabsContext, SectionHeader } from "../ui/SectionHeader";
import { TemplateFieldInput } from "../fields/TemplateFieldInput";
import { BlockView } from "../blocks/BlockView";
import { FIELD_GRID, fieldSpan } from "../fields/field-width";
import { LUCIDE_ICONS } from "../icons";

/**
 * A page of the protocol, as its template lays it out: its fields and the app's blocks, in
 * tabs when the template gives it tabs. A field of the template's own writes to
 * `protocol.fields[fieldId]` (one emptied is removed); a field tied to the protocol's data
 * writes where the app keeps it (`targetUpdate`). A page that is one of the app's tools alone
 * (the criteria, the variables…) lets the tool lay the page out, under the page's name.
 */
export default function FieldsSection({ pageId }: { pageId: string }) {
  const { activeProject, dispatch, state, t, locale } = useStudyDesigner();
  const template = activeProject ? protocolTemplate(activeProject) : undefined;
  const page = template ? fieldsPage(template, pageId) : undefined;
  const readOnly = !state.editMode;
  // A tab holding only what shows while editing (the calculator) is left out in reading.
  const visibleTabs = page?.tabs?.filter((tab) => !readOnly || tab.fields.some((f) => !(f.block && blockSpec(f.block).editOnly))) ?? [];
  const tabIds = visibleTabs.map((tab) => tab.id);
  const [tab, setTab] = useUrlTab({ key: `page:${activeProject?.id}:${pageId}`, tabs: tabIds, defaultTab: tabIds[0] ?? "" });
  if (!activeProject || !template || !page) return null;
  const project = activeProject;
  const title = localizedText(page.label, locale) || page.id;
  const help = localizedText(page.help, locale) || undefined;
  // The page's texts not written in this language show the other one's: the page names them.
  const fieldsHere = new Map(pageFields(page).map((f) => [fieldHolderKey(f), f]));
  const fallbackNames = [
    ...new Set(
      fallbackTexts(project, locale).flatMap(({ holder, labelKey }) => {
        const field = fieldsHere.get(holder);
        return field ? [labelKey ? t(labelKey) : localizedText(field.label, locale) || field.id] : [];
      }),
    ),
  ];
  const note = fallbackNames.length ? t("sd.texts.otherLanguage").replace("{fields}", fallbackNames.join(", ")) : undefined;

  const whole = pageWholeBlock(page);
  if (whole) {
    return (
      <PageHeaderContext.Provider value={{ title, description: help, note }}>
        <BlockView block={whole} locale={locale} field={pageFields(page)[0]} />
      </PageHeaderContext.Provider>
    );
  }

  const values = protocolFieldValues(template, project);

  function setValue(field: TemplateField, value: FieldValue | undefined) {
    if (field.target) {
      const { section, data } = targetUpdate(project, field.target, value);
      dispatch({ type: "UPDATE_SECTION", projectId: project.id, section, data });
      return;
    }
    const next = { ...(project.fields ?? {}) };
    if (value === undefined) delete next[field.id];
    else next[field.id] = value;
    dispatch({ type: "UPDATE_SECTION", projectId: project.id, section: "fields", data: next });
  }

  const input = (field: TemplateField, fill: boolean) => (
    <TemplateFieldInput field={field} raw={values[field.id]} onChange={(v) => setValue(field, v)} readOnly={readOnly} t={t} locale={locale} references={project.references} fill={fill} />
  );

  /**
   * A list of fields and blocks: fields in a card (a run of them shares one), blocks on their
   * own; each takes its share of a line (a quarter, a third, a half, the whole). Editing, a list of texts takes the page's height, its
   * long texts sharing it.
   */
  const body = (items: TemplateField[]) => {
    if (items.length === 0) return <div className="rounded-lg border border-border bg-card p-6 text-sm text-muted-foreground">{t("sd.fields.emptyPage")}</div>;
    if (!readOnly && listFills(items)) {
      return (
        <div className="flex flex-1 flex-col gap-6 rounded-lg border border-border bg-card p-6">
          {items.map((field) => (
            <div key={field.id} className={cn(field.type === "markdown" && "flex flex-1 flex-col")}>
              {input(field, field.type === "markdown")}
            </div>
          ))}
        </div>
      );
    }
    const runs: (TemplateField | TemplateField[])[] = [];
    for (const item of items) {
      const last = runs[runs.length - 1];
      if (item.type === "block") runs.push(item);
      else if (Array.isArray(last)) last.push(item);
      else runs.push([item]);
    }
    const width = (f: TemplateField) => fieldSpan(f);
    const cells: ReactNode[] = runs.map((run) =>
      Array.isArray(run) ? (
        <div key={run[0].id} className="rounded-lg border border-border bg-card p-6 sm:col-span-12">
          <div className={cn(FIELD_GRID, "gap-x-4 gap-y-6")}>
            {run.map((field) => (
              <div key={field.id} className={width(field)}>
                {input(field, false)}
              </div>
            ))}
          </div>
        </div>
      ) : (
        // Two blocks side by side share their row's height.
        <div key={run.id} className={cn(width(run), "[&>*]:h-full")}>
          <BlockView block={run.block!} label={localizedText(run.label, locale)} help={localizedText(run.help, locale)} locale={locale} field={run} />
        </div>
      ),
    );
    return (
      <PageHeaderContext.Provider value="hidden">
        <div className={cn(FIELD_GRID, "gap-3")}>{cells}</div>
      </PageHeaderContext.Provider>
    );
  };

  const completion = fieldsCompletion(pageFields(page), values);
  const current = visibleTabs.find((x) => x.id === tab);
  const pageFills = !readOnly && listFills(page.tabs ? (current?.fields ?? []) : (page.fields ?? []));
  // A block shows the tab where a tied field is (the calculator, after inserting into the text).
  const showTarget = (target: string) => {
    const holder = visibleTabs.find((x) => x.fields.some((f) => f.target === target));
    if (holder) setTab(holder.id);
  };

  return (
    <PageTabsContext.Provider value={{ showTarget }}>
      <div className={cn("space-y-6", pageFills && "flex flex-1 flex-col")}>
        <SectionHeader title={title} description={help} note={note} />
        {/* What is left to fill: for writing, so not in read mode. */}
        {!readOnly && (completion.required > 0 || completion.problems.length > 0) && (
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
        {page.tabs && visibleTabs.length > 0 ? (
          <Tabs value={tab} onValueChange={(v) => setTab(v)} className={cn(pageFills && "flex-1")}>
            <TabsList>
              {visibleTabs.map((x) => {
                const Icon = x.icon ? LUCIDE_ICONS[x.icon] : undefined;
                return (
                  <TabsTrigger key={x.id} value={x.id} className="gap-1.5 px-3">
                    {Icon && <Icon size={14} />}
                    {localizedText(x.label, locale) || x.id}
                  </TabsTrigger>
                );
              })}
            </TabsList>
            {visibleTabs.map((x) => (
              <TabsContent key={x.id} value={x.id} className={cn(pageFills && x.id === tab && "flex flex-1 flex-col")}>
                {body(x.fields)}
              </TabsContent>
            ))}
          </Tabs>
        ) : (
          body(page.fields ?? [])
        )}
      </div>
    </PageTabsContext.Provider>
  );
}
