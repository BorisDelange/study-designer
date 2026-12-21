import { parseProtocolTemplate } from "./protocol-template";
import { appendToReadmes, readReadme } from "./readme";
import { readProtocolTexts } from "./protocol-texts";
import { parseProtocolLicense, parseProtocolTasks } from "./protocol-summary";
import { readBudget } from "./budget";
import { migratePerson } from "./person";
import type { StudyDesignerState, StudyProtocol } from "./types";
import { createDefaultProtocol, createInitialState, generateId } from "./defaults";
import { defaultProtocolFiles } from "./default-content";
import { adoptLegacyDataModels } from "./data-model-library";
import { normalizeDataCollection } from "./data-collection";
import { normalizeScripts } from "./scripts";
import { isLegacyStudyFile, legacyToProtocol } from "./legacy-import";
import { getStudyDesignerLabels } from "@/lib/i18n";

/** Where the protocol app keeps its state (`localStorage`). */
export const STORAGE_KEY = "linkr-study-designer";
const CURRENT_VERSION = 2;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function migrateProject(p: any): void {
  // v1 → v2: rename "ethics" key to "regulatory"
  if (p.ethics !== undefined && p.regulatory === undefined) {
    p.regulatory = p.ethics;
    delete p.ethics;
  }
  // Added fields, no version bump. A protocol saved before lineages takes its id as
  // its lineage: the id travelled with its backups, so two copies of the same old
  // backup, imported on two computers, still recognize each other.
  if (typeof p.lineageId !== "string" && typeof p.id === "string") {
    p.lineageId = p.id;
  }
  // Protocols saved before the description field get an empty one.
  if (p.generalInfo && typeof p.generalInfo.description !== "string") {
    p.generalInfo.description = "";
  }
  // Protocols saved before the Data collection page get the default columns, which the
  // export page used to propose; a malformed column list is repaired.
  if (isPlainObject(p)) p.dataCollection = normalizeDataCollection(p.dataCollection);
  // The Scripts page's files, once the user changed them; anything malformed is repaired.
  if (isPlainObject(p) && "scripts" in p) {
    const scripts = normalizeScripts(p.scripts);
    if (scripts) p.scripts = scripts;
    else delete p.scripts;
  }
  // The protocol's own template, once it has one; one that cannot be read leaves the
  // protocol on the default template rather than without sections.
  if (isPlainObject(p) && "template" in p) {
    const template = parseProtocolTemplate(p.template);
    if (template) p.template = template;
    else delete p.template;
  }
  // The Summary's README and licence, once written (added fields, no version bump).
  // Each language its own since READMEs have languages; one of before stands for both (`readme.ts`).
  if (isPlainObject(p) && "readme" in p) {
    const readme = readReadme(p.readme);
    if (readme) p.readme = readme;
    else delete p.readme;
  }
  // Its free texts in each language (`protocol-texts.ts`).
  if (isPlainObject(p) && "texts" in p) {
    const texts = readProtocolTexts(p.texts);
    if (texts) p.texts = texts;
    else delete p.texts;
  }
  // Custom sections went once templates could add pages: their text joins the README.
  if (isPlainObject(p) && "customSections" in p) {
    const readme = appendToReadmes(readReadme(p.readme), customSectionsMarkdown(p.customSections));
    if (readme) p.readme = readme;
    delete p.customSections;
  }
  if (isPlainObject(p) && "notes" in p && typeof p.notes !== "string") delete p.notes;
  if (isPlainObject(p) && "tasks" in p) p.tasks = parseProtocolTasks(p.tasks);
  if (isPlainObject(p) && "budget" in p) p.budget = readBudget(p.budget);
  // The values of the template's own fields: a plain object, else none.
  if (isPlainObject(p) && "fields" in p && !isPlainObject(p.fields)) delete p.fields;
  if (isPlainObject(p) && "license" in p) {
    const license = parseProtocolLicense(p.license);
    if (license) p.license = license;
    else delete p.license;
  }
  // Authors saved before affiliations were lines: their institution becomes the first one.
  if (isPlainObject(p) && isPlainObject(p.generalInfo) && Array.isArray(p.generalInfo.authors)) {
    p.generalInfo.authors = p.generalInfo.authors.map((a: unknown) => (isPlainObject(a) ? migratePerson(a) : a));
  }
  fillMissingFields(p);
}

/**
 * The custom sections of a protocol of before, as Markdown: each written one under its title
 * (a level-2 heading), in their order. Empty when none holds text.
 */
