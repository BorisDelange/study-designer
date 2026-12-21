import JSZip from "jszip";
import { loadZip } from "./zip-guard";
import type { Authored } from "@/lib/user-profile";
import { fileSlug } from "./backup";
import { generateId } from "./defaults";
import { localizedText, type LocalizedText } from "./protocol-template";
import { parseProtocolLicense } from "./protocol-summary";
import { readmeWithFiles, readReadme, writeReadmeFiles, type Readme } from "./readme";
import type { ProtocolAttachment, ProtocolLicense } from "./types";
import { readAttachmentFiles, readAttachmentList, writeAttachmentFiles, type EntityAttachmentBytes, type HeldAttachmentIds } from "./entity-attachments";
import { readAuthorDetails } from "./person";

/**
 * Cost references (plan: `docs/planning/budget-plan.md`): the tables a budget takes its costs
 * from, each an entity like a template (lineage, versions, licence, README, a folder to share,
 * Linkr's catalogs). A table is a list of rows of one shape (decided 2026-12-15): what it is
 * (a job, a platform, a licence), its **nature** (personnel or another cost, which decides how a
 * budget line counts it: months and a share of time, or a quantity), its **amount** and what the
 * amount is **per** (a month by default, a year, a day, an hour, a unit named, or once for the
 * project). A personnel row's amount is the loaded cost (gross pay and the employer's
 * contributions), as calls and hospitals give it: no index, no contribution rate here.
 * Percentages (management fees, overheads) are no rows: they are rules of a budget.
 *
 * Its version is a number set by hand (major, minor, patch), as Linkr's entities have it: no
 * history of versions here, git keeps that.
 *
 * Every table cites its sources. Amounts are integers in cents, so totals never drift. Kept in
 * `localStorage` `linkr-sd-cost-references` as `{ version: 1, tables: [{ table }] }`. Study
 * Designer ships no figures: tables come from the documents the user or a funder provides. A
 * table of before (a salary grid, unit costs, rates) is read as rows (`readCostTable`).
 */

export { COST_NATURES, COST_PERIODS, CURRENCIES, type CostNature, type CostPeriod, type Currency } from "./cost-kinds";
import { COST_PERIODS, CURRENCIES, type CostNature, type CostPeriod, type Currency } from "./cost-kinds";
import { defaultCostTables } from "./default-content";

export interface CostSource {
  id: string;
  /** The document: a decree, a call's annex, a hospital's grid. */
  title: string;
  url?: string;
  /** Its date, `YYYY-MM-DD`. */
  date?: string;
}

export interface CostRow {
  id: string;
  /** What it is: a job (research engineer), an item (data storage). */
  label: LocalizedText;
  nature: CostNature;
  /** Cents, per `per`; a personnel row's, loaded. */
  amount: number;
  per: CostPeriod;
  /** The unit an amount `per: "unit"` is for (a patient, a TB). */
  unit?: LocalizedText;
  sourceId?: string;
  note?: string;
}

export interface CostTable extends Authored {
  id: string;
  lineageId: string;
  parentLineageId?: string;
  version: string;
  name: LocalizedText;
  description?: LocalizedText;
  currency: Currency;
  /** `YYYY-MM-DD`. */
  validFrom?: string;
  validTo?: string;
  /** The employer or funder it is for: an organisation of the directory (its lineage), its name kept. */
  organization?: { lineageId?: string; name: LocalizedText };
  /** Whether the unit costs include VAT. */
  vatIncluded?: boolean;
  sources: CostSource[];
  readme?: Readme;
  license?: ProtocolLicense;
  /** The files its README shows or cites (`entity-attachments.ts`); their bytes in IndexedDB. */
  attachments?: ProtocolAttachment[];
  rows: CostRow[];
  createdAt: string;
  updatedAt: string;
}

export interface LibraryCostTable {
  table: CostTable;
}

