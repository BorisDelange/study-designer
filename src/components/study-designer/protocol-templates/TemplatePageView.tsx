import { useState } from "react";
import { GripVertical, Link2, Pencil, Plus } from "lucide-react";
import { DndContext, closestCenter, KeyboardSensor, PointerSensor, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useUrlTab } from "@/hooks/use-url-tab";
import { cn } from "@/lib/utils";
import { fieldsPage, localizedText, templateSection } from "@/lib/study-designer/protocol-template";
import { addAppItem, addField, addTab, moveField, unusedAppItems } from "@/lib/study-designer/template-edit";
import { blockSpec } from "@/lib/study-designer/template-builtins";
import { FIELD_TYPES, type FieldValue, type FieldType, type TemplateField } from "@/lib/study-designer/template-fields";
import { TemplateFieldInput } from "../fields/TemplateFieldInput";
import { SectionHeader } from "../ui/SectionHeader";
import { LUCIDE_ICONS } from "../icons";
import { useWorkspace } from "./workspace-context";

/**
 * The page picked in an open template, drawn as a protocol will show it: its fields, filled
 * with values for the preview only, and the app's blocks, each a card naming what it holds.
 * Designing, a click selects a field, a block or a tab for the settings at the right, a handle
 * moves it, *+ Field* (a field, or one of the app's blocks and fields) and *+ Tab* add one.
 */
export default function TemplatePageView() {
  const ws = useWorkspace();
  const { template, pageId, t, locale } = ws;
  const page = fieldsPage(template, pageId);
  const nav = templateSection(template, pageId, t, locale);
  const tabIds = page?.tabs?.map((x) => x.id) ?? [];
  const [tab, setTab] = useUrlTab({ key: `template-page:${template.id}:${pageId}`, tabs: tabIds, defaultTab: tabIds[0] ?? "" });
  const [values, setValues] = useState<Record<string, FieldValue>>({});

  if (!nav) return <p className="text-sm text-muted-foreground">{t("sd.ptpl.pageNotFound")}</p>;

  if (!page) return <p className="text-sm text-muted-foreground">{t("sd.ptpl.pageNotFound")}</p>;

  const lists: { tabId: string | null; fields: TemplateField[] }[] = page.tabs ? page.tabs.map((x) => ({ tabId: x.id, fields: x.fields })) : [{ tabId: null, fields: page.fields ?? [] }];
  const fieldsOf = (tabId: string | null) => lists.find((l) => l.tabId === tabId)?.fields ?? [];

  const body = (tabId: string | null) => <FieldList tabId={tabId} fields={fieldsOf(tabId)} values={values} setValue={(id, v) => setValues((m) => { const next = { ...m }; if (v === undefined) delete next[id]; else next[id] = v; return next; })} />;

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <PageHeader title={nav.label} help={nav.help} />
      {page.tabs && page.tabs.length > 0 ? (
        <Tabs value={tab} onValueChange={setTab}>
          <div className="flex items-center justify-center gap-2">
            <TabsList>
              {page.tabs.map((x) => {
                const Icon = x.icon ? LUCIDE_ICONS[x.icon] : undefined;
                return (
                  <TabsTrigger
                    key={x.id}
                    value={x.id}
                    onClick={() => ws.design && ws.select({ kind: "tab", page: pageId, id: x.id })}
                    className={cn("gap-1.5 px-3", ws.design && DESIGN_HOVER, ws.selection?.kind === "tab" && ws.selection.id === x.id && DESIGN_SELECTED)}
                  >
                    {Icon && <Icon size={14} />}
                    {localizedText(x.label, locale) || x.id}
                  </TabsTrigger>
                );
              })}
            </TabsList>
            {ws.design && <AddTabButton />}
          </div>
          {page.tabs.map((x) => (
            <TabsContent key={x.id} value={x.id}>
              {body(x.id)}
            </TabsContent>
          ))}
        </Tabs>
      ) : (
        <>
          {ws.design && (
            <div className="flex justify-center">
              <AddTabButton />
            </div>
          )}
          {body(null)}
        </>
      )}
    </div>
  );

  function AddTabButton() {
    return (
      <Button
        variant="ghost"
        size="sm"
        className="gap-1 text-xs text-muted-foreground"
        onClick={() => {
          const { template: next, id } = addTab(template, pageId, { [ws.lang]: t("sd.ptpl.newTab") }, { [ws.lang]: t("sd.ptpl.firstTab") });
          ws.change(next);
          setTab(id);
          ws.select({ kind: "tab", page: pageId, id });
        }}
      >
        <Plus size={14} />
        {t("sd.ptpl.addTab")}
      </Button>
    );
  }
}

