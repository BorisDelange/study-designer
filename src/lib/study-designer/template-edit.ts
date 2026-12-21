import { generateId } from "./defaults";
import { LABEL_LANGUAGES, type LabelLanguage } from "./localized-labels";
import {
  DEFAULT_TEMPLATE,
  fieldsPage,
  pageFields,
  PAGE_ID,
  SUMMARY_SECTION,
  templateFields,
  type FieldsTemplateSection,
  type LocalizedText,
  type ProtocolTemplate,
  type TemplateGroup,
  type TemplateSection,
} from "./protocol-template";
import { BUILTIN_SECTION_IDS, type GroupHue } from "./sections-config";
import { FIELD_ID, itemKey, type FieldType, type TemplateField, type TemplateTab } from "./template-fields";
import { BUDGET_BLOCK, EXPORT_BLOCK, IDENTITY_BLOCK, type BlockId, type FieldTarget } from "./template-builtins";
import { defaultBudgetConfig } from "./budget";
import type { SectionId } from "./types";

/**
 * The template editor's operations: each takes a template and gives the changed one, never
 * touching the one given. The screen calls them; an MCP tool would call the same ones
 * (docs/planning/protocol-templates-plan.md, *MCP*). `checkTemplate` lists what stops a
 * template from being usable.
 */

const clone = (t: ProtocolTemplate): ProtocolTemplate => structuredClone(t);

/** The page every template keeps, last: where a protocol leaves the browser. */
export const LOCKED_PAGE: SectionId = "export";

/** An id not yet in `taken`, from `base`: "base", "base-2"… */
export function freeId(base: string, taken: Iterable<string>): string {
  const used = new Set(taken);
  const slug =
    base
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "item";
  let id = slug;
  for (let i = 2; used.has(id); i++) id = `${slug}-${i}`;
  return id;
}

/** A text with one language set (the others as they were). */
export function withText(text: LocalizedText | undefined, lang: LabelLanguage, value: string): LocalizedText {
  return { ...(text ?? {}), [lang]: value };
}

// ── Groups ──

export function addGroup(t: ProtocolTemplate, label: LocalizedText, hue: GroupHue = "slate"): { template: ProtocolTemplate; id: string } {
  const next = clone(t);
  const id = freeId(label.en || label.fr || "group", next.groups.map((g) => g.id));
  next.groups.push({ id, label, hue });
  return { template: next, id };
}

export function updateGroup(t: ProtocolTemplate, id: string, changes: Partial<Omit<TemplateGroup, "id">>): ProtocolTemplate {
  const next = clone(t);
  next.groups = next.groups.map((g) => (g.id === id ? { ...g, ...changes } : g));
  return next;
}

/** Whether these fields hold the export block, which every template keeps. */
const holdsExport = (fields: readonly TemplateField[]): boolean => fields.some((f) => f.block === EXPORT_BLOCK);

/** Whether a page is the locked page or holds the export block, wherever a file placed it. */
const keepsExport = (page: TemplateSection): boolean => page.id === LOCKED_PAGE || holdsExport(pageFields(page));

/**
 * Deletes a group and every page in it. Not the last group, nor one holding the locked page
 * (*Backup & export*, every template's) or the export block.
 */
export function removeGroup(t: ProtocolTemplate, id: string): ProtocolTemplate {
  if (!canRemoveGroup(t, id)) return t;
  const next = clone(t);
  next.groups = next.groups.filter((g) => g.id !== id);
  next.sections = next.sections.filter((s) => s.group !== id);
  return next;
}

export function canRemoveGroup(t: ProtocolTemplate, id: string): boolean {
  return t.groups.length > 1 && !t.sections.some((s) => s.group === id && keepsExport(s));
}

export function moveGroup(t: ProtocolTemplate, id: string, toIndex: number): ProtocolTemplate {
  const next = clone(t);
  const from = next.groups.findIndex((g) => g.id === id);
  if (from < 0) return t;
  const [group] = next.groups.splice(from, 1);
  next.groups.splice(Math.max(0, Math.min(toIndex, next.groups.length)), 0, group);
  return next;
}

// ── Pages ──

/** The keys of the blocks and tied fields the template has (`itemKey`). */
function usedItemKeys(t: ProtocolTemplate): Set<string> {
  return new Set(templateFields(t).map(itemKey).filter((k): k is string => k !== null));
}

