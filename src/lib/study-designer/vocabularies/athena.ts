/**
 * Reading an OHDSI vocabulary download from ATHENA (athena.ohdsi.org): one ZIP,
 * or its tables, as delimited text files. ATHENA writes them tab-separated with
 * no quoting, under a `.csv` name; a comma-separated export with quotes is read
 * too. Only CONCEPT and VOCABULARY are read: the app searches concepts and lists
 * vocabularies; the relationship and ancestor tables stay out of the browser.
 */

/** One row of the OMOP CONCEPT table. */
export interface AthenaConcept {
  conceptId: number;
  conceptName: string;
  domainId: string;
  vocabularyId: string;
  conceptClassId: string;
  /** `S` standard, `C` classification, empty otherwise. */
  standardConcept: string;
  conceptCode: string;
  invalidReason: string;
}

/** A concept as stored: with the words of its name, which the name search indexes. */
export interface StoredConcept extends AthenaConcept {
  words: string[];
}

/** One row of the OMOP VOCABULARY table. */
export interface AthenaVocabulary {
  vocabularyId: string;
  vocabularyName: string | null;
  vocabularyVersion: string | null;
}

/** A vocabulary held in this browser. */
export interface LibraryVocabulary extends AthenaVocabulary {
  /** The ATHENA release it came with (`v5.0 27-FEB-26`). */
  release: string | null;
  conceptCount: number;
  /** The domains its concepts belong to, for the browser's domain filter. */
  domains: string[];
  /** The file it was imported from. */
  source: string;
  importedAt: string;
  /**
   * Set while an import writes its concepts, cleared when it ends: a vocabulary still
   * marked is one whose import stopped halfway (cancelled, the tab closed).
   */
  incomplete?: boolean;
}

/** OMOP table a file holds: `vocab/CONCEPT.csv` → `concept`. */
export function tableNameOf(fileName: string): string {
  return fileName.toLowerCase().replace(/^.*[\\/]/, "").replace(/\.[^.]+$/, "");
}

export function isConceptFile(fileName: string): boolean {
  return tableNameOf(fileName) === "concept";
}

export function isVocabularyFile(fileName: string): boolean {
  return tableNameOf(fileName) === "vocabulary";
}

// ── Rows ──

export interface TableHeader {
  delimiter: "\t" | ",";
  /** Column name (lowercase) → position. */
  columns: Map<string, number>;
}

export function readHeader(line: string): TableHeader {
  const clean = line.replace(/^\uFEFF/, "");
  const delimiter = clean.includes("\t") ? "\t" : ",";
  const names = splitRow(clean, delimiter).map((n) => n.trim().toLowerCase());
  return { delimiter, columns: new Map(names.map((n, i) => [n, i])) };
}

/** Split one line. Tabs: no quoting (ATHENA's names hold bare `"`). Commas: RFC 4180 quotes. */
export function splitRow(line: string, delimiter: "\t" | ","): string[] {
  if (delimiter === "\t") return line.split("\t");
  const out: string[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') {
        field += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"' && field === "") quoted = true;
    else if (ch === ",") {
      out.push(field);
      field = "";
    } else field += ch;
  }
  out.push(field);
  return out;
}

function column(fields: string[], header: TableHeader, name: string): string {
  const i = header.columns.get(name);
  return i === undefined ? "" : (fields[i] ?? "").trim();
}

export function hasColumns(header: TableHeader, names: readonly string[]): boolean {
  return names.every((n) => header.columns.has(n));
}

export const CONCEPT_COLUMNS = ["concept_id", "concept_name", "vocabulary_id"] as const;
export const VOCABULARY_COLUMNS = ["vocabulary_id"] as const;