export const COST_REFERENCES_KEY = "linkr-sd-cost-references";
export const COST_REFERENCES_CHANGED_EVENT = "study-designer:cost-references-changed";
const LIBRARY_VERSION = 1;

const stamp = (now: Date) => now.toISOString();
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const str = (v: unknown): string | undefined => (typeof v === "string" ? v : undefined);
const int = (v: unknown): number | undefined => (typeof v === "number" && Number.isFinite(v) ? Math.round(v) : undefined);
const date = (v: unknown): string | undefined => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : undefined);

// ── Money and rates ──

/**
 * A number typed in either language, split into its whole digits and its decimal digits. Its
 * marks: a space (a non-breaking one included), a dot or a comma groups thousands, in real groups
 * of three whose first is not "0" ("1 234", "1.234.567", "1,234"); the other mark, or a mark that
 * comes once and is not a group, is the decimal one ("1 234,5", "1,234.5", "0,5", ".5"). With
 * `loneThree: "group"` a lone mark followed by three digits groups them ("1.234" is 1234, as an
 * amount has no third decimal); with `"decimal"` it is the decimal mark ("0,125"). Null when it
 * is not a number (letters, a minus sign, groups of another size, two decimal marks).
 */
function numberParts(text: string, loneThree: "group" | "decimal"): { whole: string; fraction: string } | null {
  const s = text.replace(/[\u00a0\u202f]/g, " ").trim();
  if (!/^[\d .,]+$/.test(s) || !/\d/.test(s)) return null;
  const dots = s.split(".").length - 1;
  const commas = s.split(",").length - 1;
  let mark: "." | "," | null = null;
  if (dots && commas) mark = s.lastIndexOf(".") > s.lastIndexOf(",") ? "." : ",";
  else if (dots + commas === 1) {
    const lone = dots ? "." : ",";
    mark = loneThree === "group" && /^\d{3}$/.test(s.slice(s.indexOf(lone) + 1)) && /^\d/.test(s) ? null : lone;
  }
  let whole = s;
  let fraction = "";
  if (mark) {
    const i = s.lastIndexOf(mark);
    whole = s.slice(0, i);
    fraction = s.slice(i + 1);
    if (!/^\d*$/.test(fraction)) return null;
  }
  if (/^\d*$/.test(whole)) return whole || fraction ? { whole, fraction } : null;
  const separators = new Set(whole.replace(/\d/g, ""));
  if (separators.size !== 1) return null;
  const groups = whole.split([...separators][0]);
  if (!/^[1-9]\d{0,2}$/.test(groups[0]) || !groups.slice(1).every((g) => /^\d{3}$/.test(g))) return null;
  return { whole: groups.join(""), fraction };
}

/** The largest amount read, in cents (ten billion): past it, a typing slip, and sums would lose cents. */
export const MAX_AMOUNT = 1_000_000_000_000;

/**
 * An amount typed by a user, in cents: "1 234,56", "1234.56", "1,234.56", "1.234" (1 234), "1 234 €".
 * Null when it is not an amount (`numberParts`), is negative, has more than two decimals
 * ("0,023", "1 234,567") or is over `MAX_AMOUNT`.
 */
export function parseAmount(text: string): number | null {
  const parts = numberParts(text.replace(/[€$]/g, ""), "group");
  if (!parts || parts.fraction.length > 2) return null;
  const cents = Number(parts.whole || "0") * 100 + Number(parts.fraction.padEnd(2, "0"));
  return cents <= MAX_AMOUNT ? cents : null;
}

/** The largest rate read, in basis points (10 000 %). */
const MAX_RATE = 1_000_000;

/** A percentage typed ("33,98", "33.98 %", ".5"), in basis points; null when it is not one, is negative, has more than two decimals or is over 10 000 %. */
export function parseRate(text: string): number | null {
  const parts = numberParts(text.replace(/%/g, ""), "decimal");
  if (!parts || parts.fraction.length > 2) return null;
  const bp = Number(parts.whole || "0") * 100 + Number(parts.fraction.padEnd(2, "0"));
  return bp <= MAX_RATE ? bp : null;
}

