/**
 * A protocol changed as the site changes it, without a browser: a section replaced, or a
 * template's fields filled, in one language (the other language's texts kept, `protocol-texts.ts`),
 * its status history and `updatedAt` stamped, then read back through the site's own reader. What
 * the reader would drop or change is refused, with its paths: what the agent sends is what is
 * stored. Pure: the reading and the writing are `protocol-io.ts`'s.
 */
import { createDefaultProtocol } from "@/lib/study-designer/defaults";
import { readStoredProjectList } from "@/lib/study-designer/persistence";
import { localizedText, protocolTemplate, templateFields, type ProtocolTemplate } from "@/lib/study-designer/protocol-template";
import { withStatusHistory } from "@/lib/study-designer/protocol-statuses";
import { commitView, protocolView } from "@/lib/study-designer/protocol-texts";
import { numberOutOfRange, readFieldValue, isFieldEmpty, type TemplateField } from "@/lib/study-designer/template-fields";
import { targetUpdate, targetValue } from "@/lib/study-designer/template-builtins";
import type { StudyProtocol } from "@/lib/study-designer/types";

export type Language = "fr" | "en";

/** The parts of a protocol an agent replaces, with what each holds, for a model that knows nothing of Study Designer. */
export const SECTIONS = {
  name: "string. The protocol's working name (the acronym usually names it; may be empty).",
  generalInfo: "object. Identity: acronym, title, description (a few lines), authors, studyType, studyObjective, startDate/endDate (YYYY-MM-DD), version, status (an id of the instance's statuses).",
  badges: "array. Tags on the protocol's card ({ id, label, color, category? }).",
  context: "object { content }: the scientific context and rationale, Markdown.",
  objectives: "object: primaryObjective, secondaryObjectives[], primaryEndpoint, secondaryEndpoints[] (texts).",
  criteria: "object: the eligibility criteria as a tree, a root group { id, type: 'group', operator: 'AND'|'OR', children[] } of criteria (age, sex, death, period, duration, care site, concept with values, free text) and nested groups; exclusion is a criterion's or group's flag.",
  conceptSets: "array. The OMOP concept sets the protocol uses ({ id, name, expression: { items: [{ concept: { conceptId, conceptName, vocabularyId, domainId, conceptCode, standardConcept }, isExcluded, includeDescendants, includeMapped }] } }).",
  variables: "array. The variables collected, each from a concept set (variableType 'concept_set', conceptSetId) or computed (age, sex, durations), with role, dataType, temporal anchor and time window, aggregate function, unit.",
  anchors: "array. Temporal anchors (index dates) the variables' windows are measured from.",
  statisticalUnit: "string: 'patient' | 'visit' | 'visit_detail' | 'event'. What one row of the analysis is.",
  eventDescription: "string. When the unit is 'event': what an event is.",
  analysis: "object { software, analyses[] }: the planned statistical analyses.",
  sampleSize: "object { content }: the sample size and its justification, Markdown.",
  missingData: "object { content }: how missing data are handled, Markdown.",
  timeline: "object { projectStartDate, projectEndDate, phases[] }: the project's phases.",
  dataSources: "object { studyDesign: 'monocentric'|'multicentric'|'', description }.",
  schema: "object: the data model the SQL is generated for (OMOP CDM by default) and its table mapping.",
  regulatory: "object { regulatoryProcedures }: the regulatory framework, Markdown.",
  references: "array. Bibliographic references (type, title, authors, journal, year, doi…).",
  citationStyle: "string: 'vancouver' | 'apa' | 'harvard' | 'ama' | 'ieee' | 'chicago' | 'mla' | 'nature'.",
  dataCollection: "object { columns[] }: the data collection table's own columns (identifiers, dates), in order.",
  scripts: "array. The Scripts page's SQL files, once edited ({ id, name, generated?, sql? }); absent while they are the generated ones.",
  readme: "object { fr?, en? }: the Summary's README in each language, Markdown.",
  license: "object { id: 'CC-BY-4.0'|'CC-BY-SA-4.0'|'CC0-1.0'|'custom', name?, text? }.",
  tasks: "array. The Summary's to-do list ({ id, text, done }).",
  notes: "string. The Summary's working notes.",
  budget: "object. The budget's lines and rates, when the template has a Budget field.",
} as const satisfies Partial<Record<keyof StudyProtocol, string>>;

