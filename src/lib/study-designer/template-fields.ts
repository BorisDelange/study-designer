import { RESERVED_TAGS, TAG_PATTERN } from "./export-tags";
import { asLabelLanguage, LABEL_LANGUAGES } from "./localized-labels";
import type { LocalizedText } from "./protocol-template";
import { BUDGET_BLOCK, blockSpec, isBlockId, isFieldTarget, targetSpec, type BlockId, type FieldTarget } from "./template-builtins";
import { readBudgetConfig, type BudgetConfig } from "./budget";

/**
 * The fields a template can put on a page of its own: their types and options, how a
 * protocol's value is read (`protocol.fields[fieldId]`), checked and written out in the
 * exports. Pure; the plan: docs/planning/protocol-templates-plan.md (*Two kinds of content*).
 *
 * Values are kept as written, whatever the template says: a field the template no longer
 * has keeps its value in the protocol. Every reader goes through `readFieldValue`, which
 * keeps only a value of the field's type.
 */

export const FIELD_TYPES = ["text", "markdown", "number", "date", "date-range", "choice", "multi-choice", "yes-no", "list", "table", "file", "people"] as const;
export type FieldType = (typeof FIELD_TYPES)[number];

/** The types a table's column can have. */
export const TABLE_COLUMN_TYPES = ["text", "number", "date", "yes-no"] as const;
export type TableColumnType = (typeof TABLE_COLUMN_TYPES)[number];

/** A choice offered by a single or multiple choice field: its id is what the protocol stores. */
export interface FieldOption {
  id: string;
  label: LocalizedText;
}

export interface TableColumn {
  id: string;
  label: LocalizedText;
  type: TableColumnType;
}

/** What a page holds: a field of one of the types, or one of the app's blocks (`template-builtins.ts`). */
export type ItemType = FieldType | "block";

export interface TemplateField {
  /** Unique in the template: the key of the value in `protocol.fields`. */
  id: string;
  type: ItemType;
  /** A block of the app (`type` "block"): the criteria tree, the authors… */
  block?: BlockId;
  /**
   * A field tied to the protocol's data (the context's text…): its value is kept where the app
   * keeps it, not in `protocol.fields`; its type is the target's.
   */
  target?: FieldTarget;
  /** The label kept for screen readers only (a page holding one long text). */
  hideLabel?: boolean;
  label: LocalizedText;
  /** What the field expects, in an info bubble beside its label. */
  help?: LocalizedText;
  placeholder?: LocalizedText;
  /**
   * A field of the template's own: its tag in the export templates (`[[tag]]`, `export-tags.ts`),
   * chosen in its settings; without one it is in no export. The app's items have theirs.
   */
  tag?: string;
  /** Text and Markdown: what a new protocol's field starts with (a regulation's usual wording), in each language. */
  defaultValue?: LocalizedText;
  required?: boolean;
  /** The share of a line it takes (`FIELD_WIDTHS`): a quarter, a third, a half, the whole. Full by default. */
  width?: FieldWidth;
  /** Text and Markdown: the most characters, or words, a call for projects allows. */
  maxLength?: number;
  maxWords?: number;
  /** Number: its unit (UCUM), bounds and decimals. */
  unit?: string;
  min?: number;
  max?: number;
  decimals?: number;
  /** Single and multiple choice: the choices, in a drop-down list (the default, `list`) or as chips. */
  options?: FieldOption[];
  display?: "chips" | "list";
  /** Table: its columns and the rows expected. */
  columns?: TableColumn[];
  minRows?: number;
  maxRows?: number;
  /** Expected file: the types accepted (`.pdf,.docx`, as a file input takes them) and how many. */
  accept?: string;
  maxFiles?: number;
  /** The Budget block: its sections, currency and rules in percent (`budget.ts`). */
  budget?: BudgetConfig;
}

/** A tab of a template's page, holding fields. */
export interface TemplateTab {
  id: string;
  label: LocalizedText;
  icon?: string;
  fields: TemplateField[];
}

