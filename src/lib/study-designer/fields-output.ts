import { budgetTables } from "./budget-output";
import { localizedText, pageFields, type FieldsTemplateSection } from "./protocol-template";
import { BUDGET_BLOCK } from "./template-builtins";
import { fieldText, fieldValueText, isFieldEmpty, peopleLines, readFieldValue, tableCellText, type FileRef, type PeopleEntry, type TableRow, type TemplateField } from "./template-fields";

/**
 * A page of the template's own as the documents write it (report, Word, Markdown): its
 * written fields, in its tabs' order, each as a text, a Markdown text, a list or a table; the
 * Budget block as its tables (`budget-output.ts`). Fields left empty are left out, and so is a
 * tab, or the page, with nothing written.
 */

export type FieldOutput =
  | { id: string; label: string; kind: "text"; text: string }
  | { id: string; label: string; kind: "markdown"; text: string }
  | { id: string; label: string; kind: "list"; items: string[] }
  /** `strong`: the rows written in bold (a total); `numeric`: the columns at the right (amounts). */
  | { id: string; label: string; kind: "table"; headers: string[]; rows: string[][]; strong?: number[]; numeric?: number[] };

export interface PageOutput {
  id: string;
  title: string;
  /** One part per tab written in (`title` its name); one untitled part for a page without tabs. */
  parts: { title?: string; fields: FieldOutput[] }[];
}

function fieldOutput(field: TemplateField, raw: unknown, t: (key: string) => string, locale: string): FieldOutput | null {
  const value = readFieldValue(field, raw);
  if (isFieldEmpty(field, value)) return null;
  const label = fieldText(field.label, locale) || field.id;
  switch (field.type) {
    case "markdown":
      return { id: field.id, label, kind: "markdown", text: (value as string).trim() };
    case "list":
      return { id: field.id, label, kind: "list", items: (value as string[]).map((s) => s.trim()).filter(Boolean) };
    case "file":
      return { id: field.id, label, kind: "list", items: (value as FileRef[]).map((f) => f.fileName) };
    case "people":
      return { id: field.id, label, kind: "list", items: peopleLines(field, value as PeopleEntry[], locale) };
    case "table": {
      const columns = field.columns ?? [];
      const rows = (value as TableRow[]).filter((r) => Object.values(r.cells).some((c) => c.trim()));
      return {
        id: field.id,
        label,
        kind: "table",
        headers: columns.map((c) => fieldText(c.label, locale) || c.id),
        rows: rows.map((r) => columns.map((c) => tableCellText(c, r.cells[c.id], t, locale))),
      };
    }
    default:
      return { id: field.id, label, kind: "text", text: fieldValueText(field, value, t, locale) };
  }
}

/**
 * The page's written fields; null when nothing on it is written. `budget`, the protocol's (raw),
 * for a page holding the Budget block.
 */
export function fieldsPageOutput(page: FieldsTemplateSection, values: Record<string, unknown> | undefined, t: (key: string) => string, locale: string, budget?: unknown): PageOutput | null {
  const outputs = (f: TemplateField): FieldOutput[] => {
    if (f.block === BUDGET_BLOCK) return budgetTables(f.id, f.budget, budget, t, locale).map((x) => ({ ...x, kind: "table" as const }));
    const one = fieldOutput(f, values?.[f.id], t, locale);
    return one ? [one] : [];
  };
  const out = (fields: TemplateField[]) => fields.flatMap(outputs);
  const parts = page.tabs
    ? page.tabs.map((tab) => ({ title: localizedText(tab.label, locale) || tab.id, fields: out(tab.fields) }))
    : [{ fields: out(pageFields(page)) }];
  const written = parts.filter((p) => p.fields.length > 0);
  return written.length ? { id: page.id, title: localizedText(page.label, locale) || page.id, parts: written } : null;
}