/** A quantity or a duration typed in either language ("0,5", "0.5", ".5", "1 234,5", "1,234.5"); null when it is not one (`numberParts`) or is negative. */
export function parseDecimal(text: string): number | null {
  const parts = numberParts(text, "decimal");
  if (!parts) return null;
  const n = Number(`${parts.whole || "0"}.${parts.fraction || "0"}`);
  return Number.isFinite(n) ? n : null;
}

/** A quantity or a duration for an input, in the page's language ("0,5", "0.5"); empty for none. */
export function decimalInput(n: number | undefined, locale: string): string {
  if (n === undefined) return "";
  return locale === "en" ? String(n) : String(n).replace(".", ",");
}

/** An amount in cents, as the page's language writes it with its currency: "1 234,56 €", "€1,234.56". */
export function formatAmount(cents: number, currency: Currency, locale: string): string {
  return new Intl.NumberFormat(locale === "en" ? "en-GB" : "fr-FR", { style: "currency", currency }).format(cents / 100);
}

/** An amount in cents for an input: "1234,56" (French) or "1234.56", no grouping. */
export function amountInput(cents: number | undefined, locale: string): string {
  if (cents === undefined) return "";
  const text = (cents / 100).toFixed(2);
  return locale === "en" ? text : text.replace(".", ",");
}


/** Basis points as the page writes a percentage: "33,98 %", "33.98%". */
export function formatRate(bp: number, locale: string): string {
  return new Intl.NumberFormat(locale === "en" ? "en-GB" : "fr-FR", { style: "percent", minimumFractionDigits: 0, maximumFractionDigits: 2 }).format(bp / 10000);
}

export function rateInput(bp: number | undefined, locale: string): string {
  if (bp === undefined) return "";
  const text = String(bp / 100);
  return locale === "en" ? text : text.replace(".", ",");
}

// ── Tables ──

/** A new row: after the last one, of its nature and period; else a month of personnel. */
export function newCostRow(table: Pick<CostTable, "rows">): CostRow {
  const last = table.rows.at(-1);
  return { id: generateId(), label: {}, nature: last?.nature ?? "personnel", amount: 0, per: last?.per ?? "month", ...(last?.per === "unit" && last.unit ? { unit: { ...last.unit } } : {}) };
}

export function newCostTable(name: LocalizedText, currency: Currency, options: { now?: Date; authored?: Authored } = {}): LibraryCostTable {
  const now = stamp(options.now ?? new Date());
  return {
    table: {
      id: generateId(),
      lineageId: generateId(),
      version: "0.1.0",
      name,
      currency,
      sources: [],
      rows: [],
      createdAt: now,
      updatedAt: now,
      ...options.authored,
    },
  };
}

/** The table changed: stamped. */
export function updateCostTable(entry: LibraryCostTable, table: CostTable, now = new Date()): LibraryCostTable {
  return { ...entry, table: { ...table, updatedAt: stamp(now) } };
}

export function costTableName(table: Pick<CostTable, "name">, locale: string): string {
  return localizedText(table.name, locale);
}

/** How many rows the table holds. */
export function rowCount(table: Pick<CostTable, "rows">): number {
  return table.rows.length;
}

/** What a table says, dates, authorship and the local id aside: two equal fingerprints hold the same costs. */
export function costTableFingerprint(table: CostTable): string {
  const { id: _id, updatedAt: _u, createdAt: _c, createdBy: _b, createdByDetails: _d, version: _v, ...rest } = table;
  return stableJson(rest);
}