export interface DateRange {
  start: string;
  end: string;
}

export interface TableRow {
  id: string;
  cells: Record<string, string>;
}

/**
 * A person of a People field (a project team, a steering committee): as typed, or taken from
 * the people directory (`libraryLineageId`), with the role the template offers (an option id)
 * or typed when it offers none.
 */
export interface PeopleEntry {
  id: string;
  name: string;
  role: string;
  affiliation?: string;
  libraryLineageId?: string;
}

/** A file given for an expected file: one of the protocol's attachments. */
export interface FileRef {
  id: string;
  fileName: string;
}

export type FieldValue = string | number | boolean | string[] | DateRange | TableRow[] | FileRef[] | PeopleEntry[];

// ── Reading values ──

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => !!v && typeof v === "object" && !Array.isArray(v);
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const isIsoDate = (v: unknown): v is string => typeof v === "string" && ISO_DATE.test(v);
const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);

/** The value a protocol holds for a field, if it is one of the field's type; undefined otherwise. */
export function readFieldValue(field: TemplateField, raw: unknown): FieldValue | undefined {
  switch (field.type) {
    case "block":
      return undefined;
    case "text":
    case "markdown":
      return typeof raw === "string" ? raw : undefined;
    case "number":
      return typeof raw === "number" && Number.isFinite(raw) ? raw : undefined;
    case "date":
      return isIsoDate(raw) ? raw : undefined;
    case "date-range": {
      if (!isObj(raw)) return undefined;
      const range = { start: isIsoDate(raw.start) ? raw.start : "", end: isIsoDate(raw.end) ? raw.end : "" };
      return range.start || range.end ? range : undefined;
    }
    case "choice":
      return typeof raw === "string" && (field.options ?? []).some((o) => o.id === raw) ? raw : undefined;
    case "multi-choice": {
      const ids = new Set(strings(raw));
      const kept = (field.options ?? []).map((o) => o.id).filter((id) => ids.has(id));
      return Array.isArray(raw) ? kept : undefined;
    }
    case "yes-no":
      return typeof raw === "boolean" ? raw : undefined;
    case "list":
      return Array.isArray(raw) ? strings(raw) : undefined;
    case "people":
      return Array.isArray(raw)
        ? raw
            .filter((p): p is Record<string, unknown> => isObj(p) && typeof p.id === "string")
            .map((p) => ({
              id: p.id as string,
              name: typeof p.name === "string" ? p.name : "",
              role: typeof p.role === "string" ? p.role : "",
              ...(typeof p.affiliation === "string" && p.affiliation ? { affiliation: p.affiliation } : {}),
              ...(typeof p.libraryLineageId === "string" ? { libraryLineageId: p.libraryLineageId } : {}),
            }))
        : undefined;
    case "file":
      return Array.isArray(raw)
        ? raw.filter((f): f is FileRef => isObj(f) && typeof f.id === "string" && typeof f.fileName === "string").map((f) => ({ id: f.id, fileName: f.fileName }))
        : undefined;
    case "table": {
      if (!Array.isArray(raw)) return undefined;
      const columns = (field.columns ?? []).map((c) => c.id);
      return raw.filter(isObj).map((row, i) => {
        const cells: Record<string, string> = {};
        const source = isObj(row.cells) ? row.cells : {};
        for (const c of columns) if (typeof source[c] === "string") cells[c] = source[c] as string;
        return { id: typeof row.id === "string" && row.id ? row.id : `row-${i + 1}`, cells };
      });
    }
  }
}

/** Nothing written: no value, an empty text, no choice, no line, no row. */
export function isFieldEmpty(field: TemplateField, value: FieldValue | undefined): boolean {
  if (value === undefined) return true;
  switch (field.type) {
    case "text":
    case "markdown":
      return !(value as string).trim();
    case "date-range":
      return !(value as DateRange).start && !(value as DateRange).end;
    case "multi-choice":
    case "file":
      return (value as unknown[]).length === 0;
    case "people":
      return !(value as PeopleEntry[]).some((p) => p.name.trim());
    case "list":
      return !(value as string[]).some((s) => s.trim());
    case "table":
      return !(value as TableRow[]).some((r) => Object.values(r.cells).some((c) => c.trim()));
    default:
      return false;
  }
}