export type SectionKey = keyof typeof SECTIONS;
export const SECTION_KEYS = Object.keys(SECTIONS) as SectionKey[];

/** A change the site would not store as sent, or that names what does not exist. */
export class EditError extends Error {
  constructor(
    message: string,
    readonly problems: string[] = [],
  ) {
    super(problems.length ? `${message}\n- ${problems.join("\n- ")}` : message);
  }
}

export interface EditStamp {
  language: Language;
  /** Who changes it, for the status history: the account's display name. */
  by: string;
  at: string;
}

const kind = (v: unknown) => (v === null ? "null" : Array.isArray(v) ? "array" : typeof v);
const article = (k: string) => (/^[aeiou]/.test(k) ? `an ${k}` : `a ${k}`);
const sameJson = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** The paths of `written` that `actual` does not hold as written (a value dropped or changed), at most `limit`. */
export function changedPaths(written: unknown, actual: unknown, path = "", out: string[] = [], limit = 20): string[] {
  if (out.length >= limit) return out;
  if (Array.isArray(written)) {
    if (!Array.isArray(actual)) out.push(`${path || "(value)"}: an array was written, ${kind(actual)} kept`);
    else if (actual.length !== written.length) out.push(`${path || "(value)"}: ${written.length} items written, ${actual.length} kept`);
    else written.forEach((w, i) => changedPaths(w, actual[i], `${path}[${i}]`, out, limit));
    return out;
  }
  if (written && typeof written === "object") {
    if (!actual || typeof actual !== "object" || Array.isArray(actual)) {
      out.push(`${path || "(value)"}: an object was written, ${kind(actual)} kept`);
      return out;
    }
    for (const [key, w] of Object.entries(written)) {
      if (w === undefined) continue;
      changedPaths(w, (actual as Record<string, unknown>)[key], path ? `${path}.${key}` : key, out, limit);
    }
    return out;
  }
  if (!sameJson(written, actual)) out.push(`${path || "(value)"}: ${JSON.stringify(written)} written, ${actual === undefined ? "nothing" : JSON.stringify(actual)} kept`);
  return out;
}

/** The protocol as the site reads it back (migrated and repaired, `persistence.ts`); null if it cannot be read. */
export function readBack(protocol: StudyProtocol): StudyProtocol | null {
  return readStoredProjectList([structuredClone(protocol)]).projects[0] ?? null;
}

function stamped(stored: StudyProtocol, view: StudyProtocol, next: StudyProtocol, stamp: EditStamp): StudyProtocol {
  const committed = commitView(stored, view, { ...next, updatedAt: stamp.at }, stamp.language);
  return withStatusHistory(stored, committed, stamp.at, stamp.by);
}

/** The stored protocol with one section replaced by `value`, as the page in `language` writes it. */
export function replaceSection(stored: StudyProtocol, section: string, value: unknown, stamp: EditStamp): StudyProtocol {
  if (!(section in SECTIONS)) throw new EditError(`"${section}" is not a section an agent writes. Sections: ${SECTION_KEYS.join(", ")}.`);
  const key = section as SectionKey;
  const shape = createDefaultProtocol()[key];
  if (shape !== undefined && value !== null && kind(shape) !== kind(value)) {
    throw new EditError(`The section "${key}" is ${article(kind(shape))}, not ${article(kind(value))}: ${SECTIONS[key]}`);
  }
  const view = protocolView(stored, stamp.language);
  const next = { ...view } as Record<string, unknown>;
  if (value === null) {
    if (shape !== undefined) throw new EditError(`The section "${key}" cannot be removed, only emptied.`);
    delete next[key];
  } else next[key] = value;
  const protocol = stamped(stored, view, next as unknown as StudyProtocol, stamp);
  const back = readBack(protocol);
  if (!back) throw new EditError(`The protocol could not be read back with this "${key}".`);
  if (value !== null) {
    const problems = changedPaths(value, protocolView(back, stamp.language)[key], key);
    if (problems.length) throw new EditError(`Study Designer would not store this "${key}" as written (call get_protocol_format for its shape):`, problems);
  }
  return protocol;
}

