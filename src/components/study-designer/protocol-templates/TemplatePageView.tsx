import { useMemo, useState } from "react";
import { GripVertical, Pencil, Plus } from "lucide-react";
import { DndContext, closestCenter, KeyboardSensor, PointerSensor, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useUrlTab } from "@/hooks/use-url-tab";
import { cn } from "@/lib/utils";
import { fieldsPage, localizedText, templateSection } from "@/lib/study-designer/protocol-template";
import { addTab, moveField, untaggedField } from "@/lib/study-designer/template-edit";
import { type FieldValue, type TemplateField } from "@/lib/study-designer/template-fields";
import { TemplateFieldInput } from "../fields/TemplateFieldInput";
import { FIELD_GRID, fieldSpan } from "../fields/field-width";
import { PageHeaderContext, SectionHeader } from "../ui/SectionHeader";
import { BlockView } from "../blocks/BlockView";
import { StudyDesignerPreviewProvider } from "../context/StudyDesignerContext";
import { createExampleProtocol } from "@/lib/study-designer/example-study";
import { BLOCKS, type BlockId } from "@/lib/study-designer/template-builtins";
import { LUCIDE_ICONS } from "../icons";
import { useWorkspace } from "./workspace-context";
import AddFieldDialog from "./AddFieldDialog";

/**
 * The page picked in an open template, drawn as a protocol will show it: its fields, filled
 * with values for the preview only, and the app's blocks, each a card naming what it holds.
 * Designing, a click selects a field, a block or a tab for the settings at the right, a handle
 * moves it, *+ Field* (a dialog: a field of a type, or one of the app's blocks and fields, its
 * preview and settings) and *+ Tab* add one.
 */
export default function TemplatePageView() {
  const ws = useWorkspace();
  const { template, pageId, t, locale } = ws;
  const page = fieldsPage(template, pageId);
  const nav = templateSection(template, pageId, t, locale);
  const tabIds = page?.tabs?.map((x) => x.id) ?? [];
  const [tab, setTab] = useUrlTab({ key: `template-page:${template.id}:${pageId}`, tabs: tabIds, defaultTab: tabIds[0] ?? "" });
  const [values, setValues] = useState<Record<string, FieldValue>>({});

  if (!nav || !page) return <p className="text-sm text-muted-foreground">{t("sd.ptpl.pageNotFound")}</p>;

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
                    className={cn("gap-1.5 px-3", ws.design && DESIGN_HOVER, ws.design && ws.selection?.kind === "tab" && ws.selection.id === x.id && DESIGN_SELECTED)}
                  >
                    {Icon && <Icon size={14} />}
                    {localizedText(x.label, locale) || x.id}
                  </TabsTrigger>
                );
              })}
            </TabsList>
            {ws.design && <AddTabButton onAdded={setTab} />}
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
              <AddTabButton onAdded={setTab} />
            </div>
          )}
          {body(null)}
        </>
      )}
    </div>
  );
}