/** The protocol's values, as stored: a plain object, else none. */
export function parseFieldValues(raw: unknown): Record<string, unknown> | undefined {
  return isObj(raw) ? raw : undefined;
}

// ── Checks ──

/** Words in a text, as a call for projects counts them. */
export function countWords(text: string): number {
  return text.split(/\s+/).filter(Boolean).length;
}

/** A text field's counter: what it holds against its limit; null when it has none. */
export function textCounter(field: TemplateField, value: string): { count: number; max: number; unit: "characters" | "words"; over: boolean } | null {
  if (field.type !== "text" && field.type !== "markdown") return null;
  if (field.maxWords) {
    const count = countWords(value);
    return { count, max: field.maxWords, unit: "words", over: count > field.maxWords };
  }
  if (field.maxLength) {
    const count = value.length;
    return { count, max: field.maxLength, unit: "characters", over: count > field.maxLength };
  }
  return null;
}

/** A number outside its bounds: which one it passes; null when it is within them. */
export function numberOutOfRange(field: TemplateField, value: number | undefined): "min" | "max" | null {
  if (value === undefined) return null;
  if (field.min !== undefined && value < field.min) return "min";
  if (field.max !== undefined && value > field.max) return "max";
  return null;
}

// ── Writing values out ──

/** A date (YYYY-MM-DD) as people read it in the language. */
export function formatFieldDate(iso: string, locale: string): string {
  if (!isIsoDate(iso)) return "";
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString(locale === "en" ? "en-GB" : "fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
}

/** A text of the template in one language, else in the other. */
export function fieldText(text: LocalizedText | undefined, locale: string): string {
  if (!text) return "";
  const lang = asLabelLanguage(locale);
  return text[lang]?.trim() || LABEL_LANGUAGES.map((l) => text[l]?.trim()).find(Boolean) || "";
}

/** A number with its decimals and unit. */
export function formatFieldNumber(field: Pick<TemplateField, "decimals" | "unit">, value: number, locale: string): string {
  const n = value.toLocaleString(locale === "en" ? "en-GB" : "fr-FR", field.decimals !== undefined ? { minimumFractionDigits: field.decimals, maximumFractionDigits: field.decimals } : { maximumFractionDigits: 10 });
  return field.unit ? `${n} ${field.unit}` : n;
}

/** A role as written out: the template's choice in the language, or as typed. */
export function roleLabel(field: TemplateField, role: string, locale: string): string {
  return fieldText(field.options?.find((o) => o.id === role)?.label, locale) || role;
}

/** The people of a People field, one line each: name, role, affiliation. */
export function peopleLines(field: TemplateField, people: PeopleEntry[], locale: string): string[] {
  return people
    .filter((p) => p.name.trim())
    .map((p) => [p.name.trim(), roleLabel(field, p.role, locale), p.affiliation?.trim()].filter(Boolean).join(" — "));
}

/** A table cell as written out: a date in words, yes / no, a number in the language. */
export function tableCellText(column: TableColumn, cell: string | undefined, t: (key: string) => string, locale: string): string {
  const v = (cell ?? "").trim();
  if (!v) return "";
  if (column.type === "date") return formatFieldDate(v, locale) || v;
  if (column.type === "yes-no") return v === "true" ? t("sd.fields.yes") : v === "false" ? t("sd.fields.no") : v;
  if (column.type === "number") {
    const n = Number(v);
    return Number.isFinite(n) ? formatFieldNumber({}, n, locale) : v;
  }
  return v;
}

/**
 * A value as one line of text, for a document or a table cell. A Markdown text is given as
 * written (the document renders it), a list one item per line, a table is not one line:
 * exporters write it as a table (`tableCellText`).
 */
export function fieldValueText(field: TemplateField, value: FieldValue | undefined, t: (key: string) => string, locale: string): string {
  if (value === undefined || isFieldEmpty(field, value)) return "";
  const option = (id: string) => fieldText(field.options?.find((o) => o.id === id)?.label, locale) || id;
  switch (field.type) {
    case "text":
    case "markdown":
      return (value as string).trim();
    case "number":
      return formatFieldNumber(field, value as number, locale);
    case "date":
      return formatFieldDate(value as string, locale);
    case "date-range": {
      const { start, end } = value as DateRange;
      return `${formatFieldDate(start, locale) || "…"} → ${formatFieldDate(end, locale) || "…"}`;
    }
    case "choice":
      return option(value as string);
    case "multi-choice":
      return (value as string[]).map(option).join(", ");
    case "yes-no":
      return value ? t("sd.fields.yes") : t("sd.fields.no");
    case "list":
      return (value as string[]).map((s) => s.trim()).filter(Boolean).join("\n");
    case "file":
      return (value as FileRef[]).map((f) => f.fileName).join(", ");
    case "people":
      return peopleLines(field, value as PeopleEntry[], locale).join("\n");
    case "table":
    case "block":
      return "";
  }
}

// ── Reading a template's fields from a file ──

/** Ids a protocol stores values under, and option and column ids: letters, digits, `-`, `_`. */
export const FIELD_ID = /^[A-Za-z0-9][A-Za-z0-9_-]*$/;

const str = (v: unknown) => (typeof v === "string" ? v : "");
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : undefined);
const positive = (v: unknown) => {
  const n = num(v);
  return n !== undefined && n > 0 ? Math.floor(n) : undefined;
};