/**
 * The app's pages the template does not have yet, which *+* can add: the default template's
 * pages whose id is free and whose blocks and tied fields the template does not hold elsewhere.
 */
export function unusedBuiltinPages(t: ProtocolTemplate): string[] {
  const used = usedItemKeys(t);
  return DEFAULT_TEMPLATE.sections
    .filter((page) => !t.sections.some((s) => s.id === page.id) && pageFields(page).every((f) => !used.has(itemKey(f) ?? "")))
    .map((page) => page.id);
}

/** The app's blocks no template starts with, as a template adds them: the budget, with its default settings. */
function extraAppItems(): TemplateField[] {
  return [{ id: "budget", type: "block", block: BUDGET_BLOCK, label: { fr: "Budget", en: "Budget" }, budget: defaultBudgetConfig() }];
}

/** The app's blocks and tied fields the template does not hold yet, which *+ Field* can add (the default template's, in its order, then the budget). */
export function unusedAppItems(t: ProtocolTemplate): TemplateField[] {
  const used = usedItemKeys(t);
  return [...templateFields(DEFAULT_TEMPLATE), ...extraAppItems()].filter((f) => {
    const key = itemKey(f);
    return key !== null && !used.has(key);
  });
}

/** Every id the template uses for a page, a tab or a field (they share the URL and `protocol.fields`). */
function usedIds(t: ProtocolTemplate): string[] {
  return [
    ...BUILTIN_SECTION_IDS,
    ...t.sections.map((s) => s.id),
    ...t.sections.flatMap((s) => [...(s.tabs ?? []).map((x) => x.id), ...pageFields(s).map((f) => f.id)]),
  ];
}

/**
 * Adds a page at the end of a group: one of the template's own (empty), or one of the app's,
 * as the default template has it (its fields' ids made free, its blocks and tied fields the
 * template holds elsewhere left out).
 */
export function addPage(
  t: ProtocolTemplate,
  group: string,
  page: { kind: "fields"; label: LocalizedText } | { kind: "builtin"; id: string },
): { template: ProtocolTemplate; id: string } {
  const next = clone(t);
  let section: TemplateSection;
  if (page.kind === "builtin") {
    const source = fieldsPage(DEFAULT_TEMPLATE, page.id);
    if (!source || next.sections.some((s) => s.id === page.id) || page.id === SUMMARY_SECTION) return { template: t, id: page.id };
    const used = usedItemKeys(next);
    // The page keeps the default's ids; a field's changes only if another field has it.
    const taken = templateFields(next).map((f) => f.id);
    const copy = (fields: TemplateField[]) =>
      fields
        .filter((f) => !used.has(itemKey(f) ?? ""))
        .map((f) => {
          const id = taken.includes(f.id) ? freeId(f.id, taken) : f.id;
          taken.push(id);
          return { ...structuredClone(f), id };
        });
    section = { ...structuredClone(source), group, ...(source.tabs ? { tabs: source.tabs.map((tab) => ({ ...tab, fields: copy(tab.fields) })) } : { fields: copy(source.fields ?? []) }) };
  } else {
    section = { kind: "fields", id: freeId(page.label.en || page.label.fr || "page", usedIds(next)), group, label: page.label, fields: [] };
  }
  // Before the locked last page when it is in this group, else after the group's last page.
  const inGroup = next.sections.map((s, i) => (s.group === group ? i : -1)).filter((i) => i >= 0);
  const lockedAt = next.sections.findIndex((s) => s.id === LOCKED_PAGE && s.group === group);
  const at = lockedAt >= 0 ? lockedAt : inGroup.length ? inGroup[inGroup.length - 1] + 1 : next.sections.length;
  next.sections.splice(at, 0, section);
  return { template: next, id: section.id };
}

export function updatePage(t: ProtocolTemplate, id: string, changes: Partial<Omit<FieldsTemplateSection, "id" | "kind">>): ProtocolTemplate {
  const next = clone(t);
  next.sections = next.sections.map((s) => {
    if (s.id !== id) return s;
    const page = { ...s, ...changes } as FieldsTemplateSection;
    // A value left undefined removes the option.
    for (const k of Object.keys(page) as (keyof FieldsTemplateSection)[]) if (page[k] === undefined) delete page[k];
    return page;
  });
  return next;
}

/** Whether a page can go: not *Backup & export*, nor a page holding the export block. */
export function canRemovePage(t: ProtocolTemplate, id: string): boolean {
  const page = t.sections.find((s) => s.id === id);
  return !!page && !keepsExport(page);
}

