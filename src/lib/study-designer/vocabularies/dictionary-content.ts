/**
 * A data dictionary's content, read from a repository with the INDICATE layout
 * (`concept_sets/*.json`, one OHDSI concept set each, `units/…`, an optional
 * `config.json` naming it), and what syncing it into the browser would change.
 *
 * Same logic as Linkr's data dictionaries (a sync keyed on the set's
 * `metadata.uniqueId`, else its file; a set updated in place keeps its local
 * id), written for Study Designer.
 */
import type { ConceptSet, ConceptSetMetadata, ConceptSetTranslation } from "../types";
import { getConceptSetCategory, getConceptSetName, getConceptSetSubcategory, normalizeConceptSet } from "../concept-sets";
import { CONCEPT_SETS_DIR, RECOMMENDED_UNITS_FILE, UNIT_CONVERSIONS_FILE, isDictionaryFile } from "./dictionary-files";
import { randomUUID } from "../../random-uuid";

export const INDICATE_REPO = "https://github.com/indicate-eu/data-dictionary";
export const DEFAULT_BRANCH = "main";

/** A concept set as the repository holds it, before it gets a local id. */
export interface IncomingConceptSet {
  /** Path from the repository root, e.g. `concept_sets/12.json`. */
  sourcePath: string;
  uniqueId?: string;
  set: ConceptSet;
}

/** A concept set stored in the browser, inside one dictionary. */
export interface StoredConceptSet extends IncomingConceptSet {
  /** Local id, kept across syncs. */
  id: string;
  dictionaryId: string;
}

export interface UnitConversion {
  conceptId: number;
  sourceUnitConceptId: number;
  targetUnitConceptId: number;
  conversionFactor: number;
  offset?: number;
  conceptName?: string;
  sourceUnitCode?: string;
  targetUnitCode?: string;
}

export interface RecommendedUnit {
  conceptId: number;
  recommendedUnitConceptId: number;
  conceptName?: string;
  recommendedUnitCode?: string;
  recommendedUnitName?: string;
}

export interface DictionaryContent {
  conceptSets: IncomingConceptSet[];
  unitConversions: UnitConversion[];
  recommendedUnits: RecommendedUnit[];
  /** The commit read, for a repository; null for a ZIP. */
  commit: string | null;
  /** `config.json` title, to name a new dictionary. */
  title?: string;
}

/** A data dictionary installed in this browser. */
export interface DataDictionary {
  id: string;
  name: string;
  sourceRepo?: string;
  branch?: string;
  commit?: string | null;
  createdAt: string;
  syncedAt: string;
  conceptSetCount: number;
  unitConversionCount: number;
  recommendedUnitCount: number;
}

// ── Small readers ──

type Json = Record<string, unknown>;

function isObject(v: unknown): v is Json {
  return !!v && typeof v === "object" && !Array.isArray(v);
}

function text(v: unknown): string | undefined {
  if (typeof v === "string") return v.trim() ? v : undefined;
  if (typeof v === "number" && Number.isFinite(v)) return String(v);
  return undefined;
}

function finite(v: unknown): number | null {
  const n = typeof v === "string" && v.trim() !== "" ? Number(v) : v;
  return typeof n === "number" && Number.isFinite(n) ? n : null;
}

function parseJson(raw: string | undefined): unknown {
  if (raw === undefined) return undefined;
  try {
    return JSON.parse(raw);
  } catch {
    return undefined;
  }
}

/** `2.json` before `10.json`; never 0 for two different paths. */
export function naturalCompare(a: string, b: string): number {
  const ax = a.split(/(\d+)/);
  const bx = b.split(/(\d+)/);
  for (let i = 0; i < Math.max(ax.length, bx.length); i++) {
    const as = ax[i] ?? "";
    const bs = bx[i] ?? "";
    if (as === bs) continue;
    if (/^\d+$/.test(as) && /^\d+$/.test(bs) && Number(as) !== Number(bs)) return Number(as) - Number(bs);
    return as < bs ? -1 : 1;
  }
  return 0;
}

