import { useEffect, useId, useState } from "react";
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, MousePointerClick, Trash2, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { blockSpec, BUDGET_BLOCK, EXPORT_BLOCK } from "@/lib/study-designer/template-builtins";
import { defaultBudgetConfig, flatSections } from "@/lib/study-designer/budget";
import BudgetSettingsDialog from "../budget/BudgetSettingsDialog";
import { useResizableSidebar, RESIZE_HANDLE_ACTIVE, RESIZE_HANDLE_CLASS } from "@/hooks/use-resizable-sidebar";
import { fieldsPage, localizedText, TEMPLATE_PAGE_ICONS } from "@/lib/study-designer/protocol-template";
import { canRemoveTab, findField, moveField, moveTab, newField, removeField, removeTab, updateField, updateTab } from "@/lib/study-designer/template-edit";
import { FIELD_ID, type FieldType, type TemplateField } from "@/lib/study-designer/template-fields";
import { FieldLabel } from "../ui/FormField";
import { useConfirmDelete } from "../ui/useConfirmDelete";
import { LUCIDE_ICONS } from "../icons";
import { FieldForm, TagSetting, TextSetting, WidthSetting } from "./FieldForm";
import { useWorkspace } from "./workspace-context";

/**
 * The settings of the page's element selected, at the right in design mode: a tab's name and
 * icon, a field's type, texts, limits and choices. Texts are written in the page's language.
 * Always there while a page is designed (a page and a group are edited in their dialog, from
 * the sidebar); its width is dragged from its left edge and remembered.
 */
export default function TemplateSettingsPanel() {
  const ws = useWorkspace();
  const { selection, t } = ws;
  const { confirmDelete, dialog } = useConfirmDelete(t);
  const { width, handleProps, resizing } = useResizableSidebar({ defaultWidth: 320, minWidth: 260, maxWidth: 640, storageKey: SETTINGS_WIDTH_KEY, anchor: "right" });
  return (
    <aside aria-label={t("sd.ptpl.settings")} style={{ width }} className="relative shrink-0 border-l border-border bg-card/40">
      <div {...handleProps} role="separator" aria-orientation="vertical" aria-label={t("sd.ptpl.resizeSettings")} className={cn(RESIZE_HANDLE_CLASS, "left-0", resizing && RESIZE_HANDLE_ACTIVE)} />
      <div className="h-full overflow-y-auto p-4">
        {selection ? (
          <>
            <h2 className="mb-3 text-sm font-semibold text-foreground">{t(`sd.ptpl.settings.${selection.kind === "field" && findField(ws.template, selection.id)?.field.block ? "block" : selection.kind}`)}</h2>
            <div className="space-y-4">
              {selection.kind === "tab" && <TabSettings page={selection.page} id={selection.id} confirmDelete={confirmDelete} />}
              {selection.kind === "field" && <FieldSettings id={selection.id} confirmDelete={confirmDelete} />}
            </div>
          </>
        ) : (
          <div className="flex h-full flex-col items-center justify-center gap-2 px-4 text-center text-sm text-muted-foreground">
            <MousePointerClick size={20} aria-hidden />
            <p>{t("sd.ptpl.selectElement")}</p>
          </div>
        )}
      </div>
      {dialog}
    </aside>
  );
}

/** Where the settings panel's width is remembered. */
const SETTINGS_WIDTH_KEY = "linkr-sd-template-settings-width";

type ConfirmDelete = (name: string, run: () => void) => void;

/** The element's *Delete*, the panel's width; what it removes, on hover (a disabled one says why). */
function DeleteButton({ label, onClick, disabled, hint }: { label: string; onClick: () => void; disabled?: boolean; hint?: string }) {
  const button = (
    <Button variant="outline" size="sm" className="w-full gap-1 text-destructive hover:text-destructive" onClick={onClick} disabled={disabled}>
      <Trash2 size={14} />
      {label}
    </Button>
  );
  return (
    <div className="border-t pt-4">
      {hint ? (
        <TooltipProvider delayDuration={300}>
          <Tooltip>
            {/* A disabled button gets no pointer events: its wrapper takes the hover. */}
            <TooltipTrigger asChild>
              <span className="block" tabIndex={disabled ? 0 : undefined}>
                {button}
              </span>
            </TooltipTrigger>
            <TooltipContent className="max-w-64 text-pretty">{hint}</TooltipContent>
          </Tooltip>
        </TooltipProvider>
      ) : (
        button
      )}
    </div>
  );
}