/** Removes a page; *Backup & export*, and any page holding the export block, stay. */
export function removePage(t: ProtocolTemplate, id: string): ProtocolTemplate {
  if (!canRemovePage(t, id)) return t;
  const next = clone(t);
  next.sections = next.sections.filter((s) => s.id !== id);
  return next;
}

/**
 * Moves a page into a group, before the page `beforeId` (or at the group's end). The locked
 * last page does not move, and nothing goes after it in its group.
 */
export function movePage(t: ProtocolTemplate, id: string, group: string, beforeId?: string): ProtocolTemplate {
  if (id === LOCKED_PAGE || id === beforeId) return t;
  const next = clone(t);
  const from = next.sections.findIndex((s) => s.id === id);
  if (from < 0 || !next.groups.some((g) => g.id === group)) return t;
  const [page] = next.sections.splice(from, 1);
  page.group = group;
  let at = beforeId ? next.sections.findIndex((s) => s.id === beforeId) : -1;
  if (at < 0) {
    const inGroup = next.sections.map((s, i) => (s.group === group ? i : -1)).filter((i) => i >= 0);
    const lockedAt = next.sections.findIndex((s) => s.id === LOCKED_PAGE && s.group === group);
    at = lockedAt >= 0 ? lockedAt : inGroup.length ? inGroup[inGroup.length - 1] + 1 : next.sections.length;
  }
  next.sections.splice(at, 0, page);
  return next;
}

// ── Tabs ──

function editPage(t: ProtocolTemplate, pageId: string, edit: (page: FieldsTemplateSection) => void): ProtocolTemplate {
  const next = clone(t);
  const page = next.sections.find((s): s is FieldsTemplateSection => s.kind === "fields" && s.id === pageId);
  if (!page) return t;
  edit(page);
  return next;
}

/**
 * Adds a tab to a page. A page without tabs gets two: its fields go in the first, named
 * `firstLabel`, the new one is empty.
 */
export function addTab(t: ProtocolTemplate, pageId: string, label: LocalizedText, firstLabel: LocalizedText): { template: ProtocolTemplate; id: string } {
  let id = "";
  const template = editPage(t, pageId, (page) => {
    const taken = usedIds(t);
    if (!page.tabs) {
      const first = freeId(firstLabel.en || firstLabel.fr || "tab", taken);
      page.tabs = [{ id: first, label: firstLabel, fields: page.fields ?? [] }];
      taken.push(first);
      delete page.fields;
    }
    id = freeId(label.en || label.fr || "tab", taken);
    page.tabs.push({ id, label, fields: [] });
  });
  return { template, id };
}

export function updateTab(t: ProtocolTemplate, pageId: string, tabId: string, changes: Partial<Omit<TemplateTab, "id" | "fields">>): ProtocolTemplate {
  return editPage(t, pageId, (page) => {
    page.tabs = page.tabs?.map((x) => (x.id === tabId ? { ...x, ...changes } : x));
  });
}

/** Whether a tab can go: not one holding the export block. */
export function canRemoveTab(t: ProtocolTemplate, pageId: string, tabId: string): boolean {
  const tab = fieldsPage(t, pageId)?.tabs?.find((x) => x.id === tabId);
  return !!tab && !holdsExport(tab.fields);
}

/** Removes a tab and its fields, unless it holds the export block. The last tab left gives its fields back to the page. */
export function removeTab(t: ProtocolTemplate, pageId: string, tabId: string): ProtocolTemplate {
  if (!canRemoveTab(t, pageId, tabId)) return t;
  return editPage(t, pageId, (page) => {
    if (!page.tabs) return;
    page.tabs = page.tabs.filter((x) => x.id !== tabId);
    if (page.tabs.length <= 1) {
      page.fields = page.tabs[0]?.fields ?? [];
      delete page.tabs;
    }
  });
}

export function moveTab(t: ProtocolTemplate, pageId: string, tabId: string, toIndex: number): ProtocolTemplate {
  return editPage(t, pageId, (page) => {
    if (!page.tabs) return;
    const from = page.tabs.findIndex((x) => x.id === tabId);
    if (from < 0) return;
    const [tab] = page.tabs.splice(from, 1);
    page.tabs.splice(Math.max(0, Math.min(toIndex, page.tabs.length)), 0, tab);
  });
}

// ── Fields ──

