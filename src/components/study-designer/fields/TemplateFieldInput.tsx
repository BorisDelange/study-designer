import { useEffect, useId, useState } from "react";
import { ChevronDown, Paperclip, Plus, Trash2, UserPlus, Users } from "lucide-react";
import { DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useAuthorLibrary } from "@/hooks/use-author-library";
import { libraryAuthorName, type LibraryAuthor } from "@/lib/study-designer/author-library";
import { personAffiliation } from "@/lib/study-designer/person";
import AuthorPickerDialog from "../authors/AuthorPickerDialog";
import { Button } from "@/components/ui/button";
import { INPUT_CLASS } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { generateId } from "@/lib/study-designer/defaults";
import type { LocalizedText } from "@/lib/study-designer/protocol-template";
import {
  fieldText,
  fieldValueText,
  numberOutOfRange,
  readFieldValue,
  roleLabel,
  tableCellText,
  textCounter,
  type DateRange,
  type FieldValue,
  type FileRef,
  type PeopleEntry,
  type TableRow,
  type TemplateField,
} from "@/lib/study-designer/template-fields";
import type { ReferenceItem } from "@/lib/study-designer/types";
import { FieldLabel, FormDynamicList } from "../ui/FormField";
import { MarkdownEditor } from "../ui/MarkdownEditor";
import { useAttachments } from "../context/AttachmentsContext";
import { chooseFiles } from "../attachments/AttachmentParts";

interface TemplateFieldInputProps {
  field: TemplateField;
  /** The protocol's value, as stored: read through the field's type. */
  raw: unknown;
  onChange: (value: FieldValue | undefined) => void;
  readOnly: boolean;
  t: (key: string) => string;
  locale: string;
  references?: ReferenceItem[];
  /** Editing, a long text grows to the height it is given (a page of texts). */
  fill?: boolean;
}

const EMPTY = <span className="text-sm text-muted-foreground/50 italic">—</span>;

/**
 * One field of a template's own page: its editor in edit mode, its value in read mode. Labels,
 * help and placeholders come from the template, in the page's language.
 */