// ── The template's own fields ──

/** What a field of that type takes, in words. */
export function fieldExpects(field: TemplateField, language: Language): string {
  switch (field.type) {
    case "text":
      return "a string";
    case "markdown":
      return "a string (Markdown)";
    case "number":
      return `a number${field.unit ? ` in ${field.unit}` : ""}${field.min !== undefined ? `, at least ${field.min}` : ""}${field.max !== undefined ? `, at most ${field.max}` : ""}`;
    case "date":
      return "a date, YYYY-MM-DD";
    case "date-range":
      return 'an object { "start": "YYYY-MM-DD", "end": "YYYY-MM-DD" }';
    case "choice":
      return `one option id among: ${(field.options ?? []).map((o) => `"${o.id}" (${localizedText(o.label, language)})`).join(", ")}`;
    case "multi-choice":
      return `an array of option ids among: ${(field.options ?? []).map((o) => `"${o.id}" (${localizedText(o.label, language)})`).join(", ")}`;
    case "yes-no":
      return "true or false";
    case "list":
      return "an array of strings";
    case "table":
      return `an array of rows { "id": string, "cells": { ${(field.columns ?? []).map((c) => `"${c.id}": string (${localizedText(c.label, language)}, ${c.type})`).join(", ")} } }`;
    case "people":
      return 'an array of { "id": string, "name": string, "role": string, "affiliation"?: string }';
    case "file":
      return "files attached in Study Designer (not written by an agent)";
    case "block":
      return "nothing: a block of the app, written through its section";
  }
}

/** The stored protocol with its template's fields set (`values`, by field id; null empties one). */
export function setFields(stored: StudyProtocol, values: Record<string, unknown>, stamp: EditStamp): StudyProtocol {
  const template: ProtocolTemplate = protocolTemplate(stored);
  const fields = new Map(templateFields(template).map((f) => [f.id, f]));
  const view = protocolView(stored, stamp.language);
  let next: StudyProtocol = { ...view, fields: { ...(view.fields ?? {}) } };
  const problems: string[] = [];
  for (const [id, raw] of Object.entries(values)) {
    const field = fields.get(id);
    if (!field) {
      problems.push(`${id}: the template has no such field (get_template_fields lists them)`);
      continue;
    }
    if (field.type === "block" || field.type === "file") {
      problems.push(`${id}: ${fieldExpects(field, stamp.language)}`);
      continue;
    }
    const value = raw === null ? undefined : readFieldValue(field, raw);
    // A multiple choice is kept in the template's order of its options: another order is the same answer.
    const asSent = field.type === "multi-choice" && Array.isArray(raw) && Array.isArray(value) ? [...raw].sort() : raw;
    const asKept = field.type === "multi-choice" && Array.isArray(value) ? [...value].sort() : value;
    if (raw !== null && (value === undefined || !sameJson(asKept, asSent))) {
      problems.push(`${id}: expects ${fieldExpects(field, stamp.language)}; got ${JSON.stringify(raw)}`);
      continue;
    }
    if (field.type === "number" && typeof value === "number" && numberOutOfRange(field, value)) {
      problems.push(`${id}: expects ${fieldExpects(field, stamp.language)}; got ${value}`);
      continue;
    }
    if (field.target) {
      const { section, data } = targetUpdate(next, field.target, value);
      next = { ...next, [section]: data };
    } else if (value === undefined) {
      delete next.fields![id];
    } else {
      next.fields![id] = value;
    }
  }
  if (problems.length) throw new EditError("Nothing was written:", problems);
  const protocol = stamped(stored, view, next, stamp);
  if (!readBack(protocol)) throw new EditError("The protocol could not be read back with these values.");
  return protocol;
}

