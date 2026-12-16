import { useEffect, useId, useState } from "react";
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Link2, Maximize2, MousePointerClick, Plus, Trash2, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DialogShell } from "@/components/ui/dialog-shell";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { MarkdownEditor } from "../ui/MarkdownEditor";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { blockSpec, BUDGET_BLOCK, EXPORT_BLOCK } from "@/lib/study-designer/template-builtins";
import { defaultBudgetConfig, flatSections } from "@/lib/study-designer/budget";
import BudgetSettingsDialog from "../budget/BudgetSettingsDialog";
import { useResizableSidebar, RESIZE_HANDLE_ACTIVE, RESIZE_HANDLE_CLASS } from "@/hooks/use-resizable-sidebar";
import { fieldsPage, localizedText, TEMPLATE_PAGE_ICONS, type LocalizedText } from "@/lib/study-designer/protocol-template";
import {
  findField,
  moveField,
  moveTab,
  newField,
  removeField,
  removeTab,
  updateField,
  updateTab,
  withText,
} from "@/lib/study-designer/template-edit";
import { FIELD_ID, FIELD_TYPES, FIELD_WIDTHS, isFieldWidth, TABLE_COLUMN_TYPES, type FieldType, type TableColumnType, type TemplateField } from "@/lib/study-designer/template-fields";
import { FieldLabel, FormSelect } from "../ui/FormField";
import { useConfirmDelete } from "../ui/useConfirmDelete";
import { itemTags, suggestTag, tagProblem } from "@/lib/study-designer/export-tags";
import { InfoTip } from "../ui/InfoTip";
import { LUCIDE_ICONS } from "../icons";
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

/** A text of the template, written in the page's language; the other's shows as a hint. */
function TextSetting({ label, text, onChange, multiline, info, optional }: { label: string; text: LocalizedText | undefined; onChange: (v: LocalizedText) => void; multiline?: boolean; info?: string; optional?: boolean }) {
  const ws = useWorkspace();
  const id = useId();
  const value = text?.[ws.lang] ?? "";
  const hint = localizedText(text, ws.lang === "fr" ? "en" : "fr");
  return (
    <div className="space-y-1.5">
      <FieldLabel label={label} htmlFor={id} info={info ?? ws.t("sd.labels.inPageLanguage")} />
      {multiline ? (
        <textarea id={id} value={value} placeholder={hint} rows={3} onChange={(e) => onChange(withText(text, ws.lang, e.target.value))} className="w-full rounded-md border border-input bg-transparent px-3 py-2 text-[13px]" />
      ) : (
        <Input id={id} value={value} placeholder={hint} onChange={(e) => onChange(withText(text, ws.lang, e.target.value))} />
      )}
      {/* An optional text left empty in both languages is not missing. */}
      {!value.trim() && (!optional || hint) && <p className="text-[11px] text-amber-700 dark:text-amber-400">{ws.t("sd.ptpl.missingInLang")}</p>}
    </div>
  );
}

/**
 * A text field's default value: what a new protocol's field starts with, in the page's language.
 * Short in the panel; *Enlarge* opens it in a large editor (a Markdown field: the text beside
 * its rendering), kept on *Save*.
 */
function DefaultValueSetting({ field, set }: { field: TemplateField; set: (changes: Partial<TemplateField>) => void }) {
  const ws = useWorkspace();
  const { t, lang } = ws;
  const id = useId();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const value = field.defaultValue?.[lang] ?? "";
  const hint = localizedText(field.defaultValue, lang === "fr" ? "en" : "fr");
  const write = (text: string) => {
    const next = withText(field.defaultValue, lang, text);
    set({ defaultValue: Object.values(next).some((v) => v?.trim()) ? next : undefined });
  };
  const markdown = field.type === "markdown";
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <FieldLabel label={t("sd.ptpl.defaultValue")} htmlFor={id} info={`${t("sd.ptpl.defaultValueInfo")} ${t("sd.labels.inPageLanguage")}`} />
        <Button
          variant="ghost"
          size="xs"
          className="h-6 gap-1 px-1.5 text-xs text-muted-foreground"
          onClick={() => {
            setDraft(value);
            setOpen(true);
          }}
        >
          <Maximize2 size={12} />
          {t("sd.ptpl.enlarge")}
        </Button>
      </div>
      {markdown ? (
        <textarea id={id} value={value} placeholder={hint} rows={3} onChange={(e) => write(e.target.value)} className="w-full rounded-md border border-input bg-transparent px-3 py-2 text-[13px]" />
      ) : (
        <Input id={id} value={value} placeholder={hint} onChange={(e) => write(e.target.value)} />
      )}
      <DialogShell
        open={open}
        onOpenChange={setOpen}
        kind="workbench"
        className="sm:max-w-6xl"
        title={`${t("sd.ptpl.defaultValue")} · ${localizedText(field.label, ws.locale) || field.id}`}
        description={t("sd.ptpl.defaultValueInfo")}
        onConfirm={() => {
          write(draft);
          setOpen(false);
        }}
        confirmLabel={t("sd.readme.save")}
        confirmDisabled={draft === value}
      >
        <div className="flex h-full min-h-0 flex-col pb-1">
          {markdown ? (
            <MarkdownEditor label={t("sd.ptpl.defaultValue")} hideLabel value={draft} onChange={setDraft} placeholder={hint} fill split />
          ) : (
            <textarea
              aria-label={t("sd.ptpl.defaultValue")}
              value={draft}
              placeholder={hint}
              onChange={(e) => setDraft(e.target.value.replace(/\n/g, " "))}
              className="h-full w-full resize-none rounded-md border border-input bg-transparent p-3 text-sm"
            />
          )}
        </div>
      </DialogShell>
    </div>
  );
}

