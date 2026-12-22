import type { LocalizedText } from "./protocol-template";
import { findStatus, statusName, STATUS_STAGES, type ProtocolStatusDef, type StatusStage } from "./protocol-statuses";
import type { FacetField, ProtocolFacets } from "./portfolio-facets";
import { storedValue } from "./storage/stored-value";

/**
 * The Statistics page's sums (docs/planning/research-portfolio-plan.md §5): a dashboard is a list
 * of widgets, each a measure grouped by a dimension (and split by a second one), over the
 * protocols its filters keep. Pure: it reads facets (`portfolio-facets.ts`), with each protocol's
 * assignees, and returns numbers with their labels. The instance's dashboards are the library
 * `dashboards` (`instance:edit`), `localStorage` `linkr-sd-dashboards` client-only.
 */

export const DASHBOARDS_KEY = "linkr-sd-dashboards";
export const DASHBOARDS_CHANGED_EVENT = "study-designer:dashboards-changed";

export const PERIOD_UNITS = ["month", "quarter", "year"] as const;
export type PeriodUnit = (typeof PERIOD_UNITS)[number];

/** A protocol's date: made, last changed, or when it first reached a status (`status:<id>`). */
export type DateSource = "created" | "updated" | `status:${string}`;

export const INDICATORS = ["variables", "conceptSets", "criteria", "budget"] as const;
export type Indicator = (typeof INDICATORS)[number];

export type Dimension =
  | { kind: "status" }
  | { kind: "stage" }
  | { kind: "template" }
  | { kind: "studyType" }
  | { kind: "assignee" }
  /** Every badge, or those of one category (`AAP` for `AAP::Datae`), by what follows it. */
  | { kind: "badge"; category?: string }
  | { kind: "period"; date: DateSource; unit: PeriodUnit }
  /** A typed field, by its key across templates: a date by `unit`, a number in `bins` (their lower edges). */
  | { kind: "field"; key: string; unit?: PeriodUnit; bins?: number[] };

export type DimensionKind = Dimension["kind"];
export const DIMENSION_KINDS: readonly DimensionKind[] = ["status", "stage", "template", "studyType", "assignee", "badge", "period", "field"];

export type ValueSource = { indicator: Indicator } | { field: string };
export type Measure = { kind: "count" } | { kind: "sum" | "median"; of: ValueSource };

export interface WidgetFilters {
  statuses?: string[];
  stages?: StatusStage[];
  /** Template lineages. */
  templates?: string[];
  /** Badges that must all be there (`AAP::Datae` and `AAP::Déposé`), in any case. */
  badges?: string[];
  /** ISO dates, both included, on `date` (made, by default). */
  period?: { date: DateSource; from?: string; to?: string };
}

export const DISPLAYS = ["number", "bar", "line", "table"] as const;
export type WidgetDisplay = (typeof DISPLAYS)[number];

export interface Widget {
  id: string;
  title: LocalizedText;
  measure: Measure;
  groupBy?: Dimension;
  splitBy?: Dimension;
  filters: WidgetFilters;
  display: WidgetDisplay;
  /** Where it sits on the dashboard's grid; placed after the others when it has no place yet. */
  layout?: WidgetLayout;
}