/** JSON with object keys sorted, so that the same content read back in another order compares equal. */
function stableJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableJson).join(",")}]`;
  if (isObj(value)) return `{${Object.keys(value).sort().filter((k) => value[k] !== undefined).map((k) => `${JSON.stringify(k)}:${stableJson(value[k])}`).join(",")}}`;
  return JSON.stringify(value);
}

/** The table, copied as a new one ("Duplicate"): its own identity, recording its source, at 0.1.0. */
export function duplicateCostTable(entry: LibraryCostTable, name: LocalizedText, options: { now?: Date; authored?: Authored } = {}): LibraryCostTable {
  const now = stamp(options.now ?? new Date());
  const { createdBy: _b, createdByDetails: _d, ...table } = structuredClone(entry.table);
  return {
    table: { ...table, id: generateId(), lineageId: generateId(), parentLineageId: entry.table.lineageId, version: "0.1.0", name, createdAt: now, updatedAt: now, ...options.authored },
  };
}

export function upsertCostTable(list: LibraryCostTable[], entry: LibraryCostTable): LibraryCostTable[] {
  return list.some((e) => e.table.id === entry.table.id) ? list.map((e) => (e.table.id === entry.table.id ? entry : e)) : [...list, entry];
}

/** Tables whose names, description, organisation, sources or rows hold every word of `search`. */
export function matchesCostSearch(entry: LibraryCostTable, search: string): boolean {
  const words = search.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const t = entry.table;
  const haystack = [t.name.fr, t.name.en, t.description?.fr, t.description?.en, t.organization?.name.fr, t.organization?.name.en, ...t.sources.map((s) => s.title), ...t.rows.flatMap((r) => [r.label.fr, r.label.en])]
    .filter(Boolean)
    .join(" ")
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "");
  return words.every((w) => haystack.includes(w));
}

// ── Reading outside data ──

function readText(v: unknown): LocalizedText {
  if (typeof v === "string") return v.trim() ? { en: v } : {};
  if (!isObj(v)) return {};
  const out: LocalizedText = {};
  for (const lang of ["fr", "en"] as const) if (typeof v[lang] === "string" && v[lang]) out[lang] = v[lang] as string;
  return out;
}

const withId = (v: Record<string, unknown>) => str(v.id) || generateId();
const optional = <K extends string, V>(key: K, value: V | undefined) => (value === undefined || value === "" ? {} : ({ [key]: value } as Record<K, V>));

/** A source; one being written may have no title yet: it is kept. */
function readSource(v: unknown): CostSource | null {
  if (!isObj(v)) return null;
  return { id: withId(v), title: str(v.title) ?? "", ...optional("url", str(v.url)), ...optional("date", date(v.date)) };
}

function rowExtras(v: Record<string, unknown>) {
  return { ...optional("sourceId", str(v.sourceId)), ...optional("note", str(v.note)) };
}

function readRow(r: Record<string, unknown>): CostRow {
  const per = (COST_PERIODS as readonly string[]).includes(r.per as string) ? (r.per as CostPeriod) : "month";
  const unit = readText(r.unit);
  return {
    id: withId(r),
    label: readText(r.label),
    nature: r.nature === "other" ? "other" : "personnel",
    amount: Math.max(0, int(r.amount) ?? 0),
    per,
    ...(per === "unit" && Object.keys(unit).length ? { unit } : {}),
    ...rowExtras(r),
  };
}

const joinText = (parts: (string | undefined)[], sep: string) => parts.filter((x) => x?.trim()).join(sep);

/**
 * The rows of a table of before: a salary grid's profiles as personnel rows a month, at their
 * loaded cost (their gross, from an index and the value of index 100 or as typed, and the
 * employer's contributions: one row per status when there were several), unit costs as other
 * costs a unit (their category kept in the note). Rates are no rows any more: left out.
 */
function legacyRows(raw: Record<string, unknown>): CostRow[] {
  const rows: CostRow[] = [];
  const grid = isObj(raw.salary) ? raw.salary : {};
  const index100 = int(grid.index100Value);
  const statuses = (Array.isArray(grid.rates) ? grid.rates : []).filter(isObj).map((r) => ({ label: readText(r.label), rate: int(r.rate) ?? 0 }));
  for (const r of (Array.isArray(grid.rows) ? grid.rows : []).filter(isObj)) {
    const index = int(r.index);
    const gross = int(r.gross);
    const monthly = index !== undefined && index100 !== undefined ? Math.round((index * index100) / 100 / 12) : gross === undefined ? 0 : grid.period === "year" ? Math.round(gross / 12) : gross;
    const profile = readText(r.profile);
    const step = joinText([str(r.grade), str(r.step)], " ");
    const label = (status?: LocalizedText): LocalizedText => {
      const out: LocalizedText = {};
      for (const l of ["fr", "en"] as const) {
        const text = joinText([profile[l] ?? localizedText(profile, l), step, status ? (status[l] ?? localizedText(status, l)) : undefined], " — ");
        if (text) out[l] = text;
      }
      return out;
    };
    const base = { nature: "personnel" as const, per: "month" as const, ...rowExtras(r) };
    if (statuses.length === 0) rows.push({ id: withId(r), label: label(), amount: monthly, ...base });
    else statuses.forEach((s, i) => rows.push({ id: i === 0 ? withId(r) : generateId(), label: statuses.length > 1 ? label(s.label) : label(), amount: Math.round((monthly * (10000 + s.rate)) / 10000), ...base }));
  }
  for (const r of (Array.isArray(raw.units) ? raw.units : []).filter(isObj)) {
    const unit = readText(r.unit);
    const note = joinText([str(r.category), str(r.note)], " · ");
    rows.push({ id: withId(r), label: readText(r.item), nature: "other", amount: int(r.cost) ?? 0, per: Object.keys(unit).length ? "unit" : "once", ...(Object.keys(unit).length ? { unit } : {}), ...optional("sourceId", str(r.sourceId)), ...optional("note", note) });
  }
  return rows;
}

/** A table read from outside data (storage, a file); null when it is not one. An unknown currency is refused. */
export function readCostTable(raw: unknown, now = stamp(new Date())): CostTable | null {
  if (!isObj(raw)) return null;
  const currency = (CURRENCIES as readonly string[]).includes(raw.currency as string) ? (raw.currency as Currency) : null;
  if (!currency) return null;
  const org = isObj(raw.organization) ? { ...optional("lineageId", str(raw.organization.lineageId)), name: readText(raw.organization.name) } : undefined;
  const description = readText(raw.description);
  const license = parseProtocolLicense(raw.license);
  const attachments = readAttachmentList(raw.attachments);
  return {
    id: withId(raw),
    lineageId: str(raw.lineageId) || generateId(),
    ...optional("parentLineageId", str(raw.parentLineageId)),
    version: str(raw.version) && /^\d+\.\d+\.\d+$/.test(str(raw.version)!) ? str(raw.version)! : "0.1.0",
    name: readText(raw.name),
    ...(Object.keys(description).length ? { description } : {}),
    currency,
    ...optional("validFrom", date(raw.validFrom)),
    ...optional("validTo", date(raw.validTo)),
    ...(org && Object.keys(org.name).length ? { organization: org } : {}),
    ...(raw.vatIncluded === true ? { vatIncluded: true } : {}),
    sources: (Array.isArray(raw.sources) ? raw.sources : []).map(readSource).filter((s): s is CostSource => s !== null),
    ...(readReadme(raw.readme) ? { readme: readReadme(raw.readme) } : {}),
    ...(license ? { license } : {}),
    ...(attachments ? { attachments } : {}),
    rows: Array.isArray(raw.rows) ? raw.rows.filter(isObj).map(readRow) : legacyRows(raw),
    createdAt: str(raw.createdAt) || now,
    updatedAt: str(raw.updatedAt) || str(raw.createdAt) || now,
    ...optional("createdBy", str(raw.createdBy)),
    ...(readAuthorDetails(raw.createdByDetails) ? { createdByDetails: readAuthorDetails(raw.createdByDetails) } : {}),
  };
}

/** A library entry read from outside data: its table; null when it is not one. A list of published versions written before is not kept. */
export function readCostEntry(raw: unknown): LibraryCostTable | null {
  if (!isObj(raw)) return null;
  const table = readCostTable(raw.table);
  return table ? { table } : null;
}

// ── Storage ──

export function parseCostLibrary(raw: string | null): LibraryCostTable[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    const list = isObj(parsed) && Array.isArray(parsed.tables) ? parsed.tables : [];
    return list.map(readCostEntry).filter((e): e is LibraryCostTable => e !== null);
  } catch {
    return [];
  }
}

export function serializeCostLibrary(list: LibraryCostTable[]): string {
  return JSON.stringify({ version: LIBRARY_VERSION, tables: list });
}

/** The library as stored; never stored (or reset), the tables installed by default (`default-content.ts`). */
export function costLibraryOf(raw: string | null): LibraryCostTable[] {
  return raw === null ? defaultCostTables() : parseCostLibrary(raw);
}

export function loadCostLibrary(): LibraryCostTable[] {
  try {
    return costLibraryOf(localStorage.getItem(COST_REFERENCES_KEY));
  } catch {
    return [];
  }
}

/** Throws when the browser refuses to store (private browsing, quota). */
export function saveCostLibrary(list: LibraryCostTable[]): void {
  localStorage.setItem(COST_REFERENCES_KEY, serializeCostLibrary(list));
  window.dispatchEvent(new Event(COST_REFERENCES_CHANGED_EVENT));
}

// ── Files: Linkr's entity tree ──

export const COST_ENTITY_TYPE = "cost-reference";
export const COST_TABLE_FILE = "cost-table.json";
const ENTITY_FILE = "entity.json";

export function costTableSlug(table: CostTable): string {
  return fileSlug(localizedText(table.name, "en") || localizedText(table.name, "fr") || "cost-table") || "cost-table";
}

export function costTableZipName(table: CostTable): string {
  return `study-designer-cost-reference-${costTableSlug(table)}.zip`;
}

/**
 * Writes a table under `root`: `entity.json` (type, identity, version, licence, authorship),
 * `cost-table.json` (the table), its README in each language (`README.md`, `README.fr.md`), and its README's files in `attachments/` (from
 * `attachmentBytes`, by attachment id; one missing is left out).
 */
export function writeCostTableFolder(zip: JSZip, root: string, entry: LibraryCostTable, appVersion = "", attachmentBytes: EntityAttachmentBytes = new Map()): void {
  const attachments = writeAttachmentFiles(zip, root, entry.table.attachments, attachmentBytes);
  const { attachments: _all, ...rest } = entry.table;
  const t: CostTable = attachments.length ? { ...rest, attachments } : rest;
  zip.file(
    `${root}${ENTITY_FILE}`,
    JSON.stringify(
      {
        type: COST_ENTITY_TYPE,
        entityId: costTableSlug(t),
        name: t.name,
        description: t.description ?? {},
        lineageId: t.lineageId,
        parentLineageId: t.parentLineageId ?? null,
        version: t.version,
        ...(t.license ? { license: t.license } : {}),
        ...(t.createdBy ? { createdBy: t.createdBy } : {}),
        createdAt: t.createdAt,
        updatedAt: t.updatedAt,
        ...(appVersion ? { appVersion } : {}),
      },
      null,
      2,
    ),
  );
  zip.file(`${root}${COST_TABLE_FILE}`, JSON.stringify({ table: t }, null, 2));
  writeReadmeFiles(zip, root, t.readme);
}

export async function packCostTable(entry: LibraryCostTable, appVersion = "", attachmentBytes: EntityAttachmentBytes = new Map()): Promise<ArrayBuffer> {
  const zip = new JSZip();
  writeCostTableFolder(zip, "", entry, appVersion, attachmentBytes);
  return zip.generateAsync({ type: "arraybuffer", compression: "DEFLATE" });
}

/** A table read from its folder, with its README's files by attachment id. */
export interface ReadCostTable {
  entry: LibraryCostTable;
  attachmentFiles: Map<string, Uint8Array>;
}

/** A table from a folder written by `writeCostTableFolder`, under a new local id; null when the folder holds none. */
export async function readCostTableFolder(zip: JSZip, root: string, held: HeldAttachmentIds = new Set()): Promise<ReadCostTable | null> {
  const file = zip.file(`${root}${COST_TABLE_FILE}`);
  if (!file) return null;
  let entry: LibraryCostTable | null;
  try {
    entry = readCostEntry(JSON.parse(await file.async("string")));
  } catch {
    return null;
  }
  if (!entry) return null;
  const table: CostTable = { ...entry.table, id: generateId() };
  const readme = await readmeWithFiles(zip, root, table.readme);
  if (readme) table.readme = readme;
  const { kept, files } = await readAttachmentFiles(zip, root, table.attachments, held);
  if (kept.length) table.attachments = kept;
  else delete table.attachments;
  return { entry: { table }, attachmentFiles: files };
}

/** The tables a ZIP holds: one at its root, or one per folder. Throws `not-a-cost-table` when it holds none. */
export async function unpackCostTables(data: ArrayBuffer | Uint8Array, held: HeldAttachmentIds = new Set()): Promise<ReadCostTable[]> {
  let zip: JSZip;
  try {
    zip = await loadZip(data);
  } catch {
    throw new Error("not-a-cost-table");
  }
  const roots = Object.keys(zip.files)
    .filter((p) => p === COST_TABLE_FILE || p.endsWith(`/${COST_TABLE_FILE}`))
    .map((p) => p.slice(0, p.length - COST_TABLE_FILE.length));
  const out: ReadCostTable[] = [];
  for (const root of roots) {
    const read = await readCostTableFolder(zip, root, held);
    if (read) out.push(read);
  }
  if (!out.length) throw new Error("not-a-cost-table");
  return out;
}

// ── Import: conflicts by lineage ──

export interface CostTableConflict {
  incoming: LibraryCostTable;
  existing: LibraryCostTable;
}

/** Split imported tables into ones to add and ones already here (same lineage). */
export function partitionCostImport(list: LibraryCostTable[], incoming: LibraryCostTable[]): { fresh: LibraryCostTable[]; conflicts: CostTableConflict[] } {
  const fresh: LibraryCostTable[] = [];
  const conflicts: CostTableConflict[] = [];
  const seen = new Set<string>();
  for (const entry of incoming) {
    const existing = list.find((e) => e.table.lineageId === entry.table.lineageId);
    if (existing) conflicts.push({ incoming: entry, existing });
    // The same table twice in one file: the second becomes a table of its own, recording its source.
    else if (seen.has(entry.table.lineageId)) fresh.push({ table: { ...entry.table, id: generateId(), lineageId: generateId(), parentLineageId: entry.table.lineageId } });
    else fresh.push(entry);
    seen.add(entry.table.lineageId);
  }
  return { fresh, conflicts };
}

/** "Replace": the imported table takes the local one's place, under its id. */
export function costTableAsReplacement(incoming: LibraryCostTable, existing: LibraryCostTable): LibraryCostTable {
  return { table: { ...incoming.table, id: existing.table.id } };
}

/** "Keep both": the imported table arrives as one of its own, recording its source; its name marked as a copy. */
export function costTableAsCopy(incoming: LibraryCostTable, copyLabel: LocalizedText): LibraryCostTable {
  const id = generateId();
  const lineageId = generateId();
  const name: LocalizedText = {};
  for (const lang of ["fr", "en"] as const) if (incoming.table.name[lang]) name[lang] = `${incoming.table.name[lang]} (${copyLabel[lang] ?? copyLabel.fr ?? "copy"})`;
  return { table: { ...incoming.table, id, lineageId, parentLineageId: incoming.table.lineageId, name } };
}