/**
 * A field's export tag, `[[tag]]`: chosen for a field of the template's own (without one it is in
 * no export), checked as it is typed (its form, the app's tags, the other fields'); an app item's
 * tags are shown, fixed.
 */
function TagSetting({ field, set }: { field: TemplateField; set: (changes: Partial<TemplateField>) => void }) {
  const ws = useWorkspace();
  const { t } = ws;
  const id = useId();
  const [draft, setDraft] = useState(field.tag ?? "");
  useEffect(() => setDraft(field.tag ?? ""), [field.id, field.tag]);
  if (field.block || field.target) {
    const tags = itemTags(field);
    return (
      <div className="space-y-1.5">
        <FieldLabel label={t(tags.length > 1 ? "sd.ptpl.tags" : "sd.ptpl.tag")} info={t("sd.ptpl.appTagsInfo")} />
        {tags.length ? (
          <p className="flex flex-wrap gap-1">
            {tags.map((tag) => (
              <code key={tag} className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs text-violet-600 dark:text-violet-400">
                [[{tag}]]
              </code>
            ))}
          </p>
        ) : (
          <p className="text-xs text-muted-foreground">{t("sd.ptpl.noTag")}</p>
        )}
      </div>
    );
  }
  const problem = draft ? tagProblem(ws.template, field.id, draft) : null;
  return (
    <div className="space-y-1.5">
      <FieldLabel label={t("sd.ptpl.tag")} htmlFor={id} info={t("sd.ptpl.tagInfo")} />
      <div className="flex items-center gap-1 font-mono text-xs text-muted-foreground">
        [[
        <Input
          id={id}
          value={draft}
          placeholder={suggestTag(ws.template, localizedText(field.label, ws.locale), field.id)}
          aria-invalid={problem ? true : undefined}
          onChange={(e) => {
            const next = e.target.value.trim();
            setDraft(next);
            if (!next) set({ tag: undefined });
            else if (!tagProblem(ws.template, field.id, next)) set({ tag: next });
          }}
          className="h-8 font-mono text-xs"
        />
        ]]
      </div>
      {problem ? <p className="text-xs text-destructive">{t(`sd.ptpl.tagProblem.${problem}`)}</p> : !field.tag && <p className="text-[11px] text-amber-700 dark:text-amber-400">{t("sd.ptpl.noTagYet")}</p>}
    </div>
  );
}

/** The share of a line a field or block takes: a quarter, a third, a half, the whole. */
function WidthSetting({ field, set, t }: { field: TemplateField; set: (changes: Partial<TemplateField>) => void; t: (key: string) => string }) {
  const current = field.width ?? "full";
  return (
    <FormSelect
      label={t("sd.ptpl.fieldWidth")}
      info={t("sd.ptpl.fieldWidthInfo")}
      value={current}
      // A block half wide by default keeps "full" when set so; a field needs no "full".
      onChange={(v) => isFieldWidth(v) && set({ width: v === "full" && !field.block ? undefined : v })}
      options={FIELD_WIDTHS.map((w) => ({ value: w, label: t(`sd.ptpl.fieldWidth.${w}`) }))}
    />
  );
}

function Check({ label, checked, onChange, hint }: { label: string; checked: boolean; onChange: (v: boolean) => void; hint?: string }) {
  const { t } = useWorkspace();
  return (
    <div className="flex items-center gap-1">
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
        <span className="text-foreground">{label}</span>
      </label>
      {hint && <InfoTip label={t("sd.ptpl.optionInfo")}>{hint}</InfoTip>}
    </div>
  );
}