export function IconPicker({ value, onChange }: { value: string | undefined; onChange: (icon: string | undefined) => void }) {
  const ws = useWorkspace();
  const name = value ?? "FileText";
  const Current = LUCIDE_ICONS[name];
  return (
    <div className="space-y-1.5">
      <FieldLabel label={ws.t("sd.ptpl.icon")} />
      <Popover>
        <PopoverTrigger asChild>
          <Button variant="outline" size="icon-sm" aria-label={`${ws.t("sd.ptpl.icon")} : ${name}`}>
            {Current && <Current size={14} />}
          </Button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-64 p-2">
          <div className="grid grid-cols-6 gap-1">
            {TEMPLATE_PAGE_ICONS.map((icon) => {
              const Icon = LUCIDE_ICONS[icon];
              return (
                <Tooltip key={icon}>
                  <TooltipTrigger asChild>
                    <button type="button" aria-label={icon} aria-pressed={value === icon} onClick={() => onChange(icon)} className={cn("flex size-9 items-center justify-center rounded-md hover:bg-accent", value === icon && "bg-primary/10 ring-1 ring-primary")}>
                      {Icon && <Icon size={16} />}
                    </button>
                  </TooltipTrigger>
                  <TooltipContent>{icon}</TooltipContent>
                </Tooltip>
              );
            })}
          </div>
        </PopoverContent>
      </Popover>
    </div>
  );
}

function TabSettings({ page: pageId, id, confirmDelete }: { page: string; id: string; confirmDelete: ConfirmDelete }) {
  const ws = useWorkspace();
  const { template, t, locale } = ws;
  const page = fieldsPage(template, pageId);
  const index = page?.tabs?.findIndex((x) => x.id === id) ?? -1;
  const tab = page?.tabs?.[index];
  if (!page || !tab) return null;
  return (
    <>
      <TextSetting label={t("sd.ptpl.tabName")} text={tab.label} onChange={(label) => ws.change(updateTab(template, pageId, id, { label }))} />
      <IconPicker value={tab.icon} onChange={(icon) => ws.change(updateTab(template, pageId, id, { icon }))} />
      <div className="flex gap-1">
        <Button variant="outline" size="sm" className="gap-1" disabled={index === 0} onClick={() => ws.change(moveTab(template, pageId, id, index - 1))}>
          <ArrowLeft size={14} />
          {t("sd.ptpl.moveLeft")}
        </Button>
        <Button variant="outline" size="sm" className="gap-1" disabled={index === (page.tabs?.length ?? 1) - 1} onClick={() => ws.change(moveTab(template, pageId, id, index + 1))}>
          <ArrowRight size={14} />
          {t("sd.ptpl.moveRight")}
        </Button>
      </div>
      {/* A tab holding the export block stays, as the block does. */}
      <DeleteButton
        label={t("sd.ptpl.deleteTab")}
        disabled={!canRemoveTab(template, pageId, id)}
        hint={!canRemoveTab(template, pageId, id) ? t("sd.ptpl.lockedHint") : tab.fields.length ? t("sd.ptpl.deleteTabHint").replace("{n}", String(tab.fields.length)) : undefined}
        onClick={() =>
          confirmDelete(localizedText(tab.label, locale) || id, () => {
            ws.change(removeTab(template, pageId, id));
            ws.select(null);
          })
        }
      />
    </>
  );
}

