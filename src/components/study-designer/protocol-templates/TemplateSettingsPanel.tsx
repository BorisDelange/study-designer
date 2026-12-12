import { useEffect, useState } from "react";
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Plus, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ColorButton } from "@/components/ui/color-button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { fieldsPage, localizedText, TEMPLATE_PAGE_ICONS, type LocalizedText } from "@/lib/study-designer/protocol-template";
import { BUILTIN_SECTIONS, GROUP_HUES, isBuiltinSectionId, type GroupHue } from "@/lib/study-designer/sections-config";
import {
  findField,
  LOCKED_PAGE,
  moveField,
  moveGroup,
  moveTab,
  newField,
  removeField,
  removeGroup,
  removePage,
  removeTab,
  updateField,
  updateGroup,
  updatePage,
  updateTab,
  withText,
} from "@/lib/study-designer/template-edit";
import { FIELD_ID, FIELD_TYPES, TABLE_COLUMN_TYPES, type FieldType, type TableColumnType, type TemplateField } from "@/lib/study-designer/template-fields";
import { FieldLabel, FormSelect } from "../ui/FormField";
import { useConfirmDelete } from "../ui/useConfirmDelete";
import { LUCIDE_ICONS } from "../icons";
import { useWorkspace } from "./workspace-context";

/**
 * The settings of what is selected in an open template, at the right in design mode: a
 * group's name and colour, a page's name, help, icon, group and mode, a tab's name and icon, a
 * field's type, texts, limits and choices. Texts are written in the page's language.
 */
export default function TemplateSettingsPanel() {
  const ws = useWorkspace();
  const { selection, t } = ws;
  const { confirmDelete, dialog } = useConfirmDelete(t);
  if (!selection) return null;
  return (
    <aside aria-label={t("sd.ptpl.settings")} className="w-80 shrink-0 overflow-y-auto border-l border-border bg-card/40 p-4">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-sm font-semibold text-foreground">{t(`sd.ptpl.settings.${selection.kind}`)}</h2>
        <Button variant="ghost" size="icon-sm" aria-label={t("sd.ptpl.closeSettings")} onClick={() => ws.select(null)}>
          <X size={14} />
        </Button>
      </div>
      <div className="space-y-4">
        {selection.kind === "group" && <GroupSettings id={selection.id} confirmDelete={confirmDelete} />}
        {selection.kind === "page" && <PageSettings id={selection.id} confirmDelete={confirmDelete} />}
        {selection.kind === "tab" && <TabSettings page={selection.page} id={selection.id} confirmDelete={confirmDelete} />}
        {selection.kind === "field" && <FieldSettings id={selection.id} confirmDelete={confirmDelete} />}
      </div>
      {dialog}
    </aside>
  );
}

type ConfirmDelete = (name: string, run: () => void) => void;