function NumberSetting({ label, value, onChange, min }: { label: string; value: number | undefined; onChange: (v: number | undefined) => void; min?: number }) {
  const id = useId();
  return (
    <div className="space-y-1.5">
      <FieldLabel label={label} htmlFor={id} />
      <Input id={id} type="number" min={min} value={value ?? ""} onChange={(e) => onChange(e.target.value === "" || !Number.isFinite(e.target.valueAsNumber) ? undefined : e.target.valueAsNumber)} />
    </div>
  );
}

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
  const Current = LUCIDE_ICONS[value ?? "FileText"];
  return (
    <div className="space-y-1.5">
      <FieldLabel label={ws.t("sd.ptpl.icon")} />
      <Popover>
        <PopoverTrigger asChild>
          <Button variant="outline" size="sm" className="gap-2" aria-label={ws.t("sd.ptpl.icon")}>
            {Current && <Current size={14} />}
            {value ?? "FileText"}
          </Button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-64 p-2">
          <div className="grid grid-cols-6 gap-1">
            {TEMPLATE_PAGE_ICONS.map((name) => {
              const Icon = LUCIDE_ICONS[name];
              return (
                <button key={name} type="button" title={name} aria-label={name} aria-pressed={value === name} onClick={() => onChange(name)} className={cn("flex size-9 items-center justify-center rounded-md hover:bg-accent", value === name && "bg-primary/10 ring-1 ring-primary")}>
                  {Icon && <Icon size={16} />}
                </button>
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
      <DeleteButton
        label={t("sd.ptpl.deleteTab")}
        hint={tab.fields.length ? t("sd.ptpl.deleteTabHint").replace("{n}", String(tab.fields.length)) : undefined}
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
 * A field's texts and options, in the page's language: its type (fixed for a tied field), label,
 * help, placeholder, required, width and its type's limits, choices or columns. The settings
 * panel and the *Add a field* dialog share it; `set` applies a change, `onType` changes the type
 * (absent: the type is shown, not chosen, here).
 */
export function FieldForm({ field, set, onType, wide, part }: { field: TemplateField; set: (changes: Partial<TemplateField>) => void; onType?: (type: FieldType) => void; wide?: boolean; part?: "general" | "advanced" }) {
  const ws = useWorkspace();
  const { t } = ws;
  const unitId = useId();
  const acceptId = useId();
  const typeId = useId();
  const tied = field.target ? (
    // An app field: its value is the protocol's data, so its type is the data's, shown, not chosen.
    <div className="space-y-1.5">
      <FieldLabel label={t("sd.ptpl.fieldTypeLabel")} htmlFor={typeId} info={t("sd.ptpl.tiedFieldInfo")} />
      <Input id={typeId} value={t(`sd.ptpl.fieldType.${field.type}`)} readOnly disabled />
      <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
        <Link2 size={12} className="mt-0.5 shrink-0" />
        {t("sd.ptpl.tiedField")}
      </p>
    </div>
  ) : (
    onType && <FormSelect label={t("sd.ptpl.fieldTypeLabel")} value={field.type} onChange={(v) => onType(v as FieldType)} options={FIELD_TYPES.map((x) => ({ value: x, label: t(`sd.ptpl.fieldType.${x}`) }))} />
  );
  const label = <TextSetting label={t("sd.ptpl.fieldLabel")} text={field.label} onChange={(label) => set({ label })} />;
  const help = <TextSetting label={t("sd.ptpl.fieldHelp")} text={field.help} onChange={(help) => set({ help })} multiline optional info={t("sd.ptpl.fieldHelpInfo")} />;
  const placeholder = field.type !== "yes-no" && field.type !== "table" && field.type !== "multi-choice" && field.type !== "file" && field.type !== "people" && (
    <TextSetting label={t("sd.ptpl.fieldPlaceholder")} text={field.placeholder} onChange={(placeholder) => set({ placeholder })} optional />
  );
  const checks = (
    <>
      <Check label={t("sd.ptpl.fieldRequired")} checked={field.required ?? false} onChange={(required) => set({ required: required || undefined })} />
      {field.type === "markdown" && <Check label={t("sd.ptpl.hideLabel")} hint={t("sd.ptpl.hideLabelHint")} checked={field.hideLabel ?? false} onChange={(hideLabel) => set({ hideLabel: hideLabel || undefined })} />}
    </>
  );
  const defaultValue = (field.type === "text" || field.type === "markdown") && <DefaultValueSetting field={field} set={set} />;
  const limits = (
    <>
      {(field.type === "text" || field.type === "markdown") && (
        <div className="grid grid-cols-2 gap-2">
          <NumberSetting label={t("sd.ptpl.maxLength")} value={field.maxLength} min={1} onChange={(maxLength) => set({ maxLength })} />
          <NumberSetting label={t("sd.ptpl.maxWords")} value={field.maxWords} min={1} onChange={(maxWords) => set({ maxWords })} />
        </div>
      )}
      {field.type === "number" && (
        <>
          <div className="space-y-1.5">
            <FieldLabel label={t("sd.ptpl.unit")} htmlFor={unitId} info={t("sd.ptpl.unitInfo")} />
            <Input id={unitId} value={field.unit ?? ""} onChange={(e) => set({ unit: e.target.value.trim() || undefined })} />
          </div>
          <div className="grid grid-cols-3 gap-2">
            <NumberSetting label={t("sd.ptpl.min")} value={field.min} onChange={(min) => set({ min })} />
            <NumberSetting label={t("sd.ptpl.max")} value={field.max} onChange={(max) => set({ max })} />
            <NumberSetting label={t("sd.ptpl.decimals")} value={field.decimals} min={0} onChange={(decimals) => set({ decimals })} />
          </div>
        </>
      )}
      {field.type === "file" && (
        <div className="grid grid-cols-2 gap-2">
          <div className="space-y-1.5">
            <FieldLabel label={t("sd.ptpl.accept")} htmlFor={acceptId} info={t("sd.ptpl.acceptInfo")} />
            <Input id={acceptId} value={field.accept ?? ""} placeholder=".pdf,.docx" onChange={(e) => set({ accept: e.target.value.trim() || undefined })} />
          </div>
          <NumberSetting label={t("sd.ptpl.maxFiles")} value={field.maxFiles} min={1} onChange={(maxFiles) => set({ maxFiles })} />
        </div>
      )}
      {field.type === "people" && (
          <div className="grid grid-cols-2 gap-2">
            <NumberSetting label={t("sd.ptpl.minPeople")} value={field.minRows} min={1} onChange={(minRows) => set({ minRows })} />
            <NumberSetting label={t("sd.ptpl.maxPeople")} value={field.maxRows} min={1} onChange={(maxRows) => set({ maxRows })} />
          </div>
      )}
      {field.type === "table" && (
          <div className="grid grid-cols-2 gap-2">
            <NumberSetting label={t("sd.ptpl.minRows")} value={field.minRows} min={1} onChange={(minRows) => set({ minRows })} />
            <NumberSetting label={t("sd.ptpl.maxRows")} value={field.maxRows} min={1} onChange={(maxRows) => set({ maxRows })} />
          </div>
      )}
    </>
  );
  const items = (
    <>
      {(field.type === "choice" || field.type === "multi-choice") && (
        <ItemsEditor
          title={t("sd.ptpl.options")}
          items={(field.options ?? []).map((o) => ({ id: o.id, label: o.label }))}
          onChange={(items) => set({ options: items.map(({ id: oid, label }) => ({ id: oid, label })) })}
          addLabel={t("sd.ptpl.addOption")}
          newLabel={t("sd.ptpl.option")}
          fixed={!!field.target}
          info={field.target ? t("sd.ptpl.fixedChoicesInfo") : undefined}
        />
      )}
      {(field.type === "choice" || field.type === "multi-choice") && (
        <FormSelect
          label={t("sd.ptpl.display")}
          value={field.display === "chips" ? "chips" : "list"}
          onChange={(v) => set({ display: v === "chips" ? "chips" : undefined })}
          options={[
            { value: "list", label: t("sd.ptpl.displayList") },
            { value: "chips", label: t("sd.ptpl.displayChips") },
          ]}
        />
      )}
      {field.type === "people" && (
          <ItemsEditor
            title={t("sd.ptpl.roles")}
            info={t("sd.ptpl.rolesHint")}
            items={(field.options ?? []).map((o) => ({ id: o.id, label: o.label }))}
            onChange={(items) => set({ options: items.length ? items.map(({ id: oid, label }) => ({ id: oid, label })) : undefined })}
            addLabel={t("sd.ptpl.addRole")}
            newLabel={t("sd.ptpl.role")}
            allowEmpty
          />
      )}
      {field.type === "table" && (
          <ItemsEditor
            title={t("sd.ptpl.columns")}
            items={(field.columns ?? []).map((c) => ({ id: c.id, label: c.label, type: c.type }))}
            onChange={(items) => set({ columns: items.map((c) => ({ id: c.id, label: c.label, type: (c.type as TableColumnType) ?? "text" })) })}
            addLabel={t("sd.ptpl.addColumn")}
            newLabel={t("sd.ptpl.column")}
            types={TABLE_COLUMN_TYPES.map((x) => ({ value: x, label: t(`sd.ptpl.columnType.${x}`) }))}
          />
      )}
    </>
  );
  // Wide (the Add a field dialog): the name and example side by side, the help under them, the
  // boxes on one line, then what the type sets.
  if (wide) {
    return (
      <div className="space-y-4">
        {tied}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {label}
          {placeholder}
        </div>
        {help}
        {defaultValue}
        <div className="max-w-sm">
          <TagSetting field={field} set={set} />
        </div>
        <div className="flex flex-wrap items-end gap-x-6 gap-y-2">
          <div className="w-44">
            <WidthSetting field={field} set={set} t={t} />
          </div>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pb-2">{checks}</div>
        </div>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 [&>*]:min-w-0">
          {items}
          {limits}
        </div>
      </div>
    );
  }
  // In the settings panel, two tabs: what the field is (General), then how it is checked and laid out (Advanced).
  if (part === "advanced") {
    return (
      <>
        <WidthSetting field={field} set={set} t={t} />
        {checks}
        {limits}
      </>
    );
  }
  return (
    <>
      {tied}
      {label}
      {help}
      {placeholder}
      {defaultValue}
      <TagSetting field={field} set={set} />
      {items}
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

/** The choices of a choice field, or the columns of a table: a label each, in the page's language, an id, added and removed. */
function ItemsEditor({
  title,
  items,
  onChange,
  addLabel,
  newLabel,
  types,
  allowEmpty,
  info,
  fixed,
}: {
  /** The items are the data's (a tied choice): renamed only, none added or removed. */
  fixed?: boolean;
  title: string;
  /** What the list is for, in its label's info bubble. */
  info?: string;
  items: { id: string; label: LocalizedText; type?: string }[];
  onChange: (items: { id: string; label: LocalizedText; type?: string }[]) => void;
  addLabel: string;
  newLabel: string;
  types?: { value: string; label: string }[];
  /** The last item can go too (a People field's roles: none, typed freely). */
  allowEmpty?: boolean;
}) {
  const ws = useWorkspace();
  const nextId = () => {
    let n = items.length + 1;
    const prefix = types ? "column" : allowEmpty ? "role" : "option";
    while (items.some((i) => i.id === `${prefix}-${n}`)) n++;
    return `${prefix}-${n}`;
  };
  return (
    <div className="space-y-2">
      <FieldLabel label={title} info={info ? `${info} ${ws.t("sd.labels.inPageLanguage")}` : ws.t("sd.labels.inPageLanguage")} />
      {items.map((item, i) => (
        <div key={item.id} className="flex items-center gap-1">
          <Input
            aria-label={`${title} ${i + 1}`}
            value={item.label[ws.lang] ?? ""}
            placeholder={localizedText(item.label, ws.lang === "fr" ? "en" : "fr")}
            onChange={(e) => onChange(items.map((x) => (x.id === item.id ? { ...x, label: withText(x.label, ws.lang, e.target.value) } : x)))}
          />
          {types && (
            <select aria-label={`${ws.t("sd.ptpl.columnTypeLabel")} ${i + 1}`} value={item.type ?? "text"} onChange={(e) => onChange(items.map((x) => (x.id === item.id ? { ...x, type: e.target.value } : x)))} className="h-8 rounded-md border border-input bg-transparent px-1 text-xs">
              {types.map((ty) => (
                <option key={ty.value} value={ty.value}>
                  {ty.label}
                </option>
              ))}
            </select>
          )}
          {!fixed && (
            <Button variant="ghost" size="icon-sm" className="shrink-0 text-muted-foreground hover:text-destructive" aria-label={`${ws.t("sd.ptpl.removeItem")} ${i + 1}`} disabled={!allowEmpty && items.length <= 1} onClick={() => onChange(items.filter((x) => x.id !== item.id))}>
              <Trash2 size={14} />
            </Button>
          )}
        </div>
      ))}
      {fixed && <p className="text-xs text-muted-foreground">{ws.t("sd.ptpl.fixedChoices")}</p>}
      {!fixed && (
        <Button variant="outline" size="sm" className="gap-1" onClick={() => onChange([...items, { id: nextId(), label: { [ws.lang]: `${newLabel} ${items.length + 1}` }, ...(types ? { type: "text" } : {}) }])}>
          <Plus size={14} />
          {addLabel}
        </Button>
      )}
    </div>
  );
}
