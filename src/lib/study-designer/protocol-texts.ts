import { asLabelLanguage, LABEL_LANGUAGES, type LabelLanguage } from "./localized-labels";
import { pageFields, protocolTemplate } from "./protocol-template";
import { FIELD_TARGETS, type BlockId, type FieldTarget } from "./template-builtins";
import type { TemplateField } from "./template-fields";
import type { CriteriaTreeNode, StudyDesignerAction, StudyDesignerState, StudyProtocol } from "./types";

/**
 * A protocol's free texts in each language (its title, its description, its sections' texts, its
 * template's text fields, its tables' text cells and its people's affiliations, its criteria's and
 * budget lines' notes, its data collection columns' labels, its tasks…), as Linkr keeps a text in
 * each language. Codes, numbers, dates, SQL, concepts and the acronym are not texts of a language,
 * nor a variable's `customConceptName` (no page writes it any more).
 *
 * The protocol keeps each text where the app reads it (`context.content`…): the English one, else
 * the French one, the value software reads. Beside it, `texts` holds each language's, by key
 * (`context.content`, `criteria.<id>.label`, `fields.<id>`). The app shows and edits the protocol
 * in the page's language through a view (`protocolView`): each text in that language, else in the
 * other one (a fallback, which the page says, `fallbackFields`); what the page changes is written
 * in its language (`commitView`). A text of before, with no language, stands for both until one
 * is written: it is kept as the other language's.
 *
 * The variables', anchors', analyses' and phases' names and descriptions had their languages
 * first (`translations`, `localized-labels.ts`) and keep them.
 */

/** A text, or a list of texts (the secondary objectives), of one language. */
export type TextValue = string | string[];

/** Each language's texts, by key. */
export type ProtocolTexts = Partial<Record<LabelLanguage, Record<string, TextValue>>>;

/** A step of a text's path: a property, or an array's item by its id. */
type Step = string | { id: string };

