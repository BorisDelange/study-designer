import { generateId } from "./defaults";
import type { Author } from "./types";
import type { AuthorDetails, Authored } from "@/lib/user-profile";
import { readOrganizations, type Organization } from "./organization-library";
import { affiliationsKey, cleanAffiliations, cleanPersonTranslations, readPersonAffiliations, type PersonAffiliation, type PersonTranslations } from "./person";

/**
 * The app's author directory: people the user adds to protocols, kept in this browser
 * (`localStorage` `linkr-sd-authors`) so they are typed once and reused.
 *
 * An entry has a local `id` and a `lineageId`, its identity across browsers, as protocols
 * and templates have: minted once, kept through edits, the directory file and imports. A
 * protocol author added from (or saved to) the directory records the entry's lineage in
 * `Author.libraryLineageId`.
 *
 * The role is not kept: it is the person's role in one study (principal investigator,
 * methodologist), not a fact about the person.
 */

/**
 * The fields a directory entry shares with a protocol author: identity, profession, contact,
 * identifiers (the international ones). `professionOther` and `specialty` are also written in
 * each language (`translations`, as variables' names: the own field holds the English text,
 * else the French one). The affiliations are lines of their own (`affiliations`).
 */
export const LIBRARY_AUTHOR_FIELDS = [
  "title",
  "firstName",
  "lastName",
  "profession",
  "professionOther",
  "specialty",
  "email",
  "phone",
  "website",
  "orcid",
  "scopusId",
] as const;
export type LibraryAuthorField = (typeof LIBRARY_AUTHOR_FIELDS)[number];
export type LibraryAuthorFields = Record<LibraryAuthorField, string> & { affiliations?: PersonAffiliation[]; translations?: PersonTranslations };

export interface LibraryAuthor extends LibraryAuthorFields, Authored {
  id: string;
  /** The user's own notes on the person; kept in the directory, never copied to a protocol. */
  notes?: string;
  /**
   * The organisations of the directory the person belongs to, their lineages
   * (`organization-library.ts`). Apart from the affiliations, which stay free text; kept in the
   * directory, not copied to a protocol.
   */
  organizations?: string[];
  lineageId: string;
  parentLineageId?: string;
  createdAt: string;
  updatedAt: string;
}

export const AUTHOR_LIBRARY_KEY = "linkr-sd-authors";
/** Sent on `window` when the directory is saved, so every screen of this tab follows. */
export const AUTHOR_LIBRARY_CHANGED_EVENT = "study-designer:authors-changed";
/** Marks a file as an author directory written by Study Designer. */
export const AUTHOR_LIBRARY_FORMAT = "study-designer-authors";
export const AUTHOR_LIBRARY_VERSION = 1;

export const EMPTY_LIBRARY_AUTHOR_FIELDS: LibraryAuthorFields = Object.fromEntries(LIBRARY_AUTHOR_FIELDS.map((k) => [k, ""])) as unknown as LibraryAuthorFields;

type PersonSource = Partial<Record<LibraryAuthorField, string>> & { affiliations?: unknown; translations?: unknown };

/** Every field present, as typed (not trimmed): the value a form edits. */
export function personFields(source: PersonSource): LibraryAuthorFields {
  const out = { ...EMPTY_LIBRARY_AUTHOR_FIELDS };
  for (const key of LIBRARY_AUTHOR_FIELDS) out[key] = typeof source[key] === "string" ? source[key] : "";
  out.affiliations = Array.isArray(source.affiliations) ? (source.affiliations as PersonAffiliation[]) : [];
  if (source.translations && typeof source.translations === "object") out.translations = source.translations as PersonTranslations;
  return out;
}

function str(value: unknown): string | undefined {
  return typeof value === "string" ? value : undefined;
}

/** The directory fields of a protocol author or an entry, trimmed; affiliations and translations cleaned. */
export function libraryFields(source: PersonSource): LibraryAuthorFields {
  const out = { ...EMPTY_LIBRARY_AUTHOR_FIELDS };
  for (const key of LIBRARY_AUTHOR_FIELDS) out[key] = (typeof source[key] === "string" ? source[key] : "").trim();
  const affiliations = cleanAffiliations(source.affiliations);
  if (affiliations.length) out.affiliations = affiliations;
  const translations = cleanPersonTranslations(source.translations);
  if (translations) out.translations = translations;
  return out;
}

export function libraryAuthorName(a: Pick<LibraryAuthorFields, "firstName" | "lastName">): string {
  return [a.firstName, a.lastName].map((s) => s.trim()).filter(Boolean).join(" ");
}