function FieldSettings({ id, confirmDelete }: { id: string; confirmDelete: ConfirmDelete }) {
  const ws = useWorkspace();
  const { template, t, locale, lang } = ws;
  const at = findField(template, id);
  const [idDraft, setIdDraft] = useState(id);
  const fieldIdId = useId();
  useEffect(() => setIdDraft(id), [id]);
  if (!at) return null;
  if (at.field.block) return <BlockSettings id={id} confirmDelete={confirmDelete} />;
  const { field, page, tabId, index } = at;
  const list = page.tabs ? (page.tabs.find((x) => x.id === tabId)?.fields ?? []) : (page.fields ?? []);
  const set = (changes: Partial<TemplateField>) => ws.change(updateField(template, id, changes));
  const idTaken = idDraft !== id && (!FIELD_ID.test(idDraft) || updateField(template, id, { id: idDraft }) === template);

  const changeType = (type: FieldType) => {
    // What the new type needs (choices, columns), the rest of the field kept.
    const fresh = newField(type, id, field.label, { option: { [lang]: t("sd.ptpl.option") }, column: { [lang]: t("sd.ptpl.column") } });
    const choice = type === "choice" || type === "multi-choice";
    const text = type === "text" || type === "markdown";
    set({
      type,
      options: choice ? (field.options?.length ? field.options : fresh.options) : type === "people" ? field.options : undefined,
      display: choice ? field.display : undefined,
      columns: type === "table" ? (field.columns?.length ? field.columns : fresh.columns) : undefined,
      minRows: type === "table" || type === "people" ? field.minRows : undefined,
      maxRows: type === "table" || type === "people" ? field.maxRows : undefined,
      maxLength: text ? field.maxLength : undefined,
      maxWords: text ? field.maxWords : undefined,
      defaultValue: text ? field.defaultValue : undefined,
      hideLabel: type === "markdown" ? field.hideLabel : undefined,
      unit: type === "number" ? field.unit : undefined,
      min: type === "number" ? field.min : undefined,
      max: type === "number" ? field.max : undefined,
      decimals: type === "number" ? field.decimals : undefined,
      accept: type === "file" ? field.accept : undefined,
      maxFiles: type === "file" ? field.maxFiles : undefined,
    });
  };

  return (
    <>
      <Tabs defaultValue="general" className="gap-4">
        <TabsList className="w-full">
          <TabsTrigger value="general" className="flex-1">
            {t("sd.ptpl.settingsTab.general")}
          </TabsTrigger>
          <TabsTrigger value="advanced" className="flex-1">
            {t("sd.ptpl.settingsTab.advanced")}
          </TabsTrigger>
        </TabsList>
        <TabsContent value="general" className="space-y-4">
          <FieldForm field={field} set={set} onType={changeType} part="general" />
        </TabsContent>
        <TabsContent value="advanced" className="space-y-4">
          <FieldForm field={field} set={set} part="advanced" />
          <div className="space-y-1.5">
            <FieldLabel label={t("sd.ptpl.fieldId")} htmlFor={fieldIdId} info={t("sd.ptpl.fieldIdInfo")} />
            <div className="flex gap-1">
              <Input id={fieldIdId} className="font-mono" value={idDraft} onChange={(e) => setIdDraft(e.target.value)} aria-invalid={idTaken || undefined} />
              <Button
                variant="outline"
                size="sm"
                disabled={idDraft === id || idTaken}
                onClick={() => {
                  ws.change(updateField(template, id, { id: idDraft }));
                  ws.select({ kind: "field", id: idDraft });
                }}
              >
                {t("sd.ptpl.apply")}
              </Button>
            </div>
            {idTaken && <p className="text-xs text-destructive">{t("sd.ptpl.fieldIdTaken")}</p>}
            <p className="font-mono text-[11px] text-muted-foreground">[[fields.{id}]]</p>
          </div>

          <div className="flex gap-1">
            <Button variant="outline" size="sm" className="gap-1" disabled={index === 0} onClick={() => ws.change(moveField(template, id, page.id, tabId, index - 1))}>
              <ArrowUp size={14} />
              {t("sd.ptpl.moveUp")}
            </Button>
            <Button variant="outline" size="sm" className="gap-1" disabled={index === list.length - 1} onClick={() => ws.change(moveField(template, id, page.id, tabId, index + 1))}>
              <ArrowDown size={14} />
              {t("sd.ptpl.moveDown")}
            </Button>
          </div>
        </TabsContent>
      </Tabs>
      <DeleteButton
        label={t("sd.ptpl.deleteField")}
        hint={t("sd.ptpl.deleteFieldHint")}
        onClick={() =>
          confirmDelete(localizedText(field.label, locale) || id, () => {
            ws.change(removeField(template, id));
            ws.select(null);
          })
        }
      />
    </>
  );
}