export function TemplateFieldInput({ field, raw, onChange, readOnly, t, locale, references, fill }: TemplateFieldInputProps) {
  const id = useId();
  const label = fieldText(field.label, locale);
  const info = fieldText(field.help, locale) || undefined;
  const placeholder = fieldText(field.placeholder, locale) || undefined;
  const value = readFieldValue(field, raw);
  const required = field.required && !readOnly;

  const head = <FieldLabel label={label} info={info} htmlFor={id} required={required} />;
  const wrap = (body: React.ReactNode, foot?: React.ReactNode) => (
    <div className={cn("space-y-2", readOnly && "space-y-1.5")} data-field={field.id}>
      {head}
      {body}
      {foot}
    </div>
  );

  switch (field.type) {
    case "text": {
      const text = (value as string | undefined) ?? "";
      if (readOnly) return wrap(text.trim() ? <p className="text-sm whitespace-pre-wrap text-foreground">{text}</p> : EMPTY);
      const counter = textCounter(field, text);
      return wrap(
        <input
          id={id}
          value={text}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          aria-required={required || undefined}
          aria-invalid={counter?.over || undefined}
          className={cn(INPUT_CLASS, counter?.over && "border-destructive")}
        />,
        counter && <Counter {...counter} t={t} />,
      );
    }

    case "markdown": {
      const text = (value as string | undefined) ?? "";
      const counter = textCounter(field, text);
      return (
        <div className={cn("space-y-2", fill && "flex flex-1 flex-col")} data-field={field.id}>
          {!field.hideLabel && <FieldLabel label={label} info={info} required={required} />}
          <MarkdownEditor hideLabel label={label} value={text} onChange={(v) => onChange(v)} placeholder={placeholder} readOnly={readOnly} references={references} minRows={field.hideLabel ? 8 : 5} fill={fill} />
          {!readOnly && counter && <Counter {...counter} t={t} />}
        </div>
      );
    }

    case "number": {
      const n = value as number | undefined;
      if (readOnly) return wrap(n === undefined ? EMPTY : <p className="text-sm text-foreground">{fieldValueText(field, n, t, locale)}</p>);
      const out = numberOutOfRange(field, n);
      return wrap(
        <div className="flex items-center gap-2">
          <NumberInput id={id} value={n} onChange={onChange} placeholder={placeholder} required={required} invalid={!!out} step={field.decimals !== undefined ? 10 ** -field.decimals : "any"} />
          {field.unit && <span className="shrink-0 text-sm text-muted-foreground">{field.unit}</span>}
        </div>,
        out && (
          <p className="text-xs text-destructive">
            {out === "min" ? t("sd.fields.atLeast").replace("{n}", String(field.min)) : t("sd.fields.atMost").replace("{n}", String(field.max))}
          </p>
        ),
      );
    }

    case "date": {
      const date = (value as string | undefined) ?? "";
      if (readOnly) return wrap(date ? <p className="text-sm text-foreground">{fieldValueText(field, date, t, locale)}</p> : EMPTY);
      return wrap(<input id={id} type="date" value={date} onChange={(e) => onChange(e.target.value || undefined)} aria-required={required || undefined} className={INPUT_CLASS} />);
    }

    case "date-range": {
      const range = (value as DateRange | undefined) ?? { start: "", end: "" };
      if (readOnly) return wrap(range.start || range.end ? <p className="text-sm text-foreground">{fieldValueText(field, range, t, locale)}</p> : EMPTY);
      const set = (changes: Partial<DateRange>) => {
        const next = { ...range, ...changes };
        onChange(next.start || next.end ? next : undefined);
      };
      return wrap(
        <div className="flex flex-wrap items-center gap-2">
          <input id={id} type="date" value={range.start} onChange={(e) => set({ start: e.target.value })} aria-label={`${label} — ${t("sd.fields.from")}`} className={cn(INPUT_CLASS, "w-auto")} />
          <span className="text-sm text-muted-foreground">→</span>
          <input type="date" value={range.end} onChange={(e) => set({ end: e.target.value })} aria-label={`${label} — ${t("sd.fields.to")}`} className={cn(INPUT_CLASS, "w-auto")} />
        </div>,
      );
    }

    case "choice":
    case "multi-choice": {
      const multiple = field.type === "multi-choice";
      const picked = multiple ? ((value as string[] | undefined) ?? []) : value === undefined ? [] : [value as string];
      const options = field.options ?? [];
      if (readOnly) return wrap(picked.length ? <p className="text-sm text-foreground">{fieldValueText(field, value, t, locale)}</p> : EMPTY);
      const toggle = (optionId: string) => {
        if (!multiple) return onChange(picked[0] === optionId ? undefined : optionId);
        const next = picked.includes(optionId) ? picked.filter((x) => x !== optionId) : [...picked, optionId];
        onChange(options.map((o) => o.id).filter((x) => next.includes(x)));
      };
      // A drop-down list unless the template asks for chips.
      if (multiple && field.display !== "chips") {
        return wrap(<MultiChoiceSelect id={id} options={options} picked={picked} onToggle={toggle} placeholder={placeholder ?? t("sd.fields.choose")} locale={locale} />);
      }
      if (!multiple && field.display !== "chips") {
        return wrap(
          <select id={id} value={picked[0] ?? ""} onChange={(e) => onChange(e.target.value || undefined)} aria-required={required || undefined} className={INPUT_CLASS}>
            <option value="">{placeholder ?? t("sd.fields.choose")}</option>
            {options.map((o) => (
              <option key={o.id} value={o.id}>
                {fieldText(o.label, locale)}
              </option>
            ))}
          </select>,
        );
      }
      return wrap(
        <div role="group" aria-label={label} className="flex flex-wrap gap-1.5">
          {options.map((o) => (
            <Chip key={o.id} pressed={picked.includes(o.id)} onClick={() => toggle(o.id)}>
              {fieldText(o.label, locale)}
            </Chip>
          ))}
        </div>,
      );
    }

    case "yes-no": {
      const yes = value as boolean | undefined;
      if (readOnly) return wrap(yes === undefined ? EMPTY : <p className="text-sm text-foreground">{fieldValueText(field, yes, t, locale)}</p>);
      return wrap(
        <div role="group" aria-label={label} className="flex gap-1.5">
          <Chip pressed={yes === true} onClick={() => onChange(yes === true ? undefined : true)}>
            {t("sd.fields.yes")}
          </Chip>
          <Chip pressed={yes === false} onClick={() => onChange(yes === false ? undefined : false)}>
            {t("sd.fields.no")}
          </Chip>
        </div>,
      );
    }

    case "list":
      return (
        <div data-field={field.id}>
          <FormDynamicList
            label={label}
            info={info}
            items={(value as string[] | undefined) ?? []}
            onChange={(items) => onChange(items)}
            addLabel={t("sd.fields.addItem")}
            placeholder={placeholder}
            readOnly={readOnly}
          />
        </div>
      );

    case "people":
      return wrap(<PeopleField field={field} people={(value as PeopleEntry[] | undefined) ?? []} onChange={onChange} readOnly={readOnly} label={label} t={t} locale={locale} />);

    case "file":
      return wrap(<FileField field={field} files={(value as FileRef[] | undefined) ?? []} onChange={onChange} readOnly={readOnly} label={label} t={t} />);

    case "table":
      return wrap(<TableField field={field} rows={(value as TableRow[] | undefined) ?? []} onChange={onChange} readOnly={readOnly} label={label} t={t} locale={locale} />);
  }
}

