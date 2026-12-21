import { useEffect, useId, useState } from "react";
import { Link2, Maximize2, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DialogShell } from "@/components/ui/dialog-shell";
import { Input, INPUT_CLASS } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { itemTags, suggestTag, tagProblem } from "@/lib/study-designer/export-tags";
import { localizedText, type LocalizedText } from "@/lib/study-designer/protocol-template";
import { withText } from "@/lib/study-designer/template-edit";
import { FIELD_TYPES, FIELD_WIDTHS, isFieldWidth, TABLE_COLUMN_TYPES, type FieldType, type TableColumnType, type TemplateField } from "@/lib/study-designer/template-fields";
import { FieldLabel, FormSelect } from "../ui/FormField";
import { InfoTip } from "../ui/InfoTip";
import { MarkdownEditor } from "../ui/MarkdownEditor";
import { useWorkspace } from "./workspace-context";

/**
 * A template field's form, and the settings it is made of (a text in the page's language, the
 * export tag, the width…): the settings panel and the *Add a field* dialog share it.
 */

/** A text of the template, written in the page's language; the other's shows as a hint. */
export function TextSetting({ label, text, onChange, multiline, info, optional }: { label: string; text: LocalizedText | undefined; onChange: (v: LocalizedText) => void; multiline?: boolean; info?: string; optional?: boolean }) {
  const ws = useWorkspace();
  const id = useId();
  const value = text?.[ws.lang] ?? "";
  const hint = localizedText(text, ws.lang === "fr" ? "en" : "fr");
  return (
    <div className="space-y-1.5">
      <FieldLabel label={label} htmlFor={id} info={info ?? ws.t("sd.labels.inPageLanguage")} />
      {multiline ? (
        <Textarea id={id} value={value} placeholder={hint} rows={3} onChange={(e) => onChange(withText(text, ws.lang, e.target.value))} />
      ) : (
        <Input id={id} value={value} placeholder={hint} onChange={(e) => onChange(withText(text, ws.lang, e.target.value))} />
      )}
      {/* An optional text left empty in both languages is not missing. */}
      {!value.trim() && (!optional || hint) && <p className="text-[11px] text-warning">{ws.t("sd.ptpl.missingInLang")}</p>}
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
        <Textarea id={id} value={value} placeholder={hint} rows={3} onChange={(e) => write(e.target.value)} />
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
            <Textarea
              aria-label={t("sd.ptpl.defaultValue")}
              value={draft}
              placeholder={hint}
              onChange={(e) => setDraft(e.target.value.replace(/\n/g, " "))}
              className="h-full resize-none field-sizing-fixed"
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
export function TagSetting({ field, set }: { field: TemplateField; set: (changes: Partial<TemplateField>) => void }) {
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
      {problem ? <p className="text-xs text-destructive">{t(`sd.ptpl.tagProblem.${problem}`)}</p> : !field.tag && <p className="text-[11px] text-warning">{t("sd.ptpl.noTagYet")}</p>}
    </div>
  );
}

/** The share of a line a field or block takes: a quarter, a third, a half, the whole. */
export function WidthSetting({ field, set, t }: { field: TemplateField; set: (changes: Partial<TemplateField>) => void; t: (key: string) => string }) {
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
  const id = useId();
  return (
    <div className="flex items-center gap-1">
      <Checkbox id={id} checked={checked} onCheckedChange={(v) => onChange(v === true)} />
      <Label htmlFor={id} className="pl-1 font-normal text-foreground">
        {label}
      </Label>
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
            <select aria-label={`${ws.t("sd.ptpl.columnTypeLabel")} ${i + 1}`} value={item.type ?? "text"} onChange={(e) => onChange(items.map((x) => (x.id === item.id ? { ...x, type: e.target.value } : x)))} className={cn(INPUT_CLASS, "w-auto shrink-0 px-2 text-xs")}>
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