export function conceptFromRow(fields: string[], header: TableHeader): AthenaConcept | null {
  // Digits only: `Number("")` is 0 (an empty cell would overwrite concept 0), and hex or `1e3` are no ids.
  const id = column(fields, header, "concept_id");
  const conceptId = /^\d+$/.test(id) ? Number(id) : NaN;
  const vocabularyId = column(fields, header, "vocabulary_id");
  if (!Number.isSafeInteger(conceptId) || !vocabularyId) return null;
  return {
    conceptId,
    conceptName: column(fields, header, "concept_name"),
    domainId: column(fields, header, "domain_id"),
    vocabularyId,
    conceptClassId: column(fields, header, "concept_class_id"),
    standardConcept: column(fields, header, "standard_concept"),
    conceptCode: column(fields, header, "concept_code"),
    invalidReason: column(fields, header, "invalid_reason"),
  };
}

export function vocabularyFromRow(fields: string[], header: TableHeader): AthenaVocabulary | null {
  const vocabularyId = column(fields, header, "vocabulary_id");
  if (!vocabularyId) return null;
  return {
    vocabularyId,
    vocabularyName: column(fields, header, "vocabulary_name") || null,
    vocabularyVersion: column(fields, header, "vocabulary_version") || null,
  };
}

/** ATHENA stamps the release on the `None` vocabulary's version (`v5.0 27-FEB-26`). */
export function releaseOf(vocabularies: readonly AthenaVocabulary[]): string | null {
  return vocabularies.find((v) => v.vocabularyId === "None")?.vocabularyVersion ?? null;
}

// ── Search ──

/** The words of a name, lowercase, accents kept, each once: what the name index holds. */
export function nameWords(name: string): string[] {
  const words = name.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 0 && w.length <= 40);
  return [...new Set(words)];
}

export type StandardFilter = "" | "S" | "C" | "N";

export interface ConceptFilters {
  /** One vocabulary, or any of several; none for all. */
  vocabularyId?: string | string[];
  domainId?: string | string[];
  /** `S` standard, `C` classification, `N` non-standard (one, or any of several); empty for all. */
  standard?: StandardFilter | StandardFilter[];
}

/** A filter's values as a list: empty when it does not filter. */
export function filterValues<V extends string>(value: V | V[] | undefined): V[] {
  if (Array.isArray(value)) return value.filter(Boolean);
  return value ? [value] : [];
}

export interface ConceptQuery {
  /** The query read as a concept id, when it is a whole number. */
  conceptId: number | null;
  /** The query as a code (trimmed, case kept). */
  code: string;
  /** The query's words, for the name search. */
  words: string[];
}

export function readQuery(query: string): ConceptQuery {
  const trimmed = query.trim();
  const asNumber = /^\d+$/.test(trimmed) ? Number(trimmed) : NaN;
  return {
    conceptId: Number.isSafeInteger(asNumber) ? asNumber : null,
    code: trimmed,
    words: nameWords(trimmed),
  };
}

/** The query word the name index is probed with: the longest, which narrows most. */
export function probeWord(words: readonly string[]): string | null {
  if (words.length === 0) return null;
  return [...words].sort((a, b) => b.length - a.length)[0];
}

/** Every query word starts one of the name's words. */
export function nameMatches(concept: Pick<StoredConcept, "words">, words: readonly string[]): boolean {
  return words.every((w) => concept.words.some((cw) => cw.startsWith(w)));
}

export function passesFilters(concept: AthenaConcept, filters: ConceptFilters): boolean {
  const vocabularies = filterValues(filters.vocabularyId);
  if (vocabularies.length && !vocabularies.includes(concept.vocabularyId)) return false;
  const domains = filterValues(filters.domainId);
  if (domains.length && !domains.includes(concept.domainId)) return false;
  const standards = filterValues(filters.standard);
  if (!standards.length) return true;
  const kind = concept.standardConcept === "S" || concept.standardConcept === "C" ? concept.standardConcept : "N";
  return standards.includes(kind as StandardFilter);
}

// ── Library ──

/** The ATHENA releases the library's vocabularies come from. More than one: a mixed library. */
export function libraryReleases(vocabularies: readonly Pick<LibraryVocabulary, "release">[]): string[] {
  return [...new Set(vocabularies.map((v) => v.release).filter((r): r is string => !!r))].sort();
}

/** What importing a vocabulary would do: add it, or replace the one held (same or another version). */
export type ImportStatus = "new" | "same" | "other";