/** Several choices from a drop-down list: a box naming those ticked, a menu of boxes to tick that stays open. */
function MultiChoiceSelect({ id, options, picked, onToggle, placeholder, locale }: { id: string; options: { id: string; label: LocalizedText }[]; picked: string[]; onToggle: (id: string) => void; placeholder: string; locale: string }) {
  const names = options.filter((o) => picked.includes(o.id)).map((o) => fieldText(o.label, locale));
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button id={id} type="button" className={cn(INPUT_CLASS, "flex items-center justify-between gap-2 text-left")}>
          <span className={cn("truncate", !names.length && "text-muted-foreground")}>{names.length ? names.join(", ") : placeholder}</span>
          <ChevronDown size={14} className="shrink-0 text-muted-foreground" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-[var(--radix-dropdown-menu-trigger-width)]">
        {options.map((o) => (
          <DropdownMenuCheckboxItem key={o.id} checked={picked.includes(o.id)} onCheckedChange={() => onToggle(o.id)} onSelect={(e) => e.preventDefault()}>
            {fieldText(o.label, locale)}
          </DropdownMenuCheckboxItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function Chip({ pressed, onClick, children }: { pressed: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={cn(
        "rounded-full border px-3 py-1 text-xs font-medium transition-colors",
        pressed ? "border-primary bg-primary text-primary-foreground" : "border-border bg-background text-foreground/80 hover:bg-accent",
      )}
    >
      {children}
    </button>
  );
}

function Counter({ count, max, unit, over, t }: { count: number; max: number; unit: "characters" | "words"; over: boolean; t: (key: string) => string }) {
  return (
    <p className={cn("text-right text-xs tabular-nums", over ? "text-destructive" : "text-muted-foreground")} aria-live="polite">
      {t(unit === "words" ? "sd.fields.countWords" : "sd.fields.countCharacters").replace("{count}", String(count)).replace("{max}", String(max))}
    </p>
  );
}

/** A number typed freely: empty is no value, a partial entry ("-", "1.") waits for the rest. */
function NumberInput({
  id,
  value,
  onChange,
  placeholder,
  required,
  invalid,
  step,
}: {
  id: string;
  value: number | undefined;
  onChange: (v: number | undefined) => void;
  placeholder?: string;
  required?: boolean;
  invalid: boolean;
  step: number | "any";
}) {
  const [raw, setRaw] = useState(value === undefined ? "" : String(value));
  useEffect(() => {
    setRaw((r) => (Number(r) === value || (r === "" && value === undefined) ? r : value === undefined ? "" : String(value)));
  }, [value]);
  return (
    <input
      id={id}
      type="number"
      inputMode="decimal"
      value={raw}
      step={step}
      placeholder={placeholder}
      aria-required={required || undefined}
      aria-invalid={invalid || undefined}
      onChange={(e) => {
        setRaw(e.target.value);
        if (e.target.value === "") onChange(undefined);
        else if (Number.isFinite(e.target.valueAsNumber)) onChange(e.target.valueAsNumber);
      }}
      className={cn(INPUT_CLASS, "max-w-48", invalid && "border-destructive")}
    />
  );
}

/** A table field: its columns from the template, rows added and removed. */
function TableField({
  field,
  rows,
  onChange,
  readOnly,
  label,
  t,
  locale,
}: {
  field: TemplateField;
  rows: TableRow[];
  onChange: (rows: TableRow[] | undefined) => void;
  readOnly: boolean;
  label: string;
  t: (key: string) => string;
  locale: string;
}) {
  const columns = field.columns ?? [];
  if (readOnly && rows.length === 0) return EMPTY;
  const setCell = (rowId: string, columnId: string, v: string) =>
    onChange(rows.map((r) => (r.id === rowId ? { ...r, cells: { ...r.cells, [columnId]: v } } : r)));
  const full = field.maxRows !== undefined && rows.length >= field.maxRows;
  return (
    <div className="space-y-2">
      <div className="overflow-x-auto rounded-md border border-border">
        <table className="w-full text-sm" aria-label={label}>
          <thead className="bg-muted/50">
            <tr>
              {columns.map((c) => (
                <th key={c.id} scope="col" className="px-3 py-2 text-left text-xs font-medium text-muted-foreground">
                  {fieldText(c.label, locale)}
                </th>
              ))}
              {!readOnly && <th className="w-10" aria-hidden />}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, i) => (
              <tr key={row.id} className="border-t border-border">
                {columns.map((c) => (
                  <td key={c.id} className={cn("align-top", readOnly ? "px-3 py-2" : "p-1")}>
                    {readOnly ? (
                      tableCellText(c, row.cells[c.id], t, locale) || <span className="text-muted-foreground/50">—</span>
                    ) : c.type === "yes-no" ? (
                      <select
                        value={row.cells[c.id] ?? ""}
                        onChange={(e) => setCell(row.id, c.id, e.target.value)}
                        aria-label={`${fieldText(c.label, locale)} ${i + 1}`}
                        className={cn(INPUT_CLASS, "px-2 text-xs")}
                      >
                        <option value="">—</option>
                        <option value="true">{t("sd.fields.yes")}</option>
                        <option value="false">{t("sd.fields.no")}</option>
                      </select>
                    ) : (
                      <input
                        type={c.type === "number" ? "number" : c.type === "date" ? "date" : "text"}
                        value={row.cells[c.id] ?? ""}
                        onChange={(e) => setCell(row.id, c.id, e.target.value)}
                        aria-label={`${fieldText(c.label, locale)} ${i + 1}`}
                        className={cn(INPUT_CLASS, "px-2 text-xs")}
                      />
                    )}
                  </td>
                ))}
                {!readOnly && (
                  <td className="p-1 text-center align-top">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      className="text-muted-foreground hover:text-destructive"
                      aria-label={t("sd.fields.removeRow").replace("{n}", String(i + 1))}
                      onClick={() => {
                        const next = rows.filter((r) => r.id !== row.id);
                        onChange(next.length ? next : undefined);
                      }}
                    >
                      <Trash2 size={14} />
                    </Button>
                  </td>
                )}
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={columns.length + 1} className="px-3 py-3 text-center text-xs text-muted-foreground">
                  {t("sd.fields.noRow")}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {!readOnly && (
        <div className="flex items-center justify-between gap-2">
          <Button type="button" variant="outline" size="sm" className="gap-1.5" disabled={full} onClick={() => onChange([...rows, { id: generateId(), cells: {} }])}>
            <Plus size={14} />
            {t("sd.fields.addRow")}
          </Button>
          {field.minRows !== undefined && rows.length < field.minRows && (
            <p className="text-xs text-muted-foreground">{t("sd.fields.minRows").replace("{n}", String(field.minRows))}</p>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * An expected file (a CV, a signed form): files picked here join the protocol's attachments,
 * and the field holds which ones. Removing one from the field leaves it among the attachments.
 * Outside a protocol (a template's preview) nothing can be added.
 */
function FileField({
  field,
  files,
  onChange,
  readOnly,
  label,
  t,
}: {
  field: TemplateField;
  files: FileRef[];
  onChange: (files: FileRef[] | undefined) => void;
  readOnly: boolean;
  label: string;
  t: (key: string) => string;
}) {
  const store = useAttachments();
  const full = field.maxFiles !== undefined && files.length >= field.maxFiles;
  if (readOnly && files.length === 0) return EMPTY;
  return (
    <div className="space-y-2">
      {files.length > 0 && (
        <ul className="space-y-1" aria-label={label}>
          {files.map((f) => {
            const url = store?.urlFor(f.fileName);
            return (
              <li key={f.id} className="flex items-center gap-2 text-sm">
                <Paperclip size={14} className="shrink-0 text-muted-foreground" />
                {url ? (
                  <a href={url} target="_blank" rel="noopener noreferrer" className="truncate underline-offset-2 hover:underline">
                    {f.fileName}
                  </a>
                ) : (
                  <span className="truncate">{f.fileName}</span>
                )}
                {!readOnly && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    className="ml-auto shrink-0 text-muted-foreground hover:text-destructive"
                    aria-label={t("sd.fields.removeFile").replace("{name}", f.fileName)}
                    onClick={() => {
                      const next = files.filter((x) => x.id !== f.id);
                      onChange(next.length ? next : undefined);
                    }}
                  >
                    <Trash2 size={14} />
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {!readOnly && (
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="gap-1.5"
            disabled={!store || full}
            onClick={async () => {
              if (!store) return;
              const picked = await chooseFiles({ multiple: field.maxFiles !== 1, accept: field.accept });
              if (!picked.length) return;
              const added = await store.add(field.maxFiles ? picked.slice(0, field.maxFiles - files.length) : picked);
              onChange([...files, ...added.map((a) => ({ id: a.id, fileName: a.fileName }))]);
            }}
          >
            <Plus size={14} />
            {t("sd.fields.addFiles")}
          </Button>
          {!store && <span className="text-xs text-muted-foreground">{t("sd.fields.filesInProtocol")}</span>}
          {field.accept && <span className="text-xs text-muted-foreground">{field.accept}</span>}
        </div>
      )}
    </div>
  );
}

/**
 * A People field (a project team, a committee): people typed or taken from the people
 * directory, each with a role, one of the template's when it offers some, else typed. The role
 * belongs to this list, never to the person (people-directory-plan.md).
 */
function PeopleField({
  field,
  people,
  onChange,
  readOnly,
  label,
  t,
  locale,
}: {
  field: TemplateField;
  people: PeopleEntry[];
  onChange: (people: PeopleEntry[] | undefined) => void;
  readOnly: boolean;
  label: string;
  t: (key: string) => string;
  locale: string;
}) {
  const { authors } = useAuthorLibrary();
  const [picking, setPicking] = useState(false);
  const roles = field.options ?? [];
  const full = field.maxRows !== undefined && people.length >= field.maxRows;
  const set = (id: string, changes: Partial<PeopleEntry>) => onChange(people.map((p) => (p.id === id ? { ...p, ...changes } : p)));

  if (readOnly) {
    const named = people.filter((p) => p.name.trim());
    if (!named.length) return EMPTY;
    return (
      <ul className="space-y-1 text-sm" aria-label={label}>
        {named.map((p) => (
          <li key={p.id}>
            <span className="font-medium text-foreground">{p.name}</span>
            {p.role && <span className="text-muted-foreground"> — {roleLabel(field, p.role, locale)}</span>}
            {p.affiliation && <span className="block text-xs text-muted-foreground">{p.affiliation}</span>}
          </li>
        ))}
      </ul>
    );
  }

  return (
    <div className="space-y-2">
      {people.length === 0 && <p className="text-xs text-muted-foreground">{t("sd.fields.noPerson")}</p>}
      <ul className="space-y-2" aria-label={label}>
        {people.map((p, i) => (
          <li key={p.id} className="grid grid-cols-1 gap-2 rounded-md border border-border p-2 sm:grid-cols-[1fr_12rem_auto]">
            <div className="min-w-0 space-y-1">
              <input value={p.name} onChange={(e) => set(p.id, { name: e.target.value })} placeholder={t("sd.fields.personName")} aria-label={`${t("sd.fields.personName")} ${i + 1}`} className={cn(INPUT_CLASS, "text-xs")} readOnly={!!p.libraryLineageId} />
              <input value={p.affiliation ?? ""} onChange={(e) => set(p.id, { affiliation: e.target.value || undefined })} placeholder={t("sd.fields.personAffiliation")} aria-label={`${t("sd.fields.personAffiliation")} ${i + 1}`} className={cn(INPUT_CLASS, "h-7 text-xs")} />
            </div>
            {roles.length ? (
              <select value={p.role} onChange={(e) => set(p.id, { role: e.target.value })} aria-label={`${t("sd.fields.personRole")} ${i + 1}`} className={cn(INPUT_CLASS, "text-xs")}>
                <option value="">{t("sd.fields.personRole")}…</option>
                {roles.map((r) => (
                  <option key={r.id} value={r.id}>
                    {fieldText(r.label, locale)}
                  </option>
                ))}
              </select>
            ) : (
              <input value={p.role} onChange={(e) => set(p.id, { role: e.target.value })} placeholder={t("sd.fields.personRole")} aria-label={`${t("sd.fields.personRole")} ${i + 1}`} className={cn(INPUT_CLASS, "text-xs")} />
            )}
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              className="text-muted-foreground hover:text-destructive"
              aria-label={t("sd.fields.removePerson").replace("{name}", p.name || String(i + 1))}
              onClick={() => {
                const next = people.filter((x) => x.id !== p.id);
                onChange(next.length ? next : undefined);
              }}
            >
              <Trash2 size={14} />
            </Button>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" size="sm" className="gap-1.5" disabled={full || authors.length === 0} onClick={() => setPicking(true)}>
          <Users size={14} />
          {t("sd.fields.addFromDirectory")}
        </Button>
        <Button type="button" variant="outline" size="sm" className="gap-1.5" disabled={full} onClick={() => onChange([...people, { id: generateId(), name: "", role: "" }])}>
          <UserPlus size={14} />
          {t("sd.fields.addPerson")}
        </Button>
      </div>
      <AuthorPickerDialog
        open={picking}
        onOpenChange={setPicking}
        library={authors}
        alreadyListed={new Set(people.flatMap((p) => (p.libraryLineageId ? [p.libraryLineageId] : [])))}
        onPick={(entries: LibraryAuthor[]) => {
          const added = entries.map((e) => ({ id: generateId(), name: libraryAuthorName(e), role: "", libraryLineageId: e.lineageId, ...(personAffiliation(e, locale) ? { affiliation: personAffiliation(e, locale) } : {}) }));
          onChange([...people, ...(field.maxRows ? added.slice(0, field.maxRows - people.length) : added)]);
        }}
        t={t}
        locale={locale}
      />
    </div>
  );
}