/** Designing, what can be configured glows under the pointer; a click opens its settings at the right. */
const DESIGN_HOVER = "rounded-md transition-shadow hover:bg-blue-500/[0.04] hover:shadow-[0_0_0_1px_rgb(59_130_246/0.45),0_0_14px_rgb(59_130_246/0.3)]";
const DESIGN_SELECTED = "bg-blue-500/[0.06] shadow-[0_0_0_2px_rgb(59_130_246/0.9)] hover:shadow-[0_0_0_2px_rgb(59_130_246/0.9),0_0_14px_rgb(59_130_246/0.3)]";

/** The page's title and help; designing, a click on it (or its pencil) edits the page in its dialog. */
function PageHeader({ title, help }: { title: string; help?: string }) {
  const ws = useWorkspace();
  const header = <SectionHeader title={title} description={help || undefined} />;
  if (!ws.design) return header;
  const edit = () => ws.openDialog({ kind: "edit-page", id: ws.pageId });
  return (
    <div
      // The info button inside keeps its own click.
      onClick={(e) => !(e.target as HTMLElement).closest("button") && edit()}
      className={cn("group/header relative -m-2 cursor-pointer p-2", DESIGN_HOVER)}
    >
      {header}
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label={ws.t("sd.ptpl.editPageNamed").replace("{name}", title)}
        title={ws.t("sd.ptpl.editPageTitle")}
        onClick={edit}
        className="absolute top-2 right-2 text-muted-foreground opacity-0 group-hover/header:opacity-100 focus-visible:opacity-100"
      >
        <Pencil size={14} />
      </Button>
    </div>
  );
}

function FieldList({ tabId, fields, values, setValue }: { tabId: string | null; fields: TemplateField[]; values: Record<string, FieldValue>; setValue: (id: string, v: FieldValue | undefined) => void }) {
  const ws = useWorkspace();
  const { template, pageId, t, locale } = ws;
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }));

  const onDragEnd = (e: DragEndEvent) => {
    if (!e.over || e.active.id === e.over.id) return;
    const to = fields.findIndex((f) => f.id === e.over!.id);
    ws.change(moveField(template, String(e.active.id), pageId, tabId, to));
  };

  return (
    <div className="space-y-3 rounded-lg border border-border bg-card p-6">
      {fields.length === 0 && <p className="text-sm text-muted-foreground">{ws.design ? t("sd.ptpl.noFieldYet") : t("sd.fields.emptyPage")}</p>}
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        <SortableContext items={fields.map((f) => f.id)} strategy={verticalListSortingStrategy}>
          <div className="grid grid-cols-1 gap-x-4 gap-y-4 sm:grid-cols-2">
            {fields.map((field) => (
              <SortableField key={field.id} field={field}>
                {field.block ? (
                  <BlockPreview field={field} />
                ) : (
                  <TemplateFieldInput field={field} raw={values[field.id]} onChange={(v) => setValue(field.id, v)} readOnly={false} t={t} locale={locale} />
                )}
              </SortableField>
            ))}
          </div>
        </SortableContext>
      </DndContext>
      {ws.design && <AddFieldMenu tabId={tabId} />}
    </div>
  );
}