/** A text of the template from a file: a string is the same in both languages. */
export function readLocalizedText(v: unknown): LocalizedText {
  if (typeof v === "string") return { fr: v, en: v };
  if (!isObj(v)) return {};
  const out: LocalizedText = {};
  for (const l of LABEL_LANGUAGES) if (typeof v[l] === "string") out[l] = v[l] as string;
  return out;
}

export const hasLocalizedText = (text: LocalizedText | undefined) => !!text && LABEL_LANGUAGES.some((l) => text[l]?.trim());

/** Items with a valid, unique id, each read by `read`; the others dropped. */
function uniqueById<T extends { id: string }>(raw: unknown, read: (o: Obj) => T | null): T[] {
  const out: T[] = [];
  for (const item of Array.isArray(raw) ? raw : []) {
    if (!isObj(item) || !FIELD_ID.test(str(item.id)) || out.some((x) => x.id === item.id)) continue;
    const read_ = read(item);
    if (read_) out.push(read_);
  }
  return out;
}

const labelOr = (v: unknown, id: string): LocalizedText => {
  const text = readLocalizedText(v);
  return hasLocalizedText(text) ? text : { fr: id, en: id };
};

/** The widths a field or a block can take, narrowest first: its share of a line. */
export const FIELD_WIDTHS = ["quarter", "third", "half", "full"] as const;
export type FieldWidth = (typeof FIELD_WIDTHS)[number];

export function isFieldWidth(v: unknown): v is FieldWidth {
  return (FIELD_WIDTHS as readonly unknown[]).includes(v);
}

/**
 * One field of a template from a file, made safe: a known type, an id, a label (its id when it
 * has none), options and columns with unique ids, numbers where numbers are expected. Null
 * when it is not a field.
 */