/** A text of the template, written in the page's language; the other's shows as a hint. */
function TextSetting({ label, text, onChange, multiline, info, optional }: { label: string; text: LocalizedText | undefined; onChange: (v: LocalizedText) => void; multiline?: boolean; info?: string; optional?: boolean }) {
  const ws = useWorkspace();
  const id = `setting-${label.replace(/\W+/g, "-")}`;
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

function Check({ label, checked, onChange, hint }: { label: string; checked: boolean; onChange: (v: boolean) => void; hint?: string }) {
  return (
    <label className="flex items-start gap-2 text-sm">
      <input type="checkbox" className="mt-0.5" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>
        <span className="text-foreground">{label}</span>
        {hint && <span className="block text-xs text-muted-foreground">{hint}</span>}
      </span>
    </label>
  );
}

function NumberSetting({ label, value, onChange, min }: { label: string; value: number | undefined; onChange: (v: number | undefined) => void; min?: number }) {
  const id = `setting-${label.replace(/\W+/g, "-")}`;
  return (
    <div className="space-y-1.5">
      <FieldLabel label={label} htmlFor={id} />
      <Input id={id} type="number" min={min} value={value ?? ""} onChange={(e) => onChange(e.target.value === "" || !Number.isFinite(e.target.valueAsNumber) ? undefined : e.target.valueAsNumber)} />
    </div>
  );
}

function DeleteButton({ label, onClick, disabled, hint }: { label: string; onClick: () => void; disabled?: boolean; hint?: string }) {
  return (
    <div className="border-t pt-4">
      <Button variant="outline" size="sm" className="gap-1 text-destructive hover:text-destructive" onClick={onClick} disabled={disabled}>
        <Trash2 size={14} />
        {label}
      </Button>
      {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

const HUE_HEX = Object.fromEntries(Object.entries(GROUP_HUES).map(([k, v]) => [v.hex, k])) as Record<string, GroupHue>;

function GroupSettings({ id, confirmDelete }: { id: string; confirmDelete: ConfirmDelete }) {
  const ws = useWorkspace();
  const { template, t, locale } = ws;
  const index = template.groups.findIndex((g) => g.id === id);
  const group = template.groups[index];
  if (!group) return null;
  const hasPages = template.sections.some((s) => s.group === id);
  return (
    <>
      <TextSetting label={t("sd.ptpl.groupName")} text={group.label} onChange={(label) => ws.change(updateGroup(template, id, { label }))} />
      <div className="flex items-center gap-2">
        <ColorButton
          value={GROUP_HUES[group.hue].hex}
          palette={Object.values(GROUP_HUES).map((h) => h.hex)}
          onChange={(hex) => HUE_HEX[hex] && ws.change(updateGroup(template, id, { hue: HUE_HEX[hex] }))}
          label={t("sd.ptpl.groupColour")}
          customLabel={t("sd.ptpl.groupColour")}
        />
        <span className="text-sm text-foreground/80">{t("sd.ptpl.groupColour")}</span>
      </div>
      <div className="flex gap-1">
        <Button variant="outline" size="sm" className="gap-1" disabled={index === 0} onClick={() => ws.change(moveGroup(template, id, index - 1))}>
          <ArrowUp size={14} />
          {t("sd.ptpl.moveUp")}
        </Button>
        <Button variant="outline" size="sm" className="gap-1" disabled={index === template.groups.length - 1} onClick={() => ws.change(moveGroup(template, id, index + 1))}>
          <ArrowDown size={14} />
          {t("sd.ptpl.moveDown")}
        </Button>
      </div>
      <DeleteButton
        label={t("sd.ptpl.deleteGroup")}
        disabled={hasPages || template.groups.length <= 1}
        hint={hasPages ? t("sd.ptpl.deleteGroupHint") : undefined}
        onClick={() =>
          confirmDelete(localizedText(group.label, locale) || id, () => {
            ws.change(removeGroup(template, id));
            ws.select(null);
          })
        }
      />
    </>
  );
}

function IconPicker({ value, onChange }: { value: string | undefined; onChange: (icon: string | undefined) => void }) {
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

function PageSettings({ id, confirmDelete }: { id: string; confirmDelete: ConfirmDelete }) {
  const ws = useWorkspace();
  const { template, t, locale } = ws;
  const section = template.sections.find((s) => s.id === id);
  if (!section) return null;
  const builtin = section.kind === "builtin" && isBuiltinSectionId(id) ? BUILTIN_SECTIONS[id] : undefined;
  const page = fieldsPage(template, id);
  const name = localizedText(section.label, locale) || (builtin ? t(builtin.labelKey) : id);
  return (
    <>
      {builtin && <p className="rounded-md bg-muted/50 p-2 text-xs text-muted-foreground">{t("sd.ptpl.builtinPage").replace("{name}", t(builtin.labelKey))}</p>}
      <TextSetting label={t("sd.ptpl.pageName")} text={section.label} onChange={(label) => ws.change(updatePage(template, id, { label }))} />
      <TextSetting label={t("sd.ptpl.pageHelp")} text={section.help} onChange={(help) => ws.change(updatePage(template, id, { help }))} multiline optional info={t("sd.ptpl.pageHelpInfo")} />
      {page && <IconPicker value={page.icon} onChange={(icon) => ws.change(updatePage(template, id, { icon }))} />}
      {id !== LOCKED_PAGE && (
        <FormSelect
          label={t("sd.ptpl.pageGroup")}
          value={section.group}
          onChange={(group) => ws.change(updatePage(template, id, { group }))}
          options={template.groups.map((g) => ({ value: g.id, label: localizedText(g.label, locale) || g.id }))}
        />
      )}
      {(template.options?.modes ?? false) && (
        <Check label={t("sd.ptpl.pageAdvanced")} hint={t("sd.ptpl.pageAdvancedHint")} checked={section.advanced ?? builtin?.advanced ?? false} onChange={(advanced) => ws.change(updatePage(template, id, { advanced }))} />
      )}
      {page && <p className="text-xs text-muted-foreground">{t("sd.ptpl.pageId").replace("{id}", id)}</p>}
      {id === LOCKED_PAGE ? (
        <p className="border-t pt-4 text-xs text-muted-foreground">{t("sd.ptpl.lockedHint")}</p>
      ) : (
        <DeleteButton
          label={t("sd.ptpl.deletePage")}
          hint={page ? t("sd.ptpl.deletePageHint") : undefined}
          onClick={() =>
            confirmDelete(name, () => {
              ws.change(removePage(template, id));
              ws.select(null);
              ws.goToPage("summary");
            })
          }
        />
      )}
    </>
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
            ws.select({ kind: "page", id: pageId });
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
  useEffect(() => setIdDraft(id), [id]);
  if (!at) return null;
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
      display: type === "choice" ? field.display : undefined,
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
      <FormSelect label={t("sd.ptpl.fieldTypeLabel")} value={field.type} onChange={(v) => changeType(v as FieldType)} options={FIELD_TYPES.map((x) => ({ value: x, label: t(`sd.ptpl.fieldType.${x}`) }))} />
      <TextSetting label={t("sd.ptpl.fieldLabel")} text={field.label} onChange={(label) => set({ label })} />
      <TextSetting label={t("sd.ptpl.fieldHelp")} text={field.help} onChange={(help) => set({ help })} multiline optional info={t("sd.ptpl.fieldHelpInfo")} />
      {field.type !== "yes-no" && field.type !== "table" && field.type !== "multi-choice" && field.type !== "file" && field.type !== "people" && <TextSetting label={t("sd.ptpl.fieldPlaceholder")} text={field.placeholder} onChange={(placeholder) => set({ placeholder })} optional />}
      <Check label={t("sd.ptpl.fieldRequired")} checked={field.required ?? false} onChange={(required) => set({ required: required || undefined })} />
      <Check label={t("sd.ptpl.fieldHalf")} hint={t("sd.ptpl.fieldHalfHint")} checked={field.width === "half"} onChange={(half) => set({ width: half ? "half" : undefined })} />

      {(field.type === "text" || field.type === "markdown") && (
        <div className="grid grid-cols-2 gap-2">
          <NumberSetting label={t("sd.ptpl.maxLength")} value={field.maxLength} min={1} onChange={(maxLength) => set({ maxLength })} />
          <NumberSetting label={t("sd.ptpl.maxWords")} value={field.maxWords} min={1} onChange={(maxWords) => set({ maxWords })} />
        </div>
      )}
      {field.type === "number" && (
        <>
          <div className="space-y-1.5">
            <FieldLabel label={t("sd.ptpl.unit")} htmlFor="setting-unit" info={t("sd.ptpl.unitInfo")} />
            <Input id="setting-unit" value={field.unit ?? ""} onChange={(e) => set({ unit: e.target.value.trim() || undefined })} />
          </div>
          <div className="grid grid-cols-3 gap-2">
            <NumberSetting label={t("sd.ptpl.min")} value={field.min} onChange={(min) => set({ min })} />
            <NumberSetting label={t("sd.ptpl.max")} value={field.max} onChange={(max) => set({ max })} />
            <NumberSetting label={t("sd.ptpl.decimals")} value={field.decimals} min={0} onChange={(decimals) => set({ decimals })} />
          </div>
        </>
      )}
      {(field.type === "choice" || field.type === "multi-choice") && (
        <ItemsEditor
          title={t("sd.ptpl.options")}
          items={(field.options ?? []).map((o) => ({ id: o.id, label: o.label }))}
          onChange={(items) => set({ options: items.map(({ id: oid, label }) => ({ id: oid, label })) })}
          addLabel={t("sd.ptpl.addOption")}
          newLabel={t("sd.ptpl.option")}
        />
      )}
      {field.type === "choice" && (
        <FormSelect label={t("sd.ptpl.display")} value={field.display ?? ""} onChange={(v) => set({ display: v === "chips" || v === "list" ? v : undefined })} options={[{ value: "", label: t("sd.ptpl.displayAuto") }, { value: "chips", label: t("sd.ptpl.displayChips") }, { value: "list", label: t("sd.ptpl.displayList") }]} />
      )}
      {field.type === "people" && (
        <>
          <ItemsEditor
            title={t("sd.ptpl.roles")}
            items={(field.options ?? []).map((o) => ({ id: o.id, label: o.label }))}
            onChange={(items) => set({ options: items.length ? items.map(({ id: oid, label }) => ({ id: oid, label })) : undefined })}
            addLabel={t("sd.ptpl.addRole")}
            newLabel={t("sd.ptpl.role")}
            allowEmpty
          />
          <p className="text-xs text-muted-foreground">{t("sd.ptpl.rolesHint")}</p>
          <div className="grid grid-cols-2 gap-2">
            <NumberSetting label={t("sd.ptpl.minPeople")} value={field.minRows} min={1} onChange={(minRows) => set({ minRows })} />
            <NumberSetting label={t("sd.ptpl.maxPeople")} value={field.maxRows} min={1} onChange={(maxRows) => set({ maxRows })} />
          </div>
        </>
      )}
      {field.type === "file" && (
        <div className="grid grid-cols-2 gap-2">
          <div className="space-y-1.5">
            <FieldLabel label={t("sd.ptpl.accept")} htmlFor="setting-accept" info={t("sd.ptpl.acceptInfo")} />
            <Input id="setting-accept" value={field.accept ?? ""} placeholder=".pdf,.docx" onChange={(e) => set({ accept: e.target.value.trim() || undefined })} />
          </div>
          <NumberSetting label={t("sd.ptpl.maxFiles")} value={field.maxFiles} min={1} onChange={(maxFiles) => set({ maxFiles })} />
        </div>
      )}
      {field.type === "table" && (
        <>
          <ItemsEditor
            title={t("sd.ptpl.columns")}
            items={(field.columns ?? []).map((c) => ({ id: c.id, label: c.label, type: c.type }))}
            onChange={(items) => set({ columns: items.map((c) => ({ id: c.id, label: c.label, type: (c.type as TableColumnType) ?? "text" })) })}
            addLabel={t("sd.ptpl.addColumn")}
            newLabel={t("sd.ptpl.column")}
            types={TABLE_COLUMN_TYPES.map((x) => ({ value: x, label: t(`sd.ptpl.columnType.${x}`) }))}
          />
          <div className="grid grid-cols-2 gap-2">
            <NumberSetting label={t("sd.ptpl.minRows")} value={field.minRows} min={1} onChange={(minRows) => set({ minRows })} />
            <NumberSetting label={t("sd.ptpl.maxRows")} value={field.maxRows} min={1} onChange={(maxRows) => set({ maxRows })} />
          </div>
        </>
      )}

      <div className="space-y-1.5">
        <FieldLabel label={t("sd.ptpl.fieldId")} htmlFor="setting-field-id" info={t("sd.ptpl.fieldIdInfo")} />
        <div className="flex gap-1">
          <Input id="setting-field-id" className="font-mono" value={idDraft} onChange={(e) => setIdDraft(e.target.value)} aria-invalid={idTaken || undefined} />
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

/** The choices of a choice field, or the columns of a table: a label each, in the page's language, an id, added and removed. */
function ItemsEditor({
  title,
  items,
  onChange,
  addLabel,
  newLabel,
  types,
  allowEmpty,
}: {
  title: string;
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
      <FieldLabel label={title} info={ws.t("sd.labels.inPageLanguage")} />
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
          <Button variant="ghost" size="icon-sm" className="shrink-0 text-muted-foreground hover:text-destructive" aria-label={`${ws.t("sd.ptpl.removeItem")} ${i + 1}`} disabled={!allowEmpty && items.length <= 1} onClick={() => onChange(items.filter((x) => x.id !== item.id))}>
            <Trash2 size={14} />
          </Button>
        </div>
      ))}
      <Button variant="outline" size="sm" className="gap-1" onClick={() => onChange([...items, { id: nextId(), label: { [ws.lang]: `${newLabel} ${items.length + 1}` }, ...(types ? { type: "text" } : {}) }])}>
        <Plus size={14} />
        {addLabel}
      </Button>
    </div>
  );
}