/** The file name without folder and extension: `concept_sets/12.json` → `12`. */
export function fileStem(path: string): string {
  return path.replace(/^.*\//, "").replace(/\.[^.]+$/, "");
}

// ── Concept set files ──

function readTranslation(v: unknown): ConceptSetTranslation | undefined {
  if (!isObject(v)) return undefined;
  return {
    name: text(v.name) ?? "",
    category: text(v.category) ?? "",
    subcategory: text(v.subcategory),
    shortDescription: text(v.shortDescription) ?? text(v.description),
    longDescription: text(v.longDescription),
  };
}

/** INDICATE writes `{ created: {name, url}, current: {name, url} }`; older files a name or `{name, url}`. */
function readOrganization(v: unknown): ConceptSetMetadata["organization"] {
  if (typeof v === "string") return v.trim() || undefined;
  if (!isObject(v)) return undefined;
  const org = isObject(v.current) ? v.current : isObject(v.created) ? v.created : v;
  const name = text(org.name);
  return name ? { name, url: text(org.url) } : undefined;
}

/**
 * One concept-set file as the app's `ConceptSet`. The id is the file's `id`, else
 * its name (`12.json` → `12`), so a set keeps the id it had in the INDICATE
 * catalog the app used before. Fields INDICATE writes at the top level (version,
 * author, dates, tags) move into `metadata`, where the app reads them.
 * Returns null for a file that is not a concept set.
 */
export function toConceptSet(raw: unknown, path: string): ConceptSet | null {
  if (!isObject(raw)) return null;
  const expression = isObject(raw.expression) ? raw.expression : null;
  const items = Array.isArray(expression?.items) ? expression.items : Array.isArray(raw.items) ? raw.items : null;
  if (!items) return null;

  const meta = isObject(raw.metadata) ? raw.metadata : {};
  const translationsRaw = isObject(meta.translations) ? meta.translations : {};
  const en = readTranslation(translationsRaw.en);
  const fr = readTranslation(translationsRaw.fr);
  const tags = [meta.tags, raw.tags].find((v): v is unknown[] => Array.isArray(v) && v.length > 0);

  const metadata: ConceptSetMetadata = {
    description: text(meta.description) ?? text(raw.description) ?? en?.shortDescription,
    version: text(meta.version) ?? text(raw.version),
    createdBy: text(meta.createdBy) ?? text(raw.createdBy),
    createdDate: text(meta.createdDate) ?? text(raw.createdDate),
    modifiedBy: text(meta.modifiedBy) ?? text(raw.modifiedBy),
    modifiedDate: text(meta.modifiedDate) ?? text(raw.modifiedDate),
    reviewStatus: text(meta.reviewStatus),
    tags: tags?.filter((t): t is string => typeof t === "string"),
    organization: readOrganization(meta.organization),
    translations: en || fr ? { ...(en ? { en } : {}), ...(fr ? { fr } : {}) } : undefined,
    createdByDetails: isObject(meta.createdByDetails) ? (meta.createdByDetails as ConceptSetMetadata["createdByDetails"]) : undefined,
    uniqueId: text(meta.uniqueId),
    sourceRepo: text(meta.sourceRepo),
  };
  const cleanMetadata = Object.fromEntries(
    Object.entries(metadata).filter(([, v]) => v !== undefined),
  ) as ConceptSetMetadata;

  return normalizeConceptSet({
    id: text(raw.id) ?? fileStem(path),
    name: text(raw.name) ?? en?.name ?? fr?.name ?? fileStem(path),
    expression: { items },
    metadata: cleanMetadata,
  });
}

// ── Unit files ──

/** Unit rows come from outside: a row whose ids or factor are not numbers is dropped. */
export function readUnitConversions(rows: unknown): UnitConversion[] {
  if (!Array.isArray(rows)) return [];
  const out: UnitConversion[] = [];
  for (const r of rows) {
    if (!isObject(r)) continue;
    const conceptId = finite(r.conceptId);
    const sourceUnitConceptId = finite(r.sourceUnitConceptId);
    const targetUnitConceptId = finite(r.targetUnitConceptId);
    const conversionFactor = finite(r.conversionFactor);
    const offset = r.offset === undefined || r.offset === null ? undefined : finite(r.offset);
    if (conceptId === null || sourceUnitConceptId === null || targetUnitConceptId === null) continue;
    if (conversionFactor === null || offset === null) continue;
    out.push({
      conceptId,
      sourceUnitConceptId,
      targetUnitConceptId,
      conversionFactor,
      ...(offset !== undefined ? { offset } : {}),
      conceptName: text(r.conceptName),
      sourceUnitCode: text(r.sourceUnitCode),
      targetUnitCode: text(r.targetUnitCode),
    });
  }
  return out;
}

export function readRecommendedUnits(rows: unknown): RecommendedUnit[] {
  if (!Array.isArray(rows)) return [];
  const out: RecommendedUnit[] = [];
  for (const r of rows) {
    if (!isObject(r)) continue;
    const conceptId = finite(r.conceptId);
    const recommendedUnitConceptId = finite(r.recommendedUnitConceptId);
    if (conceptId === null || recommendedUnitConceptId === null) continue;
    out.push({
      conceptId,
      recommendedUnitConceptId,
      conceptName: text(r.conceptName),
      recommendedUnitCode: text(r.recommendedUnitCode),
      recommendedUnitName: text(r.recommendedUnitName),
    });
  }
  return out;
}

// ── Trees ──

/**
 * A ZIP's entries as a repository tree, paths from the dictionary's root. An
 * archive downloaded from a forge nests everything under one folder
 * (`data-dictionary-main/concept_sets/…`): the shortest prefix in front of a
 * `concept_sets/` folder is dropped. Keeps only the files a sync reads.
 */
export function zipPathsToTree(entries: Readonly<Record<string, string>>): Record<string, string> {
  const marker = `${CONCEPT_SETS_DIR}/`;
  let root: string | null = null;
  for (const path of Object.keys(entries)) {
    let idx = path.indexOf(marker);
    while (idx > 0 && path[idx - 1] !== "/") idx = path.indexOf(marker, idx + 1);
    if (idx < 0) continue;
    const prefix = path.slice(0, idx);
    if (root === null || prefix.length < root.length) root = prefix;
  }
  const tree: Record<string, string> = {};
  if (root === null) return tree;
  for (const [path, content] of Object.entries(entries)) {
    if (!path.startsWith(root)) continue;
    const rel = path.slice(root.length);
    if (isDictionaryFile(rel)) tree[rel] = content;
  }
  return tree;
}

/** Read a repository tree (`{path: text}`, paths from the repository root). */
export function readDictionaryTree(files: Readonly<Record<string, string>>, commit: string | null): DictionaryContent {
  const conceptSets: IncomingConceptSet[] = [];
  const paths = Object.keys(files)
    .filter((p) => isDictionaryFile(p) && p.startsWith(`${CONCEPT_SETS_DIR}/`))
    .sort(naturalCompare);
  for (const path of paths) {
    const set = toConceptSet(parseJson(files[path]), path);
    if (!set) continue;
    conceptSets.push({ sourcePath: path, ...(set.metadata?.uniqueId ? { uniqueId: set.metadata.uniqueId } : {}), set });
  }
  const config = parseJson(files["config.json"]);
  const title = isObject(config) ? text(config.title) : undefined;
  return {
    conceptSets,
    unitConversions: readUnitConversions(parseJson(files[UNIT_CONVERSIONS_FILE])),
    recommendedUnits: readRecommendedUnits(parseJson(files[RECOMMENDED_UNITS_FILE])),
    commit,
    ...(title ? { title } : {}),
  };
}

// ── Sync plan ──

export function syncKey(set: { uniqueId?: string; sourcePath: string }): string {
  return set.uniqueId ? `u:${set.uniqueId}` : `f:${set.sourcePath}`;
}

/** JSON with sorted keys, so two equal sets compare equal whatever their key order. */
function canonical(value: unknown): string {
  return JSON.stringify(value ?? null, (_k, v) =>
    isObject(v) ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, v[k]])) : v,
  );
}