/** The template's own pages and their fields, each with what it takes and the protocol's value. */
export function fieldsOverview(protocol: StudyProtocol, language: Language) {
  const template = protocolTemplate(protocol);
  const view = protocolView(protocol, language);
  const values = view.fields ?? {};
  return template.sections.map((page) => ({
    page: page.id,
    title: localizedText(page.label, language),
    fields: (page.tabs ? page.tabs.flatMap((t) => t.fields) : (page.fields ?? [])).map((field) => {
      const raw = field.target ? targetValue(view, field.target) : values[field.id];
      const value = field.type === "block" ? undefined : readFieldValue(field, raw);
      return {
        id: field.id,
        label: localizedText(field.label, language),
        type: field.type,
        ...(field.block ? { block: field.block } : {}),
        ...(field.target ? { storedIn: field.target } : {}),
        ...(field.required ? { required: true } : {}),
        ...(field.help ? { help: localizedText(field.help, language) } : {}),
        expects: fieldExpects(field, language),
        ...(field.type === "block" ? {} : { filled: !isFieldEmpty(field, value), value: value ?? null }),
      };
    }),
  }));
}

// ── An overview ──

/** How much a section holds, in a few words. */
function holds(value: unknown): string {
  if (value === undefined || value === null) return "absent";
  if (typeof value === "string") return value.trim() ? `${value.trim().split(/\s+/).length} words` : "empty";
  if (Array.isArray(value)) return `${value.length} item${value.length === 1 ? "" : "s"}`;
  if (typeof value === "object") {
    const filled = Object.entries(value).filter(([, v]) => (typeof v === "string" ? v.trim() !== "" : Array.isArray(v) ? v.length > 0 : v !== null && v !== undefined && v !== ""));
    return filled.length ? `filled: ${filled.map(([k]) => k).join(", ")}` : "empty";
  }
  return JSON.stringify(value);
}

function countCriteria(node: unknown): number {
  if (!node || typeof node !== "object") return 0;
  const children = (node as { children?: unknown[] }).children;
  return Array.isArray(children) ? children.reduce<number>((n, c) => n + (c && typeof c === "object" && "children" in c ? countCriteria(c) : 1), 0) : 0;
}

export function protocolOverview(protocol: StudyProtocol, language: Language) {
  const view = protocolView(protocol, language);
  const template = protocolTemplate(view);
  const info = view.generalInfo;
  const fields = fieldsOverview(protocol, language).flatMap((p) => p.fields).filter((f) => f.type !== "block");
  const sections: Record<string, string> = {};
  for (const key of SECTION_KEYS) if (key !== "generalInfo" && key !== "name") sections[key] = holds(view[key]);
  sections.criteria = `${countCriteria(view.criteria)} criteria`;
  return {
    id: view.id,
    name: view.name,
    acronym: info?.acronym ?? "",
    title: info?.title ?? "",
    description: info?.description ?? "",
    status: info?.status ?? "",
    version: info?.version ?? "",
    studyType: info?.studyType ?? "",
    authors: (info?.authors ?? []).length,
    badges: (view.badges ?? []).map((b) => b.label),
    template: { id: template.id, name: localizedText(template.name, language), version: template.version },
    templateFields: { filled: fields.filter((f) => f.filled).length, total: fields.length, required: fields.filter((f) => f.required && !f.filled).map((f) => f.id) },
    sections,
    updatedAt: view.updatedAt,
  };
}