export function parseTemplateField(raw: unknown): TemplateField | null {
  if (!isObj(raw) || !FIELD_ID.test(str(raw.id))) return null;
  if (raw.type === "block") {
    if (!isBlockId(raw.block)) return null;
    const block: TemplateField = { id: str(raw.id), type: "block", block: raw.block, label: readLocalizedText(raw.label) };
    // A block half wide by default keeps "full" when set so; another block needs no "full".
    const half = !!blockSpec(raw.block).half;
    if (isFieldWidth(raw.width) && (raw.width !== "full" || half)) block.width = raw.width;
    else if (!isFieldWidth(raw.width) && half) block.width = "half";
    if (raw.block === BUDGET_BLOCK) block.budget = readBudgetConfig(raw.budget);
    return block;
  }
  // A tied field has its target's type, whatever the file says.
  const target = isFieldTarget(raw.target) ? raw.target : undefined;
  const typeName = target ? targetSpec(target).type : str(raw.type);
  if (!(FIELD_TYPES as readonly string[]).includes(typeName)) return null;
  const type = typeName as FieldType;
  const field: TemplateField = { id: str(raw.id), type, label: labelOr(raw.label, str(raw.id)) };
  if (target) field.target = target;
  if (!target && typeof raw.tag === "string" && TAG_PATTERN.test(raw.tag) && !RESERVED_TAGS.has(raw.tag)) field.tag = raw.tag;
  if (raw.hideLabel === true) field.hideLabel = true;
  const help = readLocalizedText(raw.help);
  const placeholder = readLocalizedText(raw.placeholder);
  if (hasLocalizedText(help)) field.help = help;
  if (hasLocalizedText(placeholder)) field.placeholder = placeholder;
  if (raw.required === true) field.required = true;
  if (isFieldWidth(raw.width) && raw.width !== "full") field.width = raw.width;
  if (type === "text" || type === "markdown") {
    const defaultValue = readLocalizedText(raw.defaultValue);
    if (hasLocalizedText(defaultValue)) field.defaultValue = defaultValue;
    const maxLength = positive(raw.maxLength);
    const maxWords = positive(raw.maxWords);
    if (maxLength) field.maxLength = maxLength;
    if (maxWords) field.maxWords = maxWords;
  }
  if (type === "number") {
    if (str(raw.unit).trim()) field.unit = str(raw.unit).trim();
    const min = num(raw.min);
    const max = num(raw.max);
    if (min !== undefined) field.min = min;
    if (max !== undefined && (min === undefined || max >= min)) field.max = max;
    const decimals = num(raw.decimals);
    if (decimals !== undefined && decimals >= 0 && decimals <= 10) field.decimals = Math.floor(decimals);
  }
  if (type === "people") {
    // The roles offered; none: a role is typed.
    const roles = uniqueById(raw.options, (o) => ({ id: str(o.id), label: labelOr(o.label, str(o.id)) }));
    if (roles.length) field.options = roles;
    const minRows = positive(raw.minRows);
    const maxRows = positive(raw.maxRows);
    if (minRows) field.minRows = minRows;
    if (maxRows && (!minRows || maxRows >= minRows)) field.maxRows = maxRows;
  }
  if (type === "choice" || type === "multi-choice") {
    field.options = uniqueById(raw.options, (o) => ({ id: str(o.id), label: labelOr(o.label, str(o.id)) }));
    // A tied choice offers its target's choices, no other.
    const fixed = target ? targetSpec(target).options : undefined;
    if (fixed) field.options = fixed.map((id) => field.options?.find((o) => o.id === id) ?? { id, label: { fr: id, en: id } });
    if (raw.display === "chips" || raw.display === "list") field.display = raw.display;
  }
  if (type === "file") {
    const accept = str(raw.accept)
      .split(",")
      .map((x) => x.trim())
      .filter((x) => /^(\.[A-Za-z0-9]+|[a-z]+\/[a-z0-9.+*-]+)$/.test(x));
    if (accept.length) field.accept = accept.join(",");
    const maxFiles = positive(raw.maxFiles);
    if (maxFiles) field.maxFiles = maxFiles;
  }
  if (type === "table") {
    field.columns = uniqueById(raw.columns, (c) => ({
      id: str(c.id),
      label: labelOr(c.label, str(c.id)),
      type: (TABLE_COLUMN_TYPES as readonly string[]).includes(str(c.type)) ? (c.type as TableColumnType) : "text",
    }));
    if (!field.columns.length) return null;
    const minRows = positive(raw.minRows);
    const maxRows = positive(raw.maxRows);
    if (minRows) field.minRows = minRows;
    if (maxRows && (!minRows || maxRows >= minRows)) field.maxRows = maxRows;
  }
  return field;
}