export function customSectionsMarkdown(raw: unknown): string {
  if (!Array.isArray(raw)) return "";
  return raw
    .filter(isPlainObject)
    .map((s, i) => ({ title: typeof s.title === "string" ? s.title.trim() : "", content: typeof s.content === "string" ? s.content.trim() : "", order: typeof s.order === "number" ? s.order : i }))
    .filter((s) => s.title || s.content)
    .sort((a, b) => a.order - b.order)
    .map((s) => [s.title ? `## ${s.title}` : "", s.content].filter(Boolean).join("\n\n"))
    .join("\n\n");
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/**
 * Gives a protocol saved by an older version the fields added since, with their default
 * value: each missing section, and each missing field of a section. Nothing that is
 * present is changed. The screens tolerate a missing field; the exports do not.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function fillMissingFields(p: any): void {
  if (!isPlainObject(p)) return;
  const defaults = createDefaultProtocol() as unknown as Record<string, unknown>;
  for (const [key, value] of Object.entries(defaults)) {
    if (key === "id" || key === "lineageId") continue;
    if (p[key] === undefined || p[key] === null) {
      p[key] = value;
    } else if (isPlainObject(value) && isPlainObject(p[key])) {
      for (const [field, fieldDefault] of Object.entries(value)) {
        if (p[key][field] === undefined || p[key][field] === null) p[key][field] = fieldDefault;
      }
    }
  }
}

/**
 * The protocols installed by default (`default-content.ts`: IMPACT, and the call for projects'
 * example), read as an imported file is, each under a new local id.
 */
export function defaultProtocols(): StudyProtocol[] {
  return defaultProtocolFiles().flatMap((file) => {
    try {
      return importProjectsJson(file).map((p) => ({ ...p, id: generateId() }));
    } catch {
      return [];
    }
  });
}

/** A browser's first state: the protocols installed by default. */
const firstState = () => createInitialState(defaultProtocols());

export function loadState(): StudyDesignerState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return firstState();
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.projects)) return firstState();

    parsed.view = "dashboard";
    if (parsed.editMode === undefined) parsed.editMode = false;

    // Run migrations on each project
    parsed.projects.forEach(migrateProject);
    // Data models (saved schemas) were kept in this state before they had their own
    // key (`data-model-library.ts`): moved there, then dropped from it. Kept while the
    // browser refuses to store them, so nothing is lost. No version bump: the
    // protocols are unchanged, and the move is decided on the field's presence.
    if ("customSchemaPresets" in parsed && adoptLegacyDataModels(parsed.customSchemaPresets)) {
      delete parsed.customSchemaPresets;
    }

    return parsed as StudyDesignerState;
  } catch {
    return firstState();
  }
}

/** Stores the state; throws when the browser refuses (private browsing, quota). */
export function storeState(state: StudyDesignerState): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...state, version: CURRENT_VERSION }));
}

export function saveState(state: StudyDesignerState): void {
  try {
    storeState(state);
  } catch (e) {
    console.warn("Failed to save study designer state:", e);
  }
}

/**
 * The protocols as stored, for a page that does not run the protocol app (the badge
 * categories count their badges). Read as saved, without the migrations `loadState`
 * runs: only fields every version kept (`badges`) should be relied on.
 */
export function readStoredProtocols(): StudyProtocol[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    return parsed && Array.isArray(parsed.projects) ? (parsed.projects as StudyProtocol[]) : [];
  } catch {
    return [];
  }
}

/**
 * Rewrites the stored protocols from a page that does not run the protocol app (a
 * badge category renamed), leaving the rest of the stored state as it was. Nothing
 * is written when `update` returns the same list. Throws when the browser refuses.
 */
export function updateStoredProtocols(update: (projects: StudyProtocol[]) => StudyProtocol[]): void {
  const raw = localStorage.getItem(STORAGE_KEY);
  const parsed = raw ? JSON.parse(raw) : null;
  if (!parsed || !Array.isArray(parsed.projects)) return;
  const next = update(parsed.projects);
  if (next === parsed.projects) return;
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...parsed, projects: next }));
}

export function clearState(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
}

export function exportProjectsJson(projects: StudyProtocol[]): string {
  return JSON.stringify({ version: CURRENT_VERSION, projects }, null, 2);
}

/**
 * The protocols of a JSON file: a backup (`{ version, projects }`), a bare array of
 * protocols, or a file of the previous Study Designer (`legacy-import.ts`), which
 * gives one protocol. `t` labels what that conversion adds (criteria groups, notes,
 * the custom section); French when omitted, the previous version's only language.
 */
export function importProjectsJson(json: string, t?: (key: string) => string): StudyProtocol[] {
  const parsed = JSON.parse(json);
  let projects: StudyProtocol[];
  if (parsed && Array.isArray(parsed.projects)) {
    projects = parsed.projects as StudyProtocol[];
  } else if (Array.isArray(parsed)) {
    projects = parsed as StudyProtocol[];
  } else if (isLegacyStudyFile(parsed)) {
    const labels = getStudyDesignerLabels("fr");
    projects = [legacyToProtocol(parsed, t ?? ((key) => labels[key] ?? key))];
  } else {
    throw new Error("Invalid import format");
  }
  projects.forEach(migrateProject);
  return projects;
}

export function exportSingleProjectJson(project: StudyProtocol): string {
  return JSON.stringify({ version: CURRENT_VERSION, projects: [project] }, null, 2);
}

export function downloadFile(content: string, filename: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