export function newLibraryAuthor(fields: Partial<LibraryAuthorFields>, options: { now?: Date; authored?: Authored; notes?: string } = {}): LibraryAuthor {
  const now = (options.now ?? new Date()).toISOString();
  return {
    id: generateId(),
    lineageId: generateId(),
    ...libraryFields(fields),
    ...(options.notes?.trim() ? { notes: options.notes.trim() } : {}),
    createdAt: now,
    updatedAt: now,
    ...options.authored,
  };
}

/** The entry with new field values (and notes, if given); identity, authoring and creation date stay. */
export function updateLibraryAuthor(entry: LibraryAuthor, fields: Partial<LibraryAuthorFields>, now = new Date(), notes?: string): LibraryAuthor {
  const { translations: _old, affiliations: _oldAffiliations, notes: oldNotes, ...rest } = entry;
  const next: LibraryAuthor = { ...rest, ...libraryFields({ ...entry, ...fields }), updatedAt: now.toISOString() };
  const kept = (notes ?? oldNotes ?? "").trim();
  if (kept) next.notes = kept;
  return next;
}

/** The entry linked to these organisations (their lineages, once each, in order); none drops the field. */
export function withOrganizations(entry: LibraryAuthor, lineages: readonly string[]): LibraryAuthor {
  const { organizations: _old, ...rest } = entry;
  const list = [...new Set(lineages.filter(Boolean))];
  return list.length ? { ...rest, organizations: list } : rest;
}

/** The people with their links to an organisation removed (it was deleted). */
export function unlinkOrganization(authors: LibraryAuthor[], lineageId: string): LibraryAuthor[] {
  return authors.map((a) => (a.organizations?.includes(lineageId) ? withOrganizations(a, a.organizations.filter((l) => l !== lineageId)) : a));
}

/** By last name, then first name, as a directory reads. */
export function sortLibraryAuthors<T extends LibraryAuthorFields>(authors: T[]): T[] {
  const key = (a: T) => `${a.lastName} ${a.firstName}`.trim().toLocaleLowerCase();
  return [...authors].sort((a, b) => key(a).localeCompare(key(b)));
}

/**
 * Words of a search, all found in the author's name, specialty, affiliations, email, ORCID or
 * (for a protocol author) role. Accents and case are ignored.
 */
export function matchesAuthorSearch(
  author: Partial<Record<LibraryAuthorField | "role", string>> & { affiliations?: PersonAffiliation[] },
  search: string,
): boolean {
  const fold = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const words = fold(search).split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const text = fold(
    [
      author.firstName,
      author.lastName,
      author.specialty,
      ...(author.affiliations ?? []).flatMap((a) => [a.text, a.translations?.fr?.text, a.translations?.en?.text]),
      author.email,
      author.orcid,
      author.role,
    ]
      .filter(Boolean)
      .join(" "),
  );
  return words.every((w) => text.includes(w));
}

// ── Protocol authors ↔ directory ──

const norm = (s: string | undefined) => (s ?? "").trim().toLowerCase();

/**
 * The directory entry a protocol author stands for: the one it is linked to
 * (`libraryLineageId`), else the same ORCID, else the same email, else the same full name.
 * The fallbacks keep "Save to directory" from adding a second entry for someone already there.
 */
export function findLibraryEntry(library: LibraryAuthor[], author: Partial<Author>): LibraryAuthor | undefined {
  if (author.libraryLineageId) {
    const linked = library.find((e) => e.lineageId === author.libraryLineageId);
    if (linked) return linked;
  }
  const orcid = norm(author.orcid);
  if (orcid) {
    const byOrcid = library.find((e) => norm(e.orcid) === orcid);
    if (byOrcid) return byOrcid;
  }
  const email = norm(author.email);
  if (email) {
    const byEmail = library.find((e) => norm(e.email) === email);
    if (byEmail) return byEmail;
  }
  const name = norm(libraryAuthorName(libraryFields(author)));
  if (!name) return undefined;
  return library.find((e) => norm(libraryAuthorName(e)) === name);
}

/** True when the protocol author carries the entry's values (nothing to save). */
export function isInSyncWithLibrary(author: Partial<Author>, entry: LibraryAuthor): boolean {
  const a = libraryFields(author);
  const e = libraryFields(entry);
  return (
    LIBRARY_AUTHOR_FIELDS.every((k) => a[k] === e[k]) &&
    JSON.stringify(a.translations ?? {}) === JSON.stringify(e.translations ?? {}) &&
    affiliationsKey(a.affiliations) === affiliationsKey(e.affiliations)
  );
}