/**
 * A page's fields from a file, dropping those whose id the template already uses (`taken`,
 * filled as fields are kept: an id names one value in the protocol).
 */
export function parseTemplateFields(raw: unknown, taken: Set<string>): TemplateField[] {
  const out: TemplateField[] = [];
  for (const item of Array.isArray(raw) ? raw : []) {
    const field = parseTemplateField(item);
    if (!field || taken.has(field.id)) continue;
    // A block, or a tied field's target, comes once in a template.
    const once = itemKey(field);
    if (once && taken.has(once)) continue;
    taken.add(field.id);
    if (once) taken.add(once);
    // A tag names one field: a second one with it keeps none.
    if (field.tag && taken.has(`tag:${field.tag}`)) delete field.tag;
    else if (field.tag) taken.add(`tag:${field.tag}`);
    out.push(field);
  }
  return out;
}

/**
 * Whether a list of fields takes the page's height while it is edited: texts only, at least
 * one long (its editor grows to fill it).
 */
export function listFills(items: readonly TemplateField[]): boolean {
  return items.some((f) => f.type === "markdown") && items.every((f) => f.type === "markdown" || f.type === "text" || f.type === "choice");
}

/** The key that keeps a block or a target to one place in a template; null for a field of its own. */
export function itemKey(field: Pick<TemplateField, "block" | "target">): string | null {
  return field.block ? `block:${field.block}` : field.target ? `target:${field.target}` : null;
}

/** A field of the template's own: not a block, not tied to the protocol's data. */
export function isOwnField(field: TemplateField): boolean {
  return field.type !== "block" && !field.target;
}

// ── Completion (calls for projects) ──

export type FieldProblem = "required" | "over-limit" | "out-of-range" | "too-few-rows" | "too-many-rows" | "too-many-files";

/** What keeps a field from being complete, as a call for projects reads it; none when it is. */
export function fieldProblems(field: TemplateField, raw: unknown): FieldProblem[] {
  const value = readFieldValue(field, raw);
  const out: FieldProblem[] = [];
  if (field.required && isFieldEmpty(field, value)) out.push("required");
  if (typeof value === "string" && textCounter(field, value)?.over) out.push("over-limit");
  if (field.type === "number" && numberOutOfRange(field, value as number | undefined)) out.push("out-of-range");
  if (field.type === "people" && Array.isArray(value)) {
    const named = (value as PeopleEntry[]).filter((p) => p.name.trim()).length;
    if (field.minRows !== undefined && named < field.minRows && (field.required || named > 0)) out.push("too-few-rows");
    if (field.maxRows !== undefined && named > field.maxRows) out.push("too-many-rows");
  }
  if (field.type === "file" && field.maxFiles !== undefined && Array.isArray(value) && value.length > field.maxFiles) out.push("too-many-files");
  if (field.type === "table" && Array.isArray(value)) {
    const rows = (value as TableRow[]).filter((r) => Object.values(r.cells).some((c) => c.trim())).length;
    if (field.minRows !== undefined && rows < field.minRows && (field.required || rows > 0)) out.push("too-few-rows");
    if (field.maxRows !== undefined && rows > field.maxRows) out.push("too-many-rows");
  }
  return out;
}

export interface Completion {
  /** Required fields, and how many of them are written. */
  required: number;
  filled: number;
  /** Every field with something to fix. */
  problems: { field: TemplateField; problems: FieldProblem[] }[];
}

/** How complete a list of fields is. */
export function fieldsCompletion(fields: readonly TemplateField[], values: Record<string, unknown> | undefined): Completion {
  const out: Completion = { required: 0, filled: 0, problems: [] };
  for (const field of fields) {
    const raw = values?.[field.id];
    if (field.required) {
      out.required++;
      if (!isFieldEmpty(field, readFieldValue(field, raw))) out.filled++;
    }
    const problems = fieldProblems(field, raw);
    if (problems.length) out.problems.push({ field, problems });
  }
  return out;
}