/** The list of fields a page (or one of its tabs) holds, to change in place. */
function fieldList(page: FieldsTemplateSection, tabId: string | null): TemplateField[] | undefined {
  if (page.tabs) return page.tabs.find((x) => x.id === (tabId ?? page.tabs?.[0]?.id))?.fields;
  page.fields ??= [];
  return page.fields;
}

/** A new field of a type, with what its type needs to be usable (two choices, two columns). */
export function newField(type: FieldType, id: string, label: LocalizedText, defaults: { option: LocalizedText; column: LocalizedText }): TemplateField {
  const field: TemplateField = { id, type, label };
  const numbered = (text: LocalizedText, n: number): LocalizedText => Object.fromEntries(LABEL_LANGUAGES.map((l) => [l, `${text[l] ?? ""} ${n}`.trim()]));
  if (type === "choice" || type === "multi-choice") field.options = [1, 2].map((n) => ({ id: `option-${n}`, label: numbered(defaults.option, n) }));
  if (type === "table") field.columns = [1, 2].map((n) => ({ id: `column-${n}`, label: numbered(defaults.column, n), type: "text" as const }));
  return field;
}

/** Adds a field to a page (its tab `tabId`, the first when null) at `index` (the end when absent). */
export function addField(
  t: ProtocolTemplate,
  pageId: string,
  tabId: string | null,
  type: FieldType,
  label: LocalizedText,
  defaults: { option: LocalizedText; column: LocalizedText },
  index?: number,
): { template: ProtocolTemplate; id: string } {
  const id = freeId(label.en || label.fr || type, usedIds(t));
  const template = editPage(t, pageId, (page) => {
    const list = fieldList(page, tabId);
    if (!list) return;
    list.splice(index === undefined ? list.length : Math.max(0, Math.min(index, list.length)), 0, newField(type, id, label, defaults));
  });
  return { template, id };
}

/**
 * Adds one of the app's blocks or tied fields to a page, as the default template has it (its
 * id made free); nothing when the template already holds it.
 */
export function addAppItem(t: ProtocolTemplate, pageId: string, tabId: string | null, item: { block: BlockId } | { target: FieldTarget }, index?: number): { template: ProtocolTemplate; id: string } | null {
  const source = [...templateFields(DEFAULT_TEMPLATE), ...extraAppItems()].find((f) => ("block" in item ? f.block === item.block : f.target === item.target));
  if (!source || usedItemKeys(t).has(itemKey(source) ?? "")) return null;
  const fieldIds = templateFields(t).map((f) => f.id);
  const id = fieldIds.includes(source.id) ? freeId(source.id, fieldIds) : source.id;
  const template = editPage(t, pageId, (page) => {
    const list = fieldList(page, tabId);
    if (!list) return;
    list.splice(index === undefined ? list.length : Math.max(0, Math.min(index, list.length)), 0, { ...structuredClone(source), id });
  });
  return { template, id };
}

/** Where a field is: its page, its tab (null without tabs) and its place. */
export function findField(t: ProtocolTemplate, fieldId: string): { page: FieldsTemplateSection; tabId: string | null; index: number; field: TemplateField } | null {
  for (const s of t.sections) {
    const lists: [string | null, TemplateField[]][] = s.tabs ? s.tabs.map((x) => [x.id, x.fields]) : [[null, s.fields ?? []]];
    for (const [tabId, list] of lists) {
      const index = list.findIndex((f) => f.id === fieldId);
      if (index >= 0) return { page: s, tabId, index, field: list[index] };
    }
  }
  return null;
}

/** Changes a field. Its id may change only to a free one (values are stored under it). */
export function updateField(t: ProtocolTemplate, fieldId: string, changes: Partial<TemplateField>): ProtocolTemplate {
  const at = findField(t, fieldId);
  if (!at) return t;
  if (changes.id !== undefined && changes.id !== fieldId && (!FIELD_ID.test(changes.id) || usedIds(t).includes(changes.id))) return t;
  return editPage(t, at.page.id, (page) => {
    const list = fieldList(page, at.tabId)!;
    const next = { ...list[at.index], ...changes } as TemplateField;
    // A value left undefined removes the option.
    for (const k of Object.keys(next) as (keyof TemplateField)[]) if (next[k] === undefined) delete next[k];
    list[at.index] = next;
  });
}