/**
 * "Save to directory": the entry the protocol author updates (same identity, the author's
 * values), or a new one. The caller stores `entry` and links the author with
 * `libraryLineageId = entry.lineageId`.
 */
export function mergeFromProtocolAuthor(
  library: LibraryAuthor[],
  author: Partial<Author>,
  options: { now?: Date; authored?: Authored } = {},
): { entry: LibraryAuthor; created: boolean } {
  const existing = findLibraryEntry(library, author);
  if (existing) return { entry: updateLibraryAuthor(existing, libraryFields(author), options.now), created: false };
  return { entry: newLibraryAuthor(libraryFields(author), options), created: true };
}

/** The directory with `entry` in place of the one of the same id, or added. */
export function upsertLibraryAuthor(library: LibraryAuthor[], entry: LibraryAuthor): LibraryAuthor[] {
  return library.some((e) => e.id === entry.id) ? library.map((e) => (e.id === entry.id ? entry : e)) : [...library, entry];
}

/** A protocol author made from a directory entry: no role yet, linked to the entry. */
export function protocolAuthorFromLibrary(entry: LibraryAuthor, id = generateId()): Author {
  return { id, ...libraryFields(entry), role: "", libraryLineageId: entry.lineageId };
}

// ── Storage ──

function authorDetails(value: unknown): AuthorDetails | undefined {
  if (!value || typeof value !== "object") return undefined;
  const v = value as Record<string, unknown>;
  const details: AuthorDetails = {};
  for (const key of ["firstName", "lastName", "email", "affiliation", "profession", "orcid"] as const) {
    const s = str(v[key]);
    if (s) details[key] = s;
  }
  return Object.keys(details).length ? details : undefined;
}

/** One entry read from outside data (storage or a file); null when it is not one. */
function readEntry(raw: unknown, now: string): LibraryAuthor | null {
  if (!raw || typeof raw !== "object") return null;
  const e = raw as Record<string, unknown>;
  const fields = libraryFields({
    ...Object.fromEntries(LIBRARY_AUTHOR_FIELDS.map((k) => [k, str(e[k]) ?? ""])),
    affiliations: readPersonAffiliations(e),
    translations: e.translations,
  });
  const notes = str(e.notes)?.trim();
  if (!libraryAuthorName(fields) && !fields.email) return null;
  const createdBy = str(e.createdBy);
  const createdByDetails = authorDetails(e.createdByDetails);
  const parentLineageId = str(e.parentLineageId);
  const organizations = Array.isArray(e.organizations) ? [...new Set(e.organizations.filter((o): o is string => typeof o === "string" && o !== ""))] : [];
  return {
    id: str(e.id) || generateId(),
    lineageId: str(e.lineageId) || generateId(),
    ...(parentLineageId ? { parentLineageId } : {}),
    ...fields,
    ...(notes ? { notes } : {}),
    ...(organizations.length ? { organizations } : {}),
    createdAt: str(e.createdAt) || now,
    updatedAt: str(e.updatedAt) || str(e.createdAt) || now,
    ...(createdBy ? { createdBy } : {}),
    ...(createdByDetails ? { createdByDetails } : {}),
  };
}

function entriesOf(parsed: unknown): unknown[] | null {
  if (Array.isArray(parsed)) return parsed;
  if (parsed && typeof parsed === "object" && Array.isArray((parsed as { authors?: unknown }).authors)) {
    return (parsed as { authors: unknown[] }).authors;
  }
  return null;
}

/** The stored directory; empty when nothing (or nothing readable) is stored. */
export function parseAuthorLibrary(raw: string | null, now = new Date()): LibraryAuthor[] {
  if (!raw) return [];
  try {
    const list = entriesOf(JSON.parse(raw)) ?? [];
    const stamp = now.toISOString();
    return list.map((e) => readEntry(e, stamp)).filter((e): e is LibraryAuthor => e !== null);
  } catch {
    return [];
  }
}

export function serializeAuthorLibrary(authors: LibraryAuthor[]): string {
  return JSON.stringify({ version: AUTHOR_LIBRARY_VERSION, authors });
}

export function loadAuthorLibrary(): LibraryAuthor[] {
  try {
    return parseAuthorLibrary(localStorage.getItem(AUTHOR_LIBRARY_KEY));
  } catch {
    return [];
  }
}