export interface DictionarySyncPlan {
  added: IncomingConceptSet[];
  updated: { id: string; incoming: IncomingConceptSet; fromVersion?: string }[];
  removed: StoredConceptSet[];
  unchanged: number;
}

/** What syncing `incoming` over a dictionary's `existing` sets would change. */
export function planDictionarySync(
  existing: readonly StoredConceptSet[],
  incoming: readonly IncomingConceptSet[],
): DictionarySyncPlan {
  const byKey = new Map(existing.map((s) => [syncKey(s), s]));
  const plan: DictionarySyncPlan = { added: [], updated: [], removed: [], unchanged: 0 };
  const seen = new Set<string>();
  for (const next of incoming) {
    const key = syncKey(next);
    // Two files with one uniqueId: the first (in natural path order) wins.
    if (seen.has(key)) continue;
    seen.add(key);
    const current = byKey.get(key);
    if (!current) plan.added.push(next);
    else if (current.sourcePath !== next.sourcePath || canonical(current.set) !== canonical(next.set)) {
      plan.updated.push({ id: current.id, incoming: next, fromVersion: current.set.metadata?.version });
    } else plan.unchanged++;
  }
  for (const [key, set] of byKey) if (!seen.has(key)) plan.removed.push(set);
  return plan;
}

export function planChangesNothing(plan: DictionarySyncPlan): boolean {
  return plan.added.length + plan.updated.length + plan.removed.length === 0;
}

