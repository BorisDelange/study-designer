import JSZip from "jszip";
import type { Authored } from "@/lib/user-profile";
import { fileSlug } from "./backup";
import { generateId } from "./defaults";
import { localizedText, type LocalizedText } from "./protocol-template";
import { parseProtocolLicense } from "./protocol-summary";
import type { ProtocolLicense } from "./types";

/**
 * Cost references (plan: `docs/planning/budget-plan.md`): the tables a budget takes its costs
 * from, each an entity like a template (lineage, versions, licence, README, a folder to share,
 * Linkr's catalogs). A table has no kind: it holds rows of three kinds, each kind a section of
 * its own, so that one table gathers what one document (a call's grid, a hospital's) gives:
 *
 * - **salary grid**: profiles by grade and step, each with a gross pay (typed, or computed from
 *   an index and the value of the index point), and the employer's contribution rates by status
 *   (permanent, contractual…), which give the loaded monthly cost;
 * - **unit costs**: an item, its unit, its cost;
 * - **rates**: a rule (management fees, overheads) and its percentage.
 *
 * Every table cites its sources. Amounts are integers in cents and rates in hundredths of a
 * percent (basis points), so totals never drift. Kept in `localStorage`
 * `linkr-sd-cost-references` as `{ version: 1, tables: [{ table, versions }] }`. Study Designer
 * ships no figures: tables come from the documents the user or a funder provides.
 */

/** The kinds of rows a table holds, in the order its sections show them. */
export const COST_KINDS = ["salary", "unit", "rate"] as const;
export type CostKind = (typeof COST_KINDS)[number];

export const CURRENCIES = ["EUR", "USD"] as const;
export type Currency = (typeof CURRENCIES)[number];

export interface CostSource {
  id: string;
  /** The document: a decree, a call's annex, a hospital's grid. */
  title: string;
  url?: string;
  /** Its date, `YYYY-MM-DD`. */
  date?: string;
}

/** A status and the employer's contribution rate it carries (`rate` in basis points: 3398 = 33.98 %). */
export interface EmployerRate {
  id: string;
  label: LocalizedText;
  rate: number;
}

export interface SalaryRow {
  id: string;
  /** The job (research engineer, nurse…). */
  profile: LocalizedText;
  grade?: string;
  step?: string;
  /** The index the pay is computed from (France: indice majoré); with the table's point value. */
  index?: number;
  /** The gross pay typed, in cents, per the grid's `period`; unused when `index` and the point value give it. */
  gross?: number;
  sourceId?: string;
  note?: string;
}

export interface SalaryGrid {
  /** The period of the amounts typed: a month or a year. */
  period: "month" | "year";
  /** The yearly gross pay of index 100, in cents (France: 590 734 since 1 July 2023), when pay follows an index. */
  index100Value?: number;
  rates: EmployerRate[];
  rows: SalaryRow[];
}

export interface UnitCostRow {
  id: string;
  item: LocalizedText;
  category?: string;
  unit: LocalizedText;
  /** Cents per unit. */
  cost: number;
  sourceId?: string;
  note?: string;
}

export interface RateRow {
  id: string;
  label: LocalizedText;
  /** Basis points: 1000 = 10 %. */
  rate: number;
  /** What it applies to, in words (staff costs, all eligible costs…). */
  appliesTo: LocalizedText;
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
  readme?: string;
  license?: ProtocolLicense;
  salary: SalaryGrid;
  units: UnitCostRow[];
  rates: RateRow[];
  createdAt: string;
  updatedAt: string;
}

export interface PublishedCostTable {
  version: string;
  publishedAt: string;
  table: CostTable;
}