/**
 * One of the app's blocks: what it holds, its width, its place; a fact of the study (its type,
 * status…) can be given the template's own name and help. The export block stays.
 */
function BlockSettings({ id, confirmDelete }: { id: string; confirmDelete: ConfirmDelete }) {
  const ws = useWorkspace();
  const { template, t } = ws;
  const at = findField(template, id);
  if (!at?.field.block) return null;
  const { field, page, tabId, index } = at;
  const block = field.block!;
  const spec = blockSpec(block);
  const list = page.tabs ? (page.tabs.find((x) => x.id === tabId)?.fields ?? []) : (page.fields ?? []);
  const set = (changes: Partial<TemplateField>) => ws.change(updateField(template, id, changes));
  const name = t(`sd.block.${block}`);
  return (
    <>
      <div className="space-y-1 rounded-md bg-muted/50 p-3">
        <p className="text-sm font-medium text-foreground">{name}</p>
        <p className="text-xs text-muted-foreground">{t(`sd.block.${block}.desc`)}</p>
      </div>
      {spec.half && (
        <>
          <TextSetting label={t("sd.ptpl.fieldLabel")} text={field.label} onChange={(label) => set({ label })} optional info={`${t("sd.ptpl.blockLabelInfo")} ${t("sd.labels.inPageLanguage")}`} />
          <TextSetting label={t("sd.ptpl.fieldHelp")} text={field.help} onChange={(help) => set({ help })} multiline optional info={t("sd.ptpl.blockLabelInfo")} />
        </>
      )}
      {block === BUDGET_BLOCK && <BudgetSetting field={field} set={set} />}
      <TagSetting field={field} set={set} />
      {!spec.whole && <WidthSetting field={field} set={set} t={t} />}
      <div className="flex gap-1">
        <Button variant="outline" size="sm" className="gap-1" disabled={index === 0} onClick={() => ws.change(moveField(template, id, page.id, tabId, index - 1))}>
          <ArrowUp size={14} />
          {t("sd.ptpl.moveUp")}
        </Button>
        <Button variant="outline" size="sm" className="gap-1" disabled={index === list.length - 1} onClick={() => ws.change(moveField(template, id, page.id, tabId, index + 1))}>
          <ArrowDown size={14} />
          {t("sd.ptpl.moveDown")}
        </Button>
      </div>
      <DeleteButton
        label={t("sd.ptpl.deleteBlock")}
        disabled={block === EXPORT_BLOCK}
        hint={block === EXPORT_BLOCK ? t("sd.ptpl.lockedHint") : t("sd.ptpl.deleteBlockHint")}
        onClick={() =>
          confirmDelete(name, () => {
            ws.change(removeField(template, id));
            ws.select(null);
          })
        }
      />
    </>
  );
}

/** The Budget field's settings, in short (its sections and rules), set up in their dialog. */
function BudgetSetting({ field, set }: { field: TemplateField; set: (changes: Partial<TemplateField>) => void }) {
  const { t, locale } = useWorkspace();
  const [open, setOpen] = useState(false);
  const config = field.budget ?? defaultBudgetConfig();
  return (
    <div className="space-y-2">
      <p className="text-xs text-muted-foreground" data-testid="budget-settings-summary">
        {t("sd.budget.settingsSummary").replace("{sections}", String(flatSections(config.sections).length)).replace("{rules}", String(config.rules.length)).replace("{currency}", config.currency)}
      </p>
      <Button variant="outline" size="sm" className="gap-1" onClick={() => setOpen(true)}>
        <Wallet size={14} />
        {t("sd.budget.configure")}
      </Button>
      <BudgetSettingsDialog open={open} onOpenChange={setOpen} config={config} onSave={(budget) => set({ budget })} t={t} locale={locale} />
    </div>
  );
}