/** *+ Tab*: a tab added to the page (a page without tabs gets two), opened and selected. */
function AddTabButton({ onAdded }: { onAdded: (id: string) => void }) {
  const ws = useWorkspace();
  const { template, pageId, t } = ws;
  return (
    <Button
      variant="ghost"
      size="sm"
      className="gap-1 text-xs text-muted-foreground"
      onClick={() => {
        const { template: next, id } = addTab(template, pageId, { [ws.lang]: t("sd.ptpl.newTab") }, { [ws.lang]: t("sd.ptpl.firstTab") });
        ws.change(next);
        onAdded(id);
        ws.select({ kind: "tab", page: pageId, id });
      }}
    >
      <Plus size={14} />
      {t("sd.ptpl.addTab")}
    </Button>
  );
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
      // Wider than the title but not taller than its own room: its outline stays off the tabs below.
      className={cn("group/header relative -mx-2 cursor-pointer px-2 py-1.5", DESIGN_HOVER)}
    >
      {header}
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={ws.t("sd.ptpl.editPageNamed").replace("{name}", title)}
            onClick={edit}
            className="absolute top-2 right-2 text-muted-foreground opacity-0 group-hover/header:opacity-100 focus-visible:opacity-100"
          >
            <Pencil size={14} />
          </Button>
        </TooltipTrigger>
        <TooltipContent>{ws.t("sd.ptpl.editPageTitle")}</TooltipContent>
      </Tooltip>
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
          <div className={cn(FIELD_GRID, "gap-x-4 gap-y-4")}>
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
  // In the preview, nothing is selected: the page shows as a protocol will.
  const selected = ws.design && ws.selection?.kind === "field" && ws.selection.id === field.id;
  // Designing, a field of the template's own with no export tag is outlined in orange: no export writes it.
  const untagged = ws.design && untaggedField(field);
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={cn(
        "group/field relative rounded-md",
        fieldSpan(field),
        ws.design && cn("-m-2 cursor-pointer p-2", DESIGN_HOVER),
        selected && DESIGN_SELECTED,
        untagged && "outline-1 outline-offset-0 outline-amber-500 outline-dashed",
        isDragging && "z-10 opacity-80",
      )}
      // Selected by a click, or by the keyboard when focus enters it (its handle, its control).
      onClickCapture={() => ws.design && ws.select({ kind: "field", id: field.id })}
      onFocusCapture={() => ws.design && !selected && ws.select({ kind: "field", id: field.id })}
      data-testid="template-field"
      data-untagged={untagged || undefined}
      data-selected={selected || undefined}
    >
      {untagged && (
        <span className="absolute -top-2 right-3 z-10 rounded-full border border-amber-500/50 bg-background px-2 text-[10px] leading-4 text-amber-700 dark:text-amber-400" title={ws.t("sd.ptpl.noTagYet")}>
          {ws.t("sd.ptpl.noTagChip")}
        </span>
      )}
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

/** *+ Field*: opens the dialog that shows every kind of field, its preview and its settings. */
function AddFieldMenu({ tabId }: { tabId: string | null }) {
  const { t } = useWorkspace();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="outline" size="sm" className="mt-2 gap-1" onClick={() => setOpen(true)}>
        <Plus size={14} />
        {t("sd.ptpl.addField")}
      </Button>
      <AddFieldDialog open={open} onOpenChange={setOpen} tabId={tabId} />
    </>
  );
}

/** Blocks that take their page's height, given one in the editor. */
const PREVIEW_HEIGHT: Partial<Record<BlockId, string>> = { scripts: "flex h-[36rem] flex-col" };

/** The tallest a block's preview is: past it, it scrolls inside, so that a long block (a data model) keeps the page short. */
const PREVIEW_MAX = "max-h-[min(36rem,70vh)] overflow-y-auto overscroll-contain";

/**
 * One of the app's blocks in the editor: the block itself as a protocol shows it, read only,
 * drawn with the example study (`StudyDesignerPreviewProvider`, in memory), marked as the app's.
 * The preview is inert: its content is the protocol's, the template only places it.
 */
export function BlockPreview({ field }: { field: TemplateField }) {
  const ws = useWorkspace();
  const spec = BLOCKS[field.block!];
  const example = useMemo(() => createExampleProtocol(), []);
  const name = localizedText(field.label, ws.locale) || ws.t(`sd.block.${field.block}`);
  return (
    <div className="relative rounded-lg" data-testid="block-preview" title={`${name} · ${ws.t("sd.ptpl.blockPreviewNote")}`}>
      <span className="absolute -top-2 right-3 z-10 rounded-full border border-border bg-background px-2 text-[10px] leading-4 text-muted-foreground">{ws.t("sd.ptpl.appBlockChip")}</span>
      {/* A block that fills its page (the scripts' editor) is given a page's height; one shown
          while editing only (the calculator) is drawn as when editing. */}
      {/* The scroll is the frame's, outside the inert block: the wheel reaches it through the block. */}
      <div className={cn("rounded-lg", !PREVIEW_HEIGHT[field.block!] && PREVIEW_MAX)} data-testid="block-preview-frame">
        <div inert className={cn("pointer-events-none select-none", PREVIEW_HEIGHT[field.block!])}>
          <StudyDesignerPreviewProvider protocol={example} t={ws.t} locale={ws.locale} editMode={"editOnly" in spec && spec.editOnly}>
            <PageHeaderContext.Provider value="hidden">
              <BlockView block={field.block!} label={localizedText(field.label, ws.locale)} help={localizedText(field.help, ws.locale)} locale={ws.locale} field={field} />
            </PageHeaderContext.Provider>
          </StudyDesignerPreviewProvider>
        </div>
      </div>
    </div>
  );
}