export function removeField(t: ProtocolTemplate, fieldId: string): ProtocolTemplate {
  const at = findField(t, fieldId);
  // The export block stays: it is how a protocol leaves the browser.
  if (!at || at.field.block === EXPORT_BLOCK) return t;
  return editPage(t, at.page.id, (page) => {
    fieldList(page, at.tabId)!.splice(at.index, 1);
  });
}

/** Moves a field to a page and tab, at `index` (within its own list: the place it takes). */
export function moveField(t: ProtocolTemplate, fieldId: string, pageId: string, tabId: string | null, index: number): ProtocolTemplate {
  const at = findField(t, fieldId);
  if (!at || (at.field.block === EXPORT_BLOCK && pageId !== at.page.id)) return t;
  const next = clone(t);
  const fromPage = next.sections.find((s) => s.id === at.page.id)!;
  const [field] = fieldList(fromPage, at.tabId)!.splice(at.index, 1);
  const toPage = next.sections.find((s) => s.id === pageId);
  const list = toPage && fieldList(toPage, tabId);
  if (!list) return t;
  list.splice(Math.max(0, Math.min(index, list.length)), 0, field);
  return next;
}

// ── The check ──

export type TemplateProblem =
  | { kind: "no-export-page" }
  | { kind: "no-identity-page" }
  | { kind: "page-id"; page: string }
  | { kind: "missing-text"; lang: LabelLanguage; target: "template" | "group" | "page" | "tab" | "field" | "option" | "column"; page?: string; id: string }
  | { kind: "no-options"; page: string; id: string }
  | { kind: "empty-group"; id: string }
  | { kind: "no-tag"; page: string; id: string };

/**
 * What stops the template from being usable, or leaves it half written: the export block
 * (*Backup & export*) and the identity block (the protocol's acronym and title) must be there; every name written in both
 * languages; a choice must offer choices; a group with no page shows nothing; a field of the
 * template's own with no export tag is in no export (`untaggedField`).
 */
export function checkTemplate(t: ProtocolTemplate): TemplateProblem[] {
  const problems: TemplateProblem[] = [];
  const items = templateFields(t);
  if (!items.some((f) => f.block === EXPORT_BLOCK)) problems.push({ kind: "no-export-page" });
  if (!items.some((f) => f.block === IDENTITY_BLOCK)) problems.push({ kind: "no-identity-page" });
  const missing = (text: LocalizedText | undefined, target: Extract<TemplateProblem, { kind: "missing-text" }>["target"], id: string, page?: string) => {
    for (const lang of LABEL_LANGUAGES) if (!text?.[lang]?.trim()) problems.push({ kind: "missing-text", lang, target, id, ...(page ? { page } : {}) });
  };
  missing(t.name, "template", t.id);
  for (const g of t.groups) {
    missing(g.label, "group", g.id);
    if (!t.sections.some((s) => s.group === g.id)) problems.push({ kind: "empty-group", id: g.id });
  }
  for (const s of t.sections) {
    if (!PAGE_ID.test(s.id) || s.id === SUMMARY_SECTION) problems.push({ kind: "page-id", page: s.id });
    missing(s.label, "page", s.id, s.id);
    for (const tab of s.tabs ?? []) missing(tab.label, "tab", tab.id, s.id);
    for (const f of pageFields(s)) {
      // A block is named by the app.
      if (f.type === "block") continue;
      missing(f.label, "field", f.id, s.id);
      if ((f.type === "choice" || f.type === "multi-choice") && !f.options?.length) problems.push({ kind: "no-options", page: s.id, id: f.id });
      for (const o of f.options ?? []) missing(o.label, "option", `${f.id}/${o.id}`, s.id);
      for (const c of f.columns ?? []) missing(c.label, "column", `${f.id}/${c.id}`, s.id);
      if (untaggedField(f)) problems.push({ kind: "no-tag", page: s.id, id: f.id });
    }
  }
  return problems;
}

/** A field of the template's own (not a block, not tied to the app's data) with no export tag: no export writes it. */
export function untaggedField(f: Pick<TemplateField, "block" | "target" | "tag" | "type">): boolean {
  return f.type !== "block" && !f.block && !f.target && !f.tag?.trim();
}

/** Problems that keep a template from being published (the rest are warnings). */
export function blockingProblems(problems: TemplateProblem[]): TemplateProblem[] {
  return problems.filter((p) => p.kind === "no-export-page" || p.kind === "no-identity-page" || p.kind === "page-id" || p.kind === "no-options");
}