export function importStatus(vocabulary: AthenaVocabulary, library: readonly LibraryVocabulary[]): ImportStatus {
  const held = library.find((v) => v.vocabularyId === vocabulary.vocabularyId);
  if (!held) return "new";
  return held.vocabularyVersion === vocabulary.vocabularyVersion ? "same" : "other";
}

/** How many concepts the CONCEPT table holds per vocabulary, counted when the download is inspected. */
export type ConceptCounts = Readonly<Record<string, number>>;

/**
 * New and changed vocabularies are ticked; one held at this version is not, nor one
 * the CONCEPT table does not hold (ATHENA's VOCABULARY.csv lists every vocabulary,
 * the download only those asked for).
 */
export function defaultSelection(vocabularies: readonly AthenaVocabulary[], library: readonly LibraryVocabulary[], counts?: ConceptCounts): Set<string> {
  return new Set(
    vocabularies
      .filter((v) => importStatus(v, library) !== "same" && (!counts || (counts[v.vocabularyId] ?? 0) > 0))
      .map((v) => v.vocabularyId),
  );
}

/** What an import does to the library. */
export interface ImportPlan {
  /** The vocabularies whose concepts are replaced: ticked, or all when nothing was to tick, and in the CONCEPT table. */
  replaced: string[];
  /** Ticked but not in the CONCEPT table: left as the library holds them. */
  absent: string[];
}

/**
 * Only a vocabulary the CONCEPT table holds is replaced: one it lacks keeps what the
 * library has of it, whether it was ticked or not. `selected` null takes every
 * vocabulary of the table (a download with no VOCABULARY file).
 */
export function planImport(selected: readonly string[] | null, counts: ConceptCounts): ImportPlan {
  const held = (id: string) => (counts[id] ?? 0) > 0;
  const ticked = selected ?? Object.keys(counts);
  return {
    replaced: [...new Set(ticked.filter(held))].sort(),
    absent: [...new Set(ticked.filter((id) => !held(id)))].sort(),
  };
}

/** The library row of a vocabulary an import is writing: marked incomplete until it ends. */
export function vocabularyBeingImported(
  vocabularyId: string,
  known: ReadonlyMap<string, AthenaVocabulary>,
  release: string | null,
  source: string,
  importedAt: string,
): LibraryVocabulary {
  return {
    vocabularyId,
    vocabularyName: known.get(vocabularyId)?.vocabularyName ?? null,
    vocabularyVersion: known.get(vocabularyId)?.vocabularyVersion ?? null,
    release,
    conceptCount: 0,
    domains: [],
    source,
    importedAt,
    incomplete: true,
  };
}

/** The library row of a vocabulary once its concepts are written: its count and domains, no longer incomplete. */
export function importedVocabulary(being: LibraryVocabulary, conceptCount: number, domains: Iterable<string>): LibraryVocabulary {
  const { incomplete: _incomplete, ...row } = being;
  return { ...row, conceptCount, domains: [...new Set(domains)].sort() };
}

// ── Streams ──

/**
 * Read a byte stream as lines, a batch per chunk. `onLines` may be async: the
 * next chunk is read once it resolves, so a slow consumer (database writes)
 * holds the reading back instead of piling lines up in memory.
 */
export async function readLines(
  stream: ReadableStream<Uint8Array>,
  onLines: (lines: string[], bytesRead: number) => void | Promise<void>,
): Promise<void> {
  const reader = stream.getReader();
  const decoder = new TextDecoder("utf-8");
  let rest = "";
  let bytesRead = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    bytesRead += value.byteLength;
    const text = rest + decoder.decode(value, { stream: true });
    const lines = text.split("\n");
    rest = lines.pop() ?? "";
    const clean = lines.map((l) => (l.endsWith("\r") ? l.slice(0, -1) : l)).filter((l) => l.length > 0);
    if (clean.length > 0) await onLines(clean, bytesRead);
  }
  const last = (rest + decoder.decode()).replace(/\r$/, "");
  if (last.length > 0) await onLines([last], bytesRead);
}