/** A free text of the protocol: its key in `texts`, where the protocol keeps it, the template field that shows it. */
export interface TextEntry {
  key: string;
  path: Step[];
  /** The template's field that shows it: tied to that data, the block holding it, or the template's own field; or the app's own page (the Summary's tasks). */
  holder: { target: FieldTarget } | { block: BlockId } | { field: string } | { page: string };
  /** Its name, for a text of a block (the title of the identity block); others take their field's label. */
  labelKey?: string;
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

function getIn(root: unknown, path: Step[]): unknown {
  let at: unknown = root;
  for (const step of path) {
    if (typeof step === "string") at = isObj(at) ? at[step] : undefined;
    else at = Array.isArray(at) ? at.find((x) => isObj(x) && x.id === step.id) : undefined;
    if (at === undefined) return undefined;
  }
  return at;
}

/** The object with the value at `path` replaced (copied along the path); unchanged when the path leads nowhere. */
function setIn<T>(root: T, path: Step[], value: unknown): T {
  if (path.length === 0) return value as T;
  const [step, ...rest] = path;
  if (typeof step === "string") {
    if (!isObj(root)) return root;
    if (rest.length && root[step] === undefined) return root;
    return { ...root, [step]: setIn(root[step], rest, value) } as T;
  }
  if (!Array.isArray(root)) return root;
  const i = root.findIndex((x) => isObj(x) && x.id === step.id);
  if (i < 0) return root;
  const next = [...root];
  next[i] = setIn(root[i], rest, value);
  return next as T;
}

/** The items of a list that have an id, a list read from a file being anything. */
const byId = (list: unknown): { id: string }[] => (Array.isArray(list) ? list.filter((x): x is { id: string } => isObj(x) && typeof x.id === "string") : []);

const TEXT_TARGETS = (Object.keys(FIELD_TARGETS) as FieldTarget[]).filter((k) => {
  const type = FIELD_TARGETS[k].type;
  return (type === "markdown" || type === "list") && k !== "analysis.software";
});

function criteriaEntries(node: CriteriaTreeNode, path: Step[], out: TextEntry[]): void {
  if (!isObj(node) || typeof node.id !== "string") return;
  if (node.kind === "group") {
    out.push({ key: `criteria.${node.id}.label`, path: [...path, "label"], holder: { block: "criteria" }, labelKey: "sd.nav.criteria" });
    // A tree read from a file is repaired on import (`protocol-shape.ts`); one in memory may still be odd.
    for (const child of Array.isArray(node.children) ? node.children : []) {
      if (isObj(child) && typeof child.id === "string") criteriaEntries(child, [...path, "children", { id: child.id }], out);
    }
  } else if (node.type === "text") {
    out.push({ key: `criteria.${node.id}.description`, path: [...path, "config", "description"], holder: { block: "criteria" }, labelKey: "sd.nav.criteria" });
  }
}

/** The template's own fields, whose values the protocol keeps in `fields`. */
function ownFields(protocol: StudyProtocol): TemplateField[] {
  return protocolTemplate(protocol)
    .sections.flatMap((page) => pageFields(page))
    .filter((f) => f.type !== "block" && !f.target);
}

/** A People field's affiliations, by person (`fields.<field>.<person>.affiliation`); a name is a name. */
function peopleEntries(protocol: StudyProtocol, field: TemplateField, out: TextEntry[]): void {
  const people = protocol.fields?.[field.id];
  if (!Array.isArray(people)) return;
  for (const person of people) {
    if (isObj(person) && typeof person.id === "string") out.push({ key: `fields.${field.id}.${person.id}.affiliation`, path: ["fields", field.id, { id: person.id }, "affiliation"], holder: { field: field.id } });
  }
}

/** A table field's text cells, by row id (`fields.<field>.<row>.<column>`). */
function tableCellEntries(protocol: StudyProtocol, field: TemplateField, out: TextEntry[]): void {
  const rows = protocol.fields?.[field.id];
  if (!Array.isArray(rows)) return;
  const columns = (field.columns ?? []).filter((c) => c.type === "text");
  for (const row of rows) {
    if (!isObj(row) || typeof row.id !== "string") continue;
    for (const c of columns) out.push({ key: `fields.${field.id}.${row.id}.${c.id}`, path: ["fields", field.id, { id: row.id }, "cells", c.id], holder: { field: field.id } });
  }
}

/** The protocol's free texts, each where the protocol keeps it. */
export function textEntries(protocol: StudyProtocol): TextEntry[] {
  const out: TextEntry[] = [
    { key: "generalInfo.title", path: ["generalInfo", "title"], holder: { block: "identity" }, labelKey: "sd.generalInfo.studyTitle" },
    { key: "generalInfo.description", path: ["generalInfo", "description"], holder: { block: "identity" }, labelKey: "sd.generalInfo.description" },
    { key: "generalInfo.studyTypeOther", path: ["generalInfo", "studyTypeOther"], holder: { block: "study-type" }, labelKey: "sd.generalInfo.studyTypeOther" },
    { key: "generalInfo.studyObjectiveOther", path: ["generalInfo", "studyObjectiveOther"], holder: { block: "study-objective" }, labelKey: "sd.generalInfo.studyObjectiveOther" },
    ...TEXT_TARGETS.map((target) => ({ key: target, path: target.split("."), holder: { target } })),
  ];
  if (protocol.criteria) criteriaEntries(protocol.criteria, ["criteria"], out);
  for (const line of protocol.budget?.lines ?? []) out.push({ key: `budget.${line.id}.note`, path: ["budget", "lines", { id: line.id }, "note"], holder: { block: "budget" }, labelKey: "sd.cost.note" });
  // A data collection column's label (empty: the built-in column's translated label); its name is an identifier.
  for (const c of byId(protocol.dataCollection?.columns)) out.push({ key: `dataCollection.${c.id}.label`, path: ["dataCollection", "columns", { id: c.id }, "label"], holder: { block: "data-collection" }, labelKey: "sd.nav.dataCollection" });
  // The Summary's to-do list.
  for (const task of byId(protocol.tasks)) out.push({ key: `tasks.${task.id}.text`, path: ["tasks", { id: task.id }, "text"], holder: { page: "summary" } });
  for (const f of ownFields(protocol)) {
    if (f.type === "text" || f.type === "markdown" || f.type === "list") out.push({ key: `fields.${f.id}`, path: ["fields", f.id], holder: { field: f.id } });
    else if (f.type === "table") tableCellEntries(protocol, f, out);
    else if (f.type === "people") peopleEntries(protocol, f, out);
  }
  return out;
}

const otherLanguage = (l: LabelLanguage): LabelLanguage => (l === "fr" ? "en" : "fr");

const isText = (v: unknown): v is TextValue => typeof v === "string" || (Array.isArray(v) && v.every((x) => typeof x === "string"));

/** Whether a text holds something (a list: one item that does). */
const written = (v: TextValue | undefined): boolean => (typeof v === "string" ? v.trim() !== "" : !!v && v.some((x) => x.trim() !== ""));

const sameText = (a: unknown, b: unknown): boolean => JSON.stringify(a ?? "") === JSON.stringify(b ?? "");

/** The texts as stored: each language's, a text or a list of texts by key; undefined when none. */
export function readProtocolTexts(raw: unknown): ProtocolTexts | undefined {
  if (!isObj(raw)) return undefined;
  const out: ProtocolTexts = {};
  for (const l of LABEL_LANGUAGES) {
    const texts = raw[l];
    if (!isObj(texts)) continue;
    const kept = Object.fromEntries(Object.entries(texts).filter(([, v]) => isText(v))) as Record<string, TextValue>;
    if (Object.keys(kept).length) out[l] = kept;
  }
  return Object.keys(out).length ? out : undefined;
}

/**
 * The text a page in `locale` shows: its own, else the other language's (a fallback), else the
 * protocol's value (a text of before, standing for both). A text written empty is empty.
 */
function textIn(protocol: StudyProtocol, entry: TextEntry, lang: LabelLanguage): unknown {
  const own = protocol.texts?.[lang]?.[entry.key];
  if (own !== undefined) return own;
  const other = protocol.texts?.[otherLanguage(lang)]?.[entry.key];
  if (other !== undefined && written(other)) return other;
  return getIn(protocol, entry.path);
}

/** The protocol in the page's language: each free text in it, else in the other language. The same object when it holds none. */
export function protocolView(protocol: StudyProtocol, locale: string): StudyProtocol {
  if (!protocol.texts) return protocol;
  const lang = asLabelLanguage(locale);
  let view = protocol;
  for (const entry of textEntries(protocol)) {
    const shown = textIn(protocol, entry, lang);
    if (shown !== undefined && !sameText(shown, getIn(view, entry.path))) view = setIn(view, entry.path, shown);
  }
  return view;
}

// The app's stored protocols are never changed in place: each one's view is made once per language,
// so that a protocol left unchanged keeps the same view (its page does not render again).
const views = new WeakMap<StudyProtocol, Partial<Record<LabelLanguage, StudyProtocol>>>();

function storedView(protocol: StudyProtocol, locale: string): StudyProtocol {
  const lang = asLabelLanguage(locale);
  const cached = views.get(protocol)?.[lang];
  if (cached) return cached;
  const view = protocolView(protocol, lang);
  views.set(protocol, { ...views.get(protocol), [lang]: view });
  return view;
}

/**
 * The value the protocol keeps for software: the English text when it is written, else the
 * French one when it is, else what there is (one emptied in both is empty).
 */
function keptValue(texts: ProtocolTexts, key: string, fallback: unknown): unknown {
  const en = texts.en?.[key];
  const fr = texts.fr?.[key];
  if (en !== undefined && written(en)) return en;
  if (fr !== undefined && written(fr)) return fr;
  return en ?? fr ?? fallback;
}

/**
 * The protocol a page in `locale` changed, as stored: `next` is what the page made of `view`
 * (the stored protocol's view in that language). A text it changed is written in that language;
 * one of before, with no language yet, is kept as the other's. The others keep their stored value.
 * Texts whose place is gone (a criterion deleted) go with it.
 */
export function commitView(stored: StudyProtocol, view: StudyProtocol, next: StudyProtocol, locale: string): StudyProtocol {
  const lang = asLabelLanguage(locale);
  const texts: ProtocolTexts = { fr: { ...stored.texts?.fr }, en: { ...stored.texts?.en } };
  let out = next;
  const entries = textEntries(next);
  for (const entry of entries) {
    const now = getIn(next, entry.path);
    const shown = getIn(view, entry.path);
    if (sameText(now, shown)) {
      // Unchanged here: the stored value, where there is one (not a new criterion's).
      const kept = getIn(stored, entry.path);
      if (kept !== undefined && !sameText(kept, now)) out = setIn(out, entry.path, kept);
      continue;
    }
    if (!isText(now) && now !== undefined) continue;
    const before = getIn(stored, entry.path);
    const hadLanguages = LABEL_LANGUAGES.some((l) => texts[l]![entry.key] !== undefined);
    if (!hadLanguages && isText(before) && written(before)) texts[otherLanguage(lang)]![entry.key] = before;
    texts[lang]![entry.key] = now ?? "";
    out = setIn(out, entry.path, keptValue(texts, entry.key, now));
  }
  // A text the page no longer lists (its field gone with a change of template) keeps its stored
  // value, unless the page changed it; its languages stay too (`withTexts`).
  const listed = new Set(entries.map((e) => e.key));
  for (const entry of textEntries(stored)) {
    if (listed.has(entry.key)) continue;
    const now = getIn(next, entry.path);
    const kept = getIn(stored, entry.path);
    if (now !== undefined && kept !== undefined && sameText(now, getIn(view, entry.path)) && !sameText(kept, now)) out = setIn(out, entry.path, kept);
  }
  return withTexts(out, texts, entries);
}

/**
 * A protocol made on a page in `locale` (a new one, its title and description typed there): its
 * texts are that language's, but for those it already holds in a language (a template's default).
 */
export function writtenIn(protocol: StudyProtocol, locale: string): StudyProtocol {
  const lang = asLabelLanguage(locale);
  const texts: ProtocolTexts = { fr: { ...protocol.texts?.fr }, en: { ...protocol.texts?.en } };
  const entries = textEntries(protocol);
  for (const entry of entries) {
    const value = getIn(protocol, entry.path);
    if (isText(value) && written(value) && LABEL_LANGUAGES.every((l) => texts[l]![entry.key] === undefined)) texts[lang]![entry.key] = value;
  }
  return withTexts(protocol, texts, entries);
}

/**
 * The protocol with the texts of its entries. A text of a template's own field the template no
 * longer has is kept while the protocol keeps that field's value (`fields`), as the value is.
 */
function withTexts(protocol: StudyProtocol, texts: ProtocolTexts, entries: TextEntry[]): StudyProtocol {
  const keys = new Set(entries.map((e) => e.key));
  const keeps = (key: string) => keys.has(key) || (key.startsWith("fields.") && protocol.fields?.[key.split(".")[1]] !== undefined);
  const kept: ProtocolTexts = {};
  for (const l of LABEL_LANGUAGES) {
    const own = Object.fromEntries(Object.entries(texts[l] ?? {}).filter(([k]) => keeps(k)));
    if (Object.keys(own).length) kept[l] = own;
  }
  const { texts: _old, ...rest } = protocol;
  return Object.keys(kept).length ? { ...rest, texts: kept } : rest;
}

/** The app's state as a page in `locale` shows it: each protocol in its view. */
export function stateInLanguage(stored: StudyDesignerState, locale: string): StudyDesignerState {
  const projects = stored.projects.map((p) => storedView(p, locale));
  return projects.every((p, i) => p === stored.projects[i]) ? stored : { ...stored, projects };
}

/**
 * The app's reducer for a page in `locale`, on the stored state: an action that edits a protocol
 * (a section changed, the protocol replaced by the page) runs on its view, and what it changed is
 * written in that language (`commitView`); a protocol made there has its texts in it. The others
 * (an import, a duplicate, the navigation) run on the stored protocols.
 */
export function reduceInLanguage(reducer: (state: StudyDesignerState, action: StudyDesignerAction) => StudyDesignerState, stored: StudyDesignerState, action: StudyDesignerAction, locale: string): StudyDesignerState {
  if (action.type === "CREATE_PROJECT") return reducer(stored, { ...action, project: writtenIn(action.project, locale) });
  if (action.type !== "UPDATE_SECTION" && !(action.type === "REPLACE_PROJECT" && !action.asStored)) return reducer(stored, action);
  const id = action.type === "UPDATE_SECTION" ? action.projectId : action.project.id;
  const before = stored.projects.find((p) => p.id === id);
  if (!before) return reducer(stored, action);
  const view = storedView(before, locale);
  const next = reducer({ ...stored, projects: stored.projects.map((p) => (p.id === id ? view : p)) }, action);
  return { ...next, projects: next.projects.map((p) => (p.id === id && p !== view ? commitView(before, view, p, locale) : p.id === id ? before : p)) };
}

/** A text's holder as a key: `target:<target>`, `block:<block>`, `field:<id>` or `page:<page>`. */
const holderKey = (holder: TextEntry["holder"]): string =>
  "target" in holder ? `target:${holder.target}` : "block" in holder ? `block:${holder.block}` : "field" in holder ? `field:${holder.field}` : `page:${holder.page}`;

/** The key of what a template field holds, as `fallbackFields` names it. */
export function fieldHolderKey(field: TemplateField): string {
  if (field.type === "block") return `block:${field.block}`;
  return field.target ? `target:${field.target}` : `field:${field.id}`;
}

/**
 * The texts not written in `locale` that show the other language's: what holds each
 * (`fieldHolderKey`) and its name, when it has one of its own. The page names them.
 */
export function fallbackTexts(protocol: StudyProtocol, locale: string): { holder: string; labelKey?: string }[] {
  const lang = asLabelLanguage(locale);
  if (!protocol.texts) return [];
  const out: { holder: string; labelKey?: string }[] = [];
  for (const entry of textEntries(protocol)) {
    if (protocol.texts[lang]?.[entry.key] !== undefined) continue;
    const other = protocol.texts[otherLanguage(lang)]?.[entry.key];
    if (other !== undefined && written(other)) out.push({ holder: holderKey(entry.holder), labelKey: entry.labelKey });
  }
  return out;
}