/** Throws when the browser refuses to store (private browsing, quota). */
export function saveAuthorLibrary(authors: LibraryAuthor[]): void {
  localStorage.setItem(AUTHOR_LIBRARY_KEY, serializeAuthorLibrary(authors));
  window.dispatchEvent(new Event(AUTHOR_LIBRARY_CHANGED_EVENT));
}

// ── The directory file: export and import ──

export interface AuthorLibraryFile {
  format: typeof AUTHOR_LIBRARY_FORMAT;
  version: number;
  exportedAt: string;
  /** Entries without their local `id`: the lineage is their identity elsewhere. */
  authors: Omit<LibraryAuthor, "id">[];
  /** The directory's organisations, the same way; absent from older files. */
  organizations?: Omit<Organization, "id">[];
}

/** File name of the directory, dated so successive exports don't overwrite each other. */
export function authorLibraryFileName(now = new Date()): string {
  return `study-designer-people-${now.toISOString().slice(0, 10)}.json`;
}

/** The directory as one file: its people, and its organisations when there are some. */
export function exportAuthorLibrary(authors: LibraryAuthor[], now = new Date(), organizations: Organization[] = []): string {
  const file: AuthorLibraryFile = {
    format: AUTHOR_LIBRARY_FORMAT,
    version: AUTHOR_LIBRARY_VERSION,
    exportedAt: now.toISOString(),
    authors: authors.map(({ id: _id, ...rest }) => rest),
    ...(organizations.length ? { organizations: organizations.map(({ id: _id, ...rest }) => rest) } : {}),
  };
  return JSON.stringify(file, null, 2);
}

/** The organisations of a directory file (none in an older one). Throws as `parseAuthorLibraryFile` does. */
export function parseDirectoryOrganizations(text: string, now = new Date()): Organization[] {
  parseAuthorLibraryFile(text, now);
  const parsed: unknown = JSON.parse(text);
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return [];
  return readOrganizations((parsed as { organizations?: unknown }).organizations, now).map((o) => ({ ...o, id: generateId() }));
}

/**
 * Reads a directory file written by `exportAuthorLibrary` (or a bare array of entries).
 * Entries get new local ids; the lineage is the file's, so an author already here is
 * recognized. Throws `not-an-author-library` on anything else, a protocol backup included.
 */
export function parseAuthorLibraryFile(text: string, now = new Date()): LibraryAuthor[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error("not-an-author-library");
  }
  const format = parsed && typeof parsed === "object" && !Array.isArray(parsed) ? (parsed as { format?: unknown }).format : AUTHOR_LIBRARY_FORMAT;
  const list = entriesOf(parsed);
  if (format !== AUTHOR_LIBRARY_FORMAT || !list) throw new Error("not-an-author-library");
  const stamp = now.toISOString();
  return list
    .map((e) => readEntry(e && typeof e === "object" ? { ...(e as object), id: undefined } : e, stamp))
    .filter((e): e is LibraryAuthor => e !== null);
}

// ── Import: conflicts by lineage ──

export interface AuthorConflict {
  incoming: LibraryAuthor;
  existing: LibraryAuthor;
}

/** Split imported entries into ones to add as they are and ones already here (same lineage). */
export function partitionAuthorImport(
  library: LibraryAuthor[],
  incoming: LibraryAuthor[],
): { fresh: LibraryAuthor[]; conflicts: AuthorConflict[] } {
  const fresh: LibraryAuthor[] = [];
  const conflicts: AuthorConflict[] = [];
  const seen = new Set<string>();
  for (const a of incoming) {
    const existing = library.find((x) => x.lineageId === a.lineageId);
    if (existing) conflicts.push({ incoming: a, existing });
    // The same entry twice in one file: the second becomes an entry of its own.
    else if (seen.has(a.lineageId)) fresh.push({ ...a, lineageId: generateId(), parentLineageId: a.lineageId });
    else fresh.push(a);
    seen.add(a.lineageId);
  }
  return { fresh, conflicts };
}

/** "Replace": the imported version takes the local one's place, under the local id. */
export function authorAsReplacement(incoming: LibraryAuthor, existing: LibraryAuthor): LibraryAuthor {
  return { ...incoming, id: existing.id, lineageId: existing.lineageId };
}

/** "Keep both": the imported version arrives as an entry of its own, recording its source. It keeps its author. */
export function authorAsCopy(incoming: LibraryAuthor): LibraryAuthor {
  return { ...incoming, id: generateId(), lineageId: generateId(), parentLineageId: incoming.lineageId };
}