function SortableField({ field, children }: { field: TemplateField; children: React.ReactNode }) {
  const ws = useWorkspace();
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: field.id, disabled: !ws.design });
  const selected = ws.selection?.kind === "field" && ws.selection.id === field.id;
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn(
        "group/field relative rounded-md",
        field.width !== "half" && "sm:col-span-2",
        ws.design && cn("-m-2 cursor-pointer p-2", DESIGN_HOVER),
        selected && DESIGN_SELECTED,
        isDragging && "z-10 opacity-80",
      )}
      onClickCapture={() => ws.design && ws.select({ kind: "field", id: field.id })}
      data-testid="template-field"
    >
      {ws.design && (
        <span
          {...attributes}
          {...listeners}
          aria-label={ws.t("sd.ptpl.dragField").replace("{name}", localizedText(field.label, ws.locale) || field.id)}
          className="absolute top-2 -left-5 flex size-5 cursor-grab items-center justify-center rounded text-muted-foreground opacity-0 group-hover/field:opacity-100 focus-visible:opacity-100"
        >
          <GripVertical size={12} />
        </span>
      )}
      {children}
    </div>
  );
}

/** *+ Field*: a field of one of the types, or one of the app's blocks or fields the template does not hold yet, added at the end of the list. */
function AddFieldMenu({ tabId }: { tabId: string | null }) {
  const ws = useWorkspace();
  const { t, locale } = ws;
  const add = (type: FieldType) => {
    const { template: next, id } = addField(ws.template, ws.pageId, tabId, type, { [ws.lang]: t(`sd.ptpl.fieldType.${type}`) }, { option: { [ws.lang]: t("sd.ptpl.option") }, column: { [ws.lang]: t("sd.ptpl.column") } });
    ws.change(next);
    ws.select({ kind: "field", id });
  };
  const app = unusedAppItems(ws.template);
  const addApp = (item: TemplateField) => {
    const added = addAppItem(ws.template, ws.pageId, tabId, item.block ? { block: item.block } : { target: item.target! });
    if (!added) return;
    ws.change(added.template);
    ws.select({ kind: "field", id: added.id });
  };
  const blocks = app.filter((f) => f.block);
  const tied = app.filter((f) => f.target);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="sm" className="mt-2 gap-1">
          <Plus size={14} />
          {t("sd.ptpl.addField")}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="max-h-96 overflow-y-auto">
        {FIELD_TYPES.map((type) => (
          <DropdownMenuItem key={type} onClick={() => add(type)}>
            {t(`sd.ptpl.fieldType.${type}`)}
          </DropdownMenuItem>
        ))}
        {tied.length > 0 && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuLabel className="text-xs text-muted-foreground">{t("sd.ptpl.appFields")}</DropdownMenuLabel>
            {tied.map((f) => (
              <DropdownMenuItem key={f.target} onClick={() => addApp(f)}>
                <Link2 size={14} />
                {localizedText(f.label, locale)}
              </DropdownMenuItem>
            ))}
          </>
        )}
        {blocks.length > 0 && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuLabel className="text-xs text-muted-foreground">{t("sd.ptpl.appBlocks")}</DropdownMenuLabel>
            {blocks.map((f) => {
              const Icon = LUCIDE_ICONS[blockSpec(f.block!).icon];
              return (
                <DropdownMenuItem key={f.block} onClick={() => addApp(f)}>
                  {Icon && <Icon size={14} />}
                  {t(`sd.block.${f.block}`)}
                </DropdownMenuItem>
              );
            })}
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/**
 * One of the app's blocks in the editor: its name and what it holds. Its content is the
 * app's, drawn with the protocol's data; the template places it.
 */
function BlockPreview({ field }: { field: TemplateField }) {
  const ws = useWorkspace();
  const spec = blockSpec(field.block!);
  const Icon = LUCIDE_ICONS[spec.icon];
  const nav = templateSection(ws.template, ws.pageId, ws.t, ws.locale);
  return (
    <div className="flex items-start gap-3 rounded-lg border border-dashed border-border bg-muted/30 p-4">
      {Icon && (
        <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-md bg-background", nav?.hue.text)}>
          <Icon size={18} />
        </span>
      )}
      <div className="min-w-0 space-y-0.5 text-sm">
        <p className="font-medium text-foreground">{localizedText(field.label, ws.locale) || ws.t(`sd.block.${field.block}`)}</p>
        <p className="text-xs text-muted-foreground">{ws.t(`sd.block.${field.block}.desc`)}</p>
      </div>
    </div>
  );
}