export interface LibraryCostTable {
  /** The draft. */
  table: CostTable;
  versions: PublishedCostTable[];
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
 * An amount typed by a user, in cents: "1 234,56", "1234.56", "1,234.56", "1 234 €". Null when it
 * is not a number. A comma or a dot followed by one or two digits at the end is the decimal mark.
 */
export function parseAmount(text: string): number | null {
  const clean = text.replace(/[\s  €$]/g, "");
  if (!clean) return null;
  const m = /^(-?)([\d.,]*?)(?:[.,](\d{1,2}))?$/.exec(clean);
  if (!m || !/\d/.test(m[2] + (m[3] ?? ""))) return null;
  const whole = m[2].replace(/[.,]/g, "");
  if (!/^\d*$/.test(whole)) return null;
  const cents = Number(whole || "0") * 100 + Number((m[3] ?? "0").padEnd(2, "0"));
  return m[1] ? -cents : cents;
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

/** A percentage typed ("33,98", "33.98 %"), in basis points; null when it is not one. */
export function parseRate(text: string): number | null {
  const clean = text.replace(/[\s %]/g, "").replace(",", ".");
  if (!/^-?\d+(\.\d{0,2})?$/.test(clean)) return null;
  return Math.round(Number(clean) * 100);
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

/** The monthly gross pay of a row, in cents: from its index and the point value, else as typed. Null when neither gives it. */
export function monthlyGross(row: SalaryRow, grid: SalaryGrid): number | null {
  if (row.index !== undefined && grid.index100Value !== undefined) return Math.round((row.index * grid.index100Value) / 100 / 12);
  if (row.gross === undefined) return null;
  return grid.period === "year" ? Math.round(row.gross / 12) : row.gross;
}

/** The loaded monthly cost: the gross and the employer's contributions at `rate` (basis points). */
export function loadedMonthlyCost(gross: number, rate: number): number {
  return Math.round((gross * (10000 + rate)) / 10000);
}

// ── Tables ──

export function emptyContents(): Pick<CostTable, "salary" | "units" | "rates"> {
  return { salary: { period: "month", rates: [], rows: [] }, units: [], rates: [] };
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
      ...emptyContents(),
      createdAt: now,
      updatedAt: now,
      ...options.authored,
    },
    versions: [],
  };
}

/** The draft changed: stamped. */
export function updateCostTable(entry: LibraryCostTable, table: CostTable, now = new Date()): LibraryCostTable {
  return { ...entry, table: { ...table, updatedAt: stamp(now) } };
}

export function costTableName(table: Pick<CostTable, "name">, locale: string): string {
  return localizedText(table.name, locale);
}

/** How many rows of a kind the table holds. */
export function sectionRowCount(table: CostTable, kind: CostKind): number {
  return kind === "salary" ? table.salary.rows.length : kind === "unit" ? table.units.length : table.rates.length;
}

/** How many rows the table holds, all kinds together. */
export function rowCount(table: CostTable): number {
  return COST_KINDS.reduce((n, kind) => n + sectionRowCount(table, kind), 0);
}

/** Whether a section holds anything: rows, or for the salary grid its settings (statuses, point value). */
export function sectionInUse(table: CostTable, kind: CostKind): boolean {
  if (kind === "salary") return table.salary.rows.length > 0 || table.salary.rates.length > 0 || table.salary.index100Value !== undefined;
  return sectionRowCount(table, kind) > 0;
}

/** The version a budget takes: the last published, else the draft. */
export function currentCostVersion(entry: LibraryCostTable): CostTable {
  return entry.versions.length ? entry.versions[entry.versions.length - 1].table : entry.table;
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

export function hasUnpublishedCostChanges(entry: LibraryCostTable): boolean {
  if (!entry.versions.length) return true;
  return costTableFingerprint(entry.table) !== costTableFingerprint(currentCostVersion(entry));
}

/** *Publish version x.y.z*: the draft, as it is, becomes that version. A version already published is refused. */
export function publishCostVersion(entry: LibraryCostTable, version: string, now = new Date()): LibraryCostTable {
  if (!/^\d+\.\d+\.\d+$/.test(version) || entry.versions.some((v) => v.version === version)) throw new Error("version-taken");
  const table = { ...structuredClone(entry.table), version, updatedAt: stamp(now) };
  return { table, versions: [...entry.versions, { version, publishedAt: stamp(now), table }] };
}

/** The table, copied as a new one ("Duplicate"): its own identity, recording its source; no versions. */
export function duplicateCostTable(entry: LibraryCostTable, name: LocalizedText, options: { now?: Date; authored?: Authored } = {}): LibraryCostTable {
  const now = stamp(options.now ?? new Date());
  const { createdBy: _b, createdByDetails: _d, ...table } = structuredClone(entry.table);
  return {
    table: { ...table, id: generateId(), lineageId: generateId(), parentLineageId: entry.table.lineageId, version: "0.1.0", name, createdAt: now, updatedAt: now, ...options.authored },
    versions: [],
  };
}

export function upsertCostTable(list: LibraryCostTable[], entry: LibraryCostTable): LibraryCostTable[] {
  return list.some((e) => e.table.id === entry.table.id) ? list.map((e) => (e.table.id === entry.table.id ? entry : e)) : [...list, entry];
}

/** Tables whose names, description, organisation or sources hold every word of `search`. */
export function matchesCostSearch(entry: LibraryCostTable, search: string): boolean {
  const words = search.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const t = entry.table;
  const haystack = [t.name.fr, t.name.en, t.description?.fr, t.description?.en, t.organization?.name.fr, t.organization?.name.en, ...t.sources.map((s) => s.title)]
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

function readSalary(v: unknown): SalaryGrid {
  const g = isObj(v) ? v : {};
  return {
    period: g.period === "year" ? "year" : "month",
    ...optional("index100Value", int(g.index100Value)),
    rates: (Array.isArray(g.rates) ? g.rates : []).filter(isObj).map((r) => ({ id: withId(r), label: readText(r.label), rate: int(r.rate) ?? 0 })),
    rows: (Array.isArray(g.rows) ? g.rows : []).filter(isObj).map((r) => ({
      id: withId(r),
      profile: readText(r.profile),
      ...optional("grade", str(r.grade)),
      ...optional("step", str(r.step)),
      ...optional("index", int(r.index)),
      ...optional("gross", int(r.gross)),
      ...rowExtras(r),
    })),
  };
}

/** A table read from outside data (storage, a file); null when it is not one. An unknown currency is refused. */
export function readCostTable(raw: unknown, now = stamp(new Date())): CostTable | null {
  if (!isObj(raw)) return null;
  const currency = (CURRENCIES as readonly string[]).includes(raw.currency as string) ? (raw.currency as Currency) : null;
  if (!currency) return null;
  const org = isObj(raw.organization) ? { ...optional("lineageId", str(raw.organization.lineageId)), name: readText(raw.organization.name) } : undefined;
  const description = readText(raw.description);
  const license = parseProtocolLicense(raw.license);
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
    ...optional("readme", str(raw.readme)),
    ...(license ? { license } : {}),
    salary: readSalary(raw.salary),
    units: (Array.isArray(raw.units) ? raw.units : []).filter(isObj).map((r) => ({
      id: withId(r),
      item: readText(r.item),
      ...optional("category", str(r.category)),
      unit: readText(r.unit),
      cost: int(r.cost) ?? 0,
      ...rowExtras(r),
    })),
    rates: (Array.isArray(raw.rates) ? raw.rates : []).filter(isObj).map((r) => ({ id: withId(r), label: readText(r.label), rate: int(r.rate) ?? 0, appliesTo: readText(r.appliesTo), ...rowExtras(r) })),
    createdAt: str(raw.createdAt) || now,
    updatedAt: str(raw.updatedAt) || str(raw.createdAt) || now,
    ...optional("createdBy", str(raw.createdBy)),
    ...(isObj(raw.createdByDetails) ? { createdByDetails: raw.createdByDetails as Authored["createdByDetails"] } : {}),
  };
}

/** A library entry read from outside data: its draft and published versions (each read as a table); null when the draft is not one. */
export function readCostEntry(raw: unknown): LibraryCostTable | null {
  if (!isObj(raw)) return null;
  const table = readCostTable(raw.table);
  if (!table) return null;
  const versions = (Array.isArray(raw.versions) ? raw.versions : [])
    .filter(isObj)
    .map((v) => {
      const t = readCostTable(v.table);
      return t && str(v.version) ? { version: str(v.version)!, publishedAt: str(v.publishedAt) ?? "", table: { ...t, id: table.id, lineageId: table.lineageId } } : null;
    })
    .filter((v): v is PublishedCostTable => v !== null);
  return { table, versions };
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

export function loadCostLibrary(): LibraryCostTable[] {
  try {
    return parseCostLibrary(localStorage.getItem(COST_REFERENCES_KEY));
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

/** Writes a table under `root`: `entity.json` (type, identity, version, licence, authorship), `cost-table.json` (draft and versions), `README.md`. */
export function writeCostTableFolder(zip: JSZip, root: string, entry: LibraryCostTable, appVersion = ""): void {
  const t = entry.table;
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
        version: currentCostVersion(entry).version,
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
  zip.file(`${root}${COST_TABLE_FILE}`, JSON.stringify({ table: t, versions: entry.versions }, null, 2));
  if (t.readme?.trim()) zip.file(`${root}README.md`, t.readme);
}

export async function packCostTable(entry: LibraryCostTable, appVersion = ""): Promise<ArrayBuffer> {
  const zip = new JSZip();
  writeCostTableFolder(zip, "", entry, appVersion);
  return zip.generateAsync({ type: "arraybuffer", compression: "DEFLATE" });
}

/** A table from a folder written by `writeCostTableFolder`, under a new local id; null when the folder holds none. */
export async function readCostTableFolder(zip: JSZip, root: string): Promise<LibraryCostTable | null> {
  const file = zip.file(`${root}${COST_TABLE_FILE}`);
  if (!file) return null;
  try {
    const entry = readCostEntry(JSON.parse(await file.async("string")));
    if (!entry) return null;
    const id = generateId();
    return { table: { ...entry.table, id }, versions: entry.versions.map((v) => ({ ...v, table: { ...v.table, id } })) };
  } catch {
    return null;
  }
}

/** The tables a ZIP holds: one at its root, or one per folder. Throws `not-a-cost-table` when it holds none. */
export async function unpackCostTables(data: ArrayBuffer | Uint8Array): Promise<LibraryCostTable[]> {
  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(data);
  } catch {
    throw new Error("not-a-cost-table");
  }
  const roots = Object.keys(zip.files)
    .filter((p) => p === COST_TABLE_FILE || p.endsWith(`/${COST_TABLE_FILE}`))
    .map((p) => p.slice(0, p.length - COST_TABLE_FILE.length));
  const out: LibraryCostTable[] = [];
  for (const root of roots) {
    const read = await readCostTableFolder(zip, root);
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

export function partitionCostImport(list: LibraryCostTable[], incoming: LibraryCostTable[]): { fresh: LibraryCostTable[]; conflicts: CostTableConflict[] } {
  const fresh: LibraryCostTable[] = [];
  const conflicts: CostTableConflict[] = [];
  for (const entry of incoming) {
    const existing = list.find((e) => e.table.lineageId === entry.table.lineageId);
    if (existing) conflicts.push({ incoming: entry, existing });
    else fresh.push(entry);
  }
  return { fresh, conflicts };
}

/** "Replace": the imported table takes the local one's place, under its id. */
export function costTableAsReplacement(incoming: LibraryCostTable, existing: LibraryCostTable): LibraryCostTable {
  const id = existing.table.id;
  return { table: { ...incoming.table, id }, versions: incoming.versions.map((v) => ({ ...v, table: { ...v.table, id } })) };
}

/** "Keep both": the imported table arrives as one of its own, recording its source; its name marked as a copy. */
export function costTableAsCopy(incoming: LibraryCostTable, copyLabel: LocalizedText): LibraryCostTable {
  const id = generateId();
  const lineageId = generateId();
  const name: LocalizedText = {};
  for (const lang of ["fr", "en"] as const) if (incoming.table.name[lang]) name[lang] = `${incoming.table.name[lang]} (${copyLabel[lang] ?? copyLabel.fr ?? "copy"})`;
  const relabel = (t: CostTable): CostTable => ({ ...t, id, lineageId, parentLineageId: incoming.table.lineageId, name });
  return { table: relabel(incoming.table), versions: incoming.versions.map((v) => ({ ...v, table: relabel(v.table) })) };
}