/** A widget's place on the grid: column and row of its top left corner, its width and height in cells. */
export interface WidgetLayout {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** The dashboard's grid: its columns, a widget's bounds in cells. */
export const GRID = { cols: 12, minW: 2, minH: 3, maxH: 30 } as const;

/** The size a widget takes when it is placed: a number is small, a chart or a table wider and taller. */
export function defaultWidgetSize(display: WidgetDisplay): { w: number; h: number } {
  return display === "number" ? { w: 3, h: 4 } : display === "bar" ? { w: 4, h: 7 } : { w: 6, h: 7 };
}

/**
 * Every widget with its place: a stored one kept (within the grid), each other one put at the first
 * free spot from the top left, in the dashboard's order, at its display's size.
 */
export function placeWidgets(widgets: readonly Widget[]): (Widget & { layout: WidgetLayout })[] {
  const taken: WidgetLayout[] = [];
  const overlaps = (a: WidgetLayout) => taken.some((b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h);
  const placed = widgets.map((w) => {
    if (!w.layout) return null;
    taken.push(w.layout);
    return { ...w, layout: w.layout };
  });
  return widgets.map((w, i) => {
    const kept = placed[i];
    if (kept) return kept;
    const { w: width, h } = defaultWidgetSize(w.display);
    for (let y = 0; ; y++) {
      for (let x = 0; x + width <= GRID.cols; x++) {
        const spot = { x, y, w: width, h };
        if (!overlaps(spot)) {
          taken.push(spot);
          return { ...w, layout: spot };
        }
      }
    }
  });
}

export interface Dashboard {
  id: string;
  title: LocalizedText;
  widgets: Widget[];
}

/** A protocol as the statistics see it. */
export interface PortfolioRow {
  id: string;
  facets: ProtocolFacets;
  assignees: { userId: number; displayName: string }[];
}

/** What labels a dimension's values: the instance's statuses, the page's language, a few words. */
export interface StatsContext {
  statuses: readonly ProtocolStatusDef[];
  lang: string;
  t: (key: string) => string;
}

export interface Group {
  key: string;
  label: string;
  /** The measure over the group's protocols. */
  value: number;
  /** How many protocols. */
  count: number;
}

export interface WidgetResult {
  /** The measure over every protocol kept (a protocol in two groups counts once here). */
  total: number;
  count: number;
  groups: Group[];
  /** With `splitBy`: its values as columns, and each group's cell for each. */
  split?: { columns: { key: string; label: string }[]; cells: Record<string, Record<string, number>> };
  /** The measure is money: its currency (the first one met; a widget over several says so in `mixedCurrencies`). */
  currency?: string;
  mixedCurrencies?: boolean;
}

/** A group for the protocols with no value: always last. */
export const NO_VALUE = "";

const lower = (s: string) => s.trim().toLocaleLowerCase();
/** A text in `lang`, else in the other language. */
const text = (l: LocalizedText | undefined, lang: string) => (lang === "fr" ? l?.fr || l?.en : l?.en || l?.fr)?.trim() ?? "";

// ── Dates and periods ──

export function dateOf(row: PortfolioRow, source: DateSource): string {
  if (source === "created") return row.facets.createdAt;
  if (source === "updated") return row.facets.updatedAt;
  const status = source.slice("status:".length);
  return row.facets.history.find((h) => h.status === status)?.at ?? "";
}

/** The period an ISO date falls in, as a key that sorts: `2026`, `2026-Q2`, `2026-05`. */
export function periodKey(iso: string, unit: PeriodUnit): string {
  const m = /^(\d{4})-(\d{2})/.exec(iso);
  if (!m) return NO_VALUE;
  if (unit === "year") return m[1];
  if (unit === "month") return `${m[1]}-${m[2]}`;
  return `${m[1]}-Q${Math.ceil(Number(m[2]) / 3)}`;
}

function nextPeriod(key: string, unit: PeriodUnit): string {
  const year = Number(key.slice(0, 4));
  if (unit === "year") return String(year + 1);
  if (unit === "quarter") {
    const q = Number(key.slice(6));
    return q === 4 ? `${year + 1}-Q1` : `${year}-Q${q + 1}`;
  }
  const month = Number(key.slice(5));
  return month === 12 ? `${year + 1}-01` : `${year}-${String(month + 1).padStart(2, "0")}`;
}

/** Every period from the first to the last, the empty ones included (a line over time has no hole). */
export function periodRange(first: string, last: string, unit: PeriodUnit): string[] {
  const out: string[] = [];
  for (let k = first; k <= last && out.length < 1200; k = nextPeriod(k, unit)) out.push(k);
  return out;
}

export function periodLabel(key: string, unit: PeriodUnit, lang: string): string {
  if (unit !== "month") return key.replace("-", " ");
  const [y, m] = key.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString(lang === "fr" ? "fr-FR" : "en-GB", { month: "short", year: "numeric", timeZone: "UTC" });
}

// ── Values ──

function fieldOf(row: PortfolioRow, key: string): FacetField | undefined {
  return row.facets.fields.find((f) => f.key === key);
}

/** A protocol's number for a measure: an indicator, or a number field; undefined when it has none. */
export function sourceValue(row: PortfolioRow, source: ValueSource): number | undefined {
  if ("indicator" in source) {
    if (source.indicator === "budget") return row.facets.indicators.budget?.total;
    return row.facets.indicators[source.indicator];
  }
  const v = fieldOf(row, source.field)?.value;
  return typeof v === "number" ? v : undefined;
}

function binLabel(bins: readonly number[], i: number, lang: string): string {
  const n = (v: number) => v.toLocaleString(lang === "fr" ? "fr-FR" : "en-GB");
  if (i < 0) return `< ${n(bins[0])}`;
  if (i === bins.length - 1) return `≥ ${n(bins[i])}`;
  return `${n(bins[i])} – ${n(bins[i + 1])}`;
}

/** The values of a dimension a protocol has, as keys and labels: several for badges, assignees, a multiple choice. */
export function dimensionValues(row: PortfolioRow, dim: Dimension, ctx: StatsContext): { key: string; label: string }[] {
  const none = [{ key: NO_VALUE, label: ctx.t("sd.stats.noValue") }];
  const f = row.facets;
  switch (dim.kind) {
    case "status":
      return f.status ? [{ key: f.status, label: statusName(f.status, ctx.lang, ctx.statuses) }] : none;
    case "stage": {
      const stage = findStatus(f.status, ctx.statuses)?.stage;
      return stage ? [{ key: stage, label: ctx.t(`sd.statuses.stage.${stage}`) }] : none;
    }
    case "template":
      return [{ key: f.template.id, label: text(f.template.name, ctx.lang) || f.template.id }];
    case "studyType":
      return f.studyType ? [{ key: f.studyType, label: ctx.t(`sd.studyType.${f.studyType}`) }] : none;
    case "assignee":
      return row.assignees.length ? row.assignees.map((a) => ({ key: String(a.userId), label: a.displayName })) : none;
    case "badge": {
      const prefix = dim.category ? `${lower(dim.category)}::` : "";
      const found = f.badges
        .filter((b) => !prefix || lower(b).startsWith(prefix))
        .map((b) => b.trim().slice(prefix.length).trim())
        .filter(Boolean);
      const seen = new Map(found.map((b) => [lower(b), b]));
      return seen.size ? [...seen].map(([key, label]) => ({ key, label })) : none;
    }
    case "period": {
      const key = periodKey(dateOf(row, dim.date), dim.unit);
      return key ? [{ key, label: periodLabel(key, dim.unit, ctx.lang) }] : none;
    }
    case "field": {
      const field = fieldOf(row, dim.key);
      const v = field?.value;
      if (!field || v === undefined) return none;
      if (Array.isArray(v)) return v.length ? v.map((id) => ({ key: id, label: text(field.options?.[id], ctx.lang) || id })) : none;
      if (typeof v === "boolean") return [{ key: v ? "yes" : "no", label: ctx.t(v ? "sd.fields.yes" : "sd.fields.no") }];
      if (typeof v === "number") {
        const bins = dim.bins?.length ? [...dim.bins].sort((a, b) => a - b) : null;
        if (!bins) return [{ key: String(v), label: v.toLocaleString(ctx.lang === "fr" ? "fr-FR" : "en-GB") + (field.unit ? ` ${field.unit}` : "") }];
        let i = -1;
        while (i + 1 < bins.length && v >= bins[i + 1]) i++;
        return [{ key: `bin:${String(i + 1).padStart(3, "0")}`, label: binLabel(bins, i, ctx.lang) }];
      }
      const key = periodKey(v, dim.unit ?? "year");
      return key ? [{ key, label: periodLabel(key, dim.unit ?? "year", ctx.lang) }] : none;
    }
  }
}

// ── Filters ──

export function keeps(row: PortfolioRow, filters: WidgetFilters, statuses: readonly ProtocolStatusDef[]): boolean {
  const f = row.facets;
  if (filters.statuses?.length && !filters.statuses.includes(f.status)) return false;
  if (filters.stages?.length) {
    const stage = findStatus(f.status, statuses)?.stage;
    if (!stage || !filters.stages.includes(stage)) return false;
  }
  if (filters.templates?.length && !filters.templates.includes(f.template.id)) return false;
  if (filters.badges?.length) {
    const has = new Set(f.badges.map(lower));
    if (!filters.badges.every((b) => has.has(lower(b)))) return false;
  }
  const p = filters.period;
  if (p && (p.from || p.to)) {
    const day = dateOf(row, p.date).slice(0, 10);
    if (!day || (p.from && day < p.from) || (p.to && day > p.to)) return false;
  }
  return true;
}

// ── Measures ──

export function median(values: readonly number[]): number {
  if (!values.length) return 0;
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

function measure(rows: readonly PortfolioRow[], m: Measure): number {
  if (m.kind === "count") return rows.length;
  const values = rows.map((r) => sourceValue(r, m.of)).filter((v): v is number => v !== undefined);
  return m.kind === "sum" ? values.reduce((a, b) => a + b, 0) : median(values);
}

/** How a dimension's groups are ordered: the statuses' and stages' own order, time, bins; else the largest first. */
function orderGroups(dim: Dimension, groups: Group[], ctx: StatsContext): Group[] {
  const rank = (key: string): number | string | null => {
    if (dim.kind === "status") return ctx.statuses.findIndex((s) => s.id === key);
    if (dim.kind === "stage") return STATUS_STAGES.indexOf(key as StatusStage);
    if (dim.kind === "period" || (dim.kind === "field" && (/^\d{4}/.test(key) || key.startsWith("bin:")))) return key;
    if (dim.kind === "field" && /^-?\d/.test(key)) return Number(key);
    return null;
  };
  return [...groups].sort((a, b) => {
    if (a.key === NO_VALUE || b.key === NO_VALUE) return a.key === NO_VALUE ? 1 : -1;
    const ra = rank(a.key);
    const rb = rank(b.key);
    if (ra !== null && rb !== null) return ra < rb ? -1 : ra > rb ? 1 : 0;
    return b.value - a.value || a.label.localeCompare(b.label);
  });
}

const timeLike = (dim: Dimension) => dim.kind === "period" || (dim.kind === "field" && !dim.bins?.length && dim.unit !== undefined);

function groupRows(rows: readonly PortfolioRow[], dim: Dimension, ctx: StatsContext): Map<string, { label: string; rows: PortfolioRow[] }> {
  const groups = new Map<string, { label: string; rows: PortfolioRow[] }>();
  for (const row of rows)
    for (const v of dimensionValues(row, dim, ctx)) {
      const g = groups.get(v.key) ?? { label: v.label, rows: [] };
      g.rows.push(row);
      groups.set(v.key, g);
    }
  // Over time, the empty periods between the first and the last are groups too.
  if (timeLike(dim)) {
    const keys = [...groups.keys()].filter((k) => k !== NO_VALUE).sort();
    const unit = dim.kind === "period" ? dim.unit : dim.kind === "field" ? (dim.unit ?? "year") : "year";
    if (keys.length > 1) for (const k of periodRange(keys[0], keys[keys.length - 1], unit)) if (!groups.has(k)) groups.set(k, { label: periodLabel(k, unit, ctx.lang), rows: [] });
  }
  return groups;
}

export function computeWidget(widget: Widget, all: readonly PortfolioRow[], ctx: StatsContext): WidgetResult {
  const rows = all.filter((r) => keeps(r, widget.filters, ctx.statuses));
  const result: WidgetResult = { total: measure(rows, widget.measure), count: rows.length, groups: [] };
  if (widget.measure.kind !== "count" && "indicator" in widget.measure.of && widget.measure.of.indicator === "budget") {
    const currencies = new Set(rows.map((r) => r.facets.indicators.budget?.currency).filter(Boolean) as string[]);
    result.currency = [...currencies][0];
    if (currencies.size > 1) result.mixedCurrencies = true;
  }
  if (!widget.groupBy) return result;
  const grouped = groupRows(rows, widget.groupBy, ctx);
  result.groups = orderGroups(
    widget.groupBy,
    [...grouped].map(([key, g]) => ({ key, label: g.label, value: measure(g.rows, widget.measure), count: g.rows.length })),
    ctx,
  );
  if (widget.splitBy) {
    const columns = orderGroups(
      widget.splitBy,
      [...groupRows(rows, widget.splitBy, ctx)].map(([key, g]) => ({ key, label: g.label, value: measure(g.rows, widget.measure), count: g.rows.length })),
      ctx,
    );
    const cells: Record<string, Record<string, number>> = {};
    for (const g of result.groups) {
      const inGroup = grouped.get(g.key)?.rows ?? [];
      const split = groupRows(inGroup, widget.splitBy, ctx);
      cells[g.key] = Object.fromEntries(columns.map((c) => [c.key, measure(split.get(c.key)?.rows ?? [], widget.measure)]));
    }
    result.split = { columns: columns.map(({ key, label }) => ({ key, label })), cells };
  }
  return result;
}

// ── CSV ──

function csvCell(v: string | number): string {
  const s = String(v);
  // A cell a spreadsheet would read as a formula is kept as text.
  const safe = /^[=+\-@\t\r]/.test(s) && typeof v !== "number" ? `'${s}` : s;
  return /[",;\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

/** A widget's numbers as CSV: one line a group (and a column a split value), then the total. */
export function widgetCsv(result: WidgetResult, headers: { group: string; value: string; count: string; total: string }): string {
  const lines: (string | number)[][] = [];
  if (result.split) {
    lines.push([headers.group, ...result.split.columns.map((c) => c.label), headers.value]);
    for (const g of result.groups) lines.push([g.label, ...result.split.columns.map((c) => result.split!.cells[g.key]?.[c.key] ?? 0), g.value]);
  } else {
    lines.push([headers.group, headers.value, headers.count]);
    for (const g of result.groups) lines.push([g.label, g.value, g.count]);
  }
  lines.push([headers.total, result.total, result.count]);
  return lines.map((l) => l.map(csvCell).join(",")).join("\r\n") + "\r\n";
}

// ── The instance's dashboards ──

export const DEFAULT_DASHBOARDS: readonly Dashboard[] = [
  {
    id: "overview",
    title: { fr: "Vue d'ensemble", en: "Overview" },
    widgets: [
      { id: "total", title: { fr: "Protocoles", en: "Protocols" }, measure: { kind: "count" }, filters: {}, display: "number", layout: { x: 0, y: 0, w: 3, h: 7 } },
      { id: "by-status", title: { fr: "Par statut", en: "By status" }, measure: { kind: "count" }, groupBy: { kind: "status" }, filters: {}, display: "bar", layout: { x: 3, y: 0, w: 4, h: 7 } },
      { id: "by-template", title: { fr: "Par template", en: "By template" }, measure: { kind: "count" }, groupBy: { kind: "template" }, filters: {}, display: "bar", layout: { x: 7, y: 0, w: 5, h: 7 } },
      { id: "by-quarter", title: { fr: "Créés par trimestre", en: "Created per quarter" }, measure: { kind: "count" }, groupBy: { kind: "period", date: "created", unit: "quarter" }, filters: {}, display: "line", layout: { x: 0, y: 7, w: 6, h: 7 } },
      { id: "by-type", title: { fr: "Par type d'étude", en: "By study type" }, measure: { kind: "count" }, groupBy: { kind: "studyType" }, splitBy: { kind: "stage" }, filters: {}, display: "table", layout: { x: 6, y: 7, w: 6, h: 7 } },
    ],
  },
];

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const strings = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : undefined);
const isDate = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);
const isDateSource = (v: unknown): v is DateSource => v === "created" || v === "updated" || (typeof v === "string" && v.startsWith("status:") && v.length > 7);
const readText = (v: unknown): LocalizedText => (isObj(v) ? { fr: typeof v.fr === "string" ? v.fr : "", en: typeof v.en === "string" ? v.en : "" } : { fr: "", en: "" });

export function readDimension(v: unknown): Dimension | undefined {
  if (!isObj(v)) return undefined;
  const unit = PERIOD_UNITS.includes(v.unit as PeriodUnit) ? (v.unit as PeriodUnit) : undefined;
  switch (v.kind) {
    case "status":
    case "stage":
    case "template":
    case "studyType":
    case "assignee":
      return { kind: v.kind };
    case "badge":
      return typeof v.category === "string" && v.category.trim() ? { kind: "badge", category: v.category.trim() } : { kind: "badge" };
    case "period":
      return isDateSource(v.date) && unit ? { kind: "period", date: v.date, unit } : undefined;
    case "field": {
      if (typeof v.key !== "string" || !v.key) return undefined;
      const bins = Array.isArray(v.bins) ? v.bins.filter((b): b is number => typeof b === "number" && Number.isFinite(b)) : [];
      return { kind: "field", key: v.key, ...(unit ? { unit } : {}), ...(bins.length ? { bins } : {}) };
    }
  }
  return undefined;
}

function readSource(v: unknown): ValueSource | undefined {
  if (!isObj(v)) return undefined;
  if (INDICATORS.includes(v.indicator as Indicator)) return { indicator: v.indicator as Indicator };
  return typeof v.field === "string" && v.field ? { field: v.field } : undefined;
}

function readMeasure(v: unknown): Measure {
  if (isObj(v) && (v.kind === "sum" || v.kind === "median")) {
    const of = readSource(v.of);
    if (of) return { kind: v.kind, of };
  }
  return { kind: "count" };
}

function readFilters(v: unknown): WidgetFilters {
  if (!isObj(v)) return {};
  const out: WidgetFilters = {};
  const statuses = strings(v.statuses);
  if (statuses?.length) out.statuses = statuses;
  const stages = strings(v.stages)?.filter((s): s is StatusStage => STATUS_STAGES.includes(s as StatusStage));
  if (stages?.length) out.stages = stages;
  const templates = strings(v.templates);
  if (templates?.length) out.templates = templates;
  const badges = strings(v.badges)?.filter((b) => b.trim());
  if (badges?.length) out.badges = badges;
  if (isObj(v.period)) {
    const p = v.period;
    const period = { date: isDateSource(p.date) ? p.date : ("created" as DateSource), ...(isDate(p.from) ? { from: p.from } : {}), ...(isDate(p.to) ? { to: p.to } : {}) };
    if (period.from || period.to) out.period = period;
  }
  return out;
}

export function readWidget(v: unknown): Widget | null {
  if (!isObj(v) || typeof v.id !== "string" || !v.id) return null;
  const groupBy = readDimension(v.groupBy);
  const splitBy = groupBy ? readDimension(v.splitBy) : undefined;
  const display = DISPLAYS.includes(v.display as WidgetDisplay) ? (v.display as WidgetDisplay) : groupBy ? "bar" : "number";
  return {
    id: v.id,
    title: readText(v.title),
    measure: readMeasure(v.measure),
    ...(groupBy ? { groupBy } : {}),
    ...(splitBy ? { splitBy } : {}),
    filters: readFilters(v.filters),
    display: groupBy ? display : "number",
    ...(readLayout(v.layout) ? { layout: readLayout(v.layout) } : {}),
  };
}

/** A stored place on the grid, kept whole numbers within its bounds; none when unreadable. */
export function readLayout(v: unknown): WidgetLayout | undefined {
  if (!isObj(v)) return undefined;
  const n = (k: string) => (typeof v[k] === "number" && Number.isFinite(v[k]) ? Math.round(v[k] as number) : NaN);
  const [x, y, w, h] = [n("x"), n("y"), n("w"), n("h")];
  if ([x, y, w, h].some(Number.isNaN)) return undefined;
  const width = Math.min(GRID.cols, Math.max(GRID.minW, w));
  return { x: Math.min(GRID.cols - width, Math.max(0, x)), y: Math.min(10_000, Math.max(0, y)), w: width, h: Math.min(GRID.maxH, Math.max(GRID.minH, h)) };
}

/** The stored dashboards, ids unique; the default one when none is stored or readable. */
export function parseDashboards(raw: string | null): Dashboard[] {
  if (!raw) return structuredClone([...DEFAULT_DASHBOARDS]);
  try {
    const parsed: unknown = JSON.parse(raw);
    const list = Array.isArray(parsed) ? parsed : isObj(parsed) ? parsed.dashboards : undefined;
    if (!Array.isArray(list)) return structuredClone([...DEFAULT_DASHBOARDS]);
    const seen = new Set<string>();
    const out: Dashboard[] = [];
    for (const d of list) {
      if (!isObj(d) || typeof d.id !== "string" || !d.id || seen.has(d.id)) continue;
      seen.add(d.id);
      const ids = new Set<string>();
      const widgets = (Array.isArray(d.widgets) ? d.widgets : []).map(readWidget).filter((w): w is Widget => !!w && !ids.has(w.id) && !!ids.add(w.id));
      out.push({ id: d.id, title: readText(d.title), widgets });
    }
    return out.length ? out : structuredClone([...DEFAULT_DASHBOARDS]);
  } catch {
    return structuredClone([...DEFAULT_DASHBOARDS]);
  }
}

export function serializeDashboards(dashboards: readonly Dashboard[]): string {
  return JSON.stringify({ version: 1, dashboards });
}

export const dashboardStore = storedValue<Dashboard[]>({
  kind: "dashboards",
  key: DASHBOARDS_KEY,
  event: DASHBOARDS_CHANGED_EVENT,
  parse: parseDashboards,
  serialize: serializeDashboards,
});

/** The fields the protocols have, by key, for the widget editor: label (the first met), type. */
export function knownFields(rows: readonly PortfolioRow[]): { key: string; label: LocalizedText; type: FacetField["type"]; tagged: boolean }[] {
  const out = new Map<string, { key: string; label: LocalizedText; type: FacetField["type"]; tagged: boolean }>();
  for (const r of rows) for (const f of r.facets.fields) if (!out.has(f.key)) out.set(f.key, { key: f.key, label: f.label, type: f.type, tagged: f.key.startsWith("tag:") });
  return [...out.values()];
}