// ── Repositories ──

/**
 * A GitHub repository's address (https, or ssh, with or without `.git`), or a branch's
 * (`…/tree/<branch>`). The host is github.com itself, and owner and name are GitHub's
 * characters only, never `.` or `..`, so the API and raw URLs built from them stay
 * on that repository.
 */
const GITHUB_REPO = /^(?:https?:\/\/(?:www\.)?github\.com\/|git@github\.com:)([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+?)(?:\.git)?(?:\/tree\/([^/?#]+))?\/?$/i;

/** Owner, name, and the branch the address names (`/tree/<branch>`), of a GitHub repository. */
export function githubRepoOf(url: string): { owner: string; repo: string; branch?: string } | null {
  const m = url.trim().match(GITHUB_REPO);
  if (!m) return null;
  const [, owner, repo, tree] = m;
  if ([owner, repo].some((part) => part === "." || part === "..")) return null;
  if (tree === undefined) return { owner, repo };
  try {
    return { owner, repo, branch: decodeURIComponent(tree) };
  } catch {
    return null;
  }
}

/** A readable name for a repository URL: its last path segment. */
export function repoName(url: string): string {
  return url.trim().replace(/\.git$/, "").replace(/\/+$/, "").split(/[/:]/).pop() || url;
}

/** One repository URL per repository, whatever its spelling (`.git`, case, trailing slash). */
export function sameRepo(a: string | undefined, b: string | undefined): boolean {
  if (!a || !b) return false;
  const norm = (u: string) => u.trim().toLowerCase().replace(/\.git$/, "").replace(/\/+$/, "").replace(/^https?:\/\//, "");
  return norm(a) === norm(b);
}

/**
 * Where a dictionary's resolved concept lists live (`concept_sets_resolved/<n>.json`,
 * INDICATE's layout), read at the synced commit. Null for a dictionary imported
 * from a ZIP or hosted elsewhere than GitHub.
 */
export function resolvedBaseUrl(dictionary: Pick<DataDictionary, "sourceRepo" | "branch" | "commit">): string | null {
  const gh = dictionary.sourceRepo ? githubRepoOf(dictionary.sourceRepo) : null;
  if (!gh) return null;
  return `https://raw.githubusercontent.com/${gh.owner}/${gh.repo}/${dictionary.commit || dictionary.branch || DEFAULT_BRANCH}`;
}

// ── Listing ──

/** The status a set with no review status is shown with. */
export const NO_STATUS = "none";

/** Sort for a concept-set list: category, subcategory, then name, in the reader's language. */
export function compareConceptSets(a: StoredConceptSet, b: StoredConceptSet, locale: string): number {
  return (
    getConceptSetCategory(a.set, locale).localeCompare(getConceptSetCategory(b.set, locale), locale) ||
    getConceptSetSubcategory(a.set, locale).localeCompare(getConceptSetSubcategory(b.set, locale), locale) ||
    getConceptSetName(a.set, locale).localeCompare(getConceptSetName(b.set, locale), locale)
  );
}

/** A dictionary's summary once `plan` is applied: the commit read, the date, the counts. */
export function syncedDictionary(dictionary: DataDictionary, plan: DictionarySyncPlan, content: DictionaryContent, at = new Date().toISOString()): DataDictionary {
  return {
    ...dictionary,
    commit: content.commit,
    syncedAt: at,
    conceptSetCount: plan.added.length + plan.updated.length + plan.unchanged,
    unitConversionCount: content.unitConversions.length,
    recommendedUnitCount: content.recommendedUnits.length,
  };
}

/**
 * A dictionary's concept sets once `plan` is applied to `existing`: new sets get an id, updated
 * ones keep theirs, removed ones go, the others stay. What the server is sent, whole.
 */
export function syncedConceptSets(existing: readonly StoredConceptSet[], dictionaryId: string, plan: DictionarySyncPlan, newId: () => string = () => randomUUID()): StoredConceptSet[] {
  const removed = new Set(plan.removed.map((s) => s.id));
  const updated = new Map(plan.updated.map((u) => [u.id, u.incoming]));
  const kept = existing
    .filter((s) => s.dictionaryId === dictionaryId && !removed.has(s.id))
    .map((s) => (updated.has(s.id) ? { ...updated.get(s.id)!, id: s.id, dictionaryId } : s));
  return [...kept, ...plan.added.map((incoming) => ({ ...incoming, id: newId(), dictionaryId }))];
}
