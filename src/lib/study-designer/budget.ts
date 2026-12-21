import { generateId } from "./defaults";
import { COST_NATURES, COST_PERIODS, CURRENCIES, type CostNature, type CostPeriod, type Currency } from "./cost-kinds";
import type { CostRow } from "./cost-references";
import { compareVersions } from "./linkr-format";
import type { LocalizedText } from "./protocol-template";

/**
 * A protocol's budget (plan: `docs/planning/budget-plan.md`), the app's Budget field. The
 * template sets its **sections** (as many as wanted, nested freely, the funder's headings), its
 * currency and its **rules in percent** (management fees, overheads: a rate, a cap, the sections it
 * applies to). The protocol writes its **lines**, each in a section: a job or an item, typed or
 * taken from a cost reference (its values copied), counted as its nature says (a monthly cost ×
 * months × a share of time; an amount × a quantity × periods), and split among the organisations
 * it is for (equal shares, or shares typed). Totals per section (its sub-sections' included),
 * per rule, in all and per organisation. Amounts are integers in cents and rates in basis points
 * (1000 = 10 %), every sum exact. Pure.
 */

// ── The template's settings ──

export interface BudgetSection {
  id: string;
  label: LocalizedText;
  children?: BudgetSection[];
  /** The funder's cap on it (a template's section only): a protocol over it is warned, not stopped. */
  cap?: BudgetCap;
}

/** A section's cap: an amount (cents), a share (basis points) of the direct costs or of the total, or both. */
export interface BudgetCap {
  amount?: number;
  share?: number;
  /** What the share is of; the total when not said. */
  of?: "direct" | "total";
}

export interface BudgetRule {
  id: string;
  label: LocalizedText;
  /** Basis points, the rate a protocol starts with. */
  rate: number;
  /** The highest rate a protocol may set; none: any. */
  max?: number;
  /** Whether a protocol sets its own rate (up to `max`); else the template's applies. */
  editable?: boolean;
  /** The sections whose totals it applies to (their sub-sections' included); empty: every line, unless `onSections`. */
  base: string[];
  /** Applies to the total so far instead (every line and the rules before it): a fee on the whole. */
  onTotal?: boolean;
  /**
   * Applies to the sections of `base` only, even when it names none (they were removed, or none is
   * picked yet): then to nothing, never to every line.
   */
  onSections?: boolean;
}

/** Whether a rule applies to sections (the ones `base` names, maybe none) rather than to every line or to the total. */
export const appliesToSections = (rule: Pick<BudgetRule, "base" | "onTotal" | "onSections">): boolean => !rule.onTotal && (rule.onSections === true || rule.base.length > 0);

export interface BudgetConfig {
  currency: Currency;
  sections: BudgetSection[];
  rules: BudgetRule[];
}

// ── The protocol's lines ──

/** An organisation a line is for: one of the directory's (its lineage), its name kept; its share in basis points, or an equal one. */
export interface BudgetShare {
  lineageId?: string;
  name: LocalizedText;
  share?: number;
}

export interface BudgetLine {
  id: string;
  sectionId: string;
  label: LocalizedText;
  nature: CostNature;
  /** Cents, per `per`. */
  amount: number;
  per: CostPeriod;
  unit?: LocalizedText;
  /** A personnel line's share of time (0.5 for half time); another's quantity (units, trips). */
  quantity: number;
  /** How many periods it runs (months for an amount a month); unused for `unit` and `once`. */
  duration?: number;
  organizations: BudgetShare[];
  /** The cost reference row its values were copied from. */
  source?: BudgetSource;
  note?: string;
}

/**
 * The cost reference row a line's values were copied from: its table (lineage, version, currency,
 * whether its costs include VAT), the row, and the row's values as they were copied, so that a
 * change of the table shows even when its version stays the same (and a change made to the line
 * itself is not taken for one).
 */
export interface BudgetSource {
  tableLineageId: string;
  version: string;
  rowId: string;
  copied?: CopiedRow;
  /** The table's currency when copied (none: a line copied before it was kept). */
  currency?: Currency;
  /** Whether the table's costs included VAT when copied (none: a line copied before it was kept). */
  vatIncluded?: boolean;
}

/** What a line copies from a cost row. */
export type CopiedRow = Pick<CostRow, "amount" | "per" | "nature" | "unit">;

const copiedOf = (row: CopiedRow): CopiedRow => ({ amount: row.amount, per: row.per, nature: row.nature, ...(row.per === "unit" && row.unit && Object.keys(row.unit).length ? { unit: { ...row.unit } } : {}) });

export interface ProtocolBudget {
  lines: BudgetLine[];
  /** The rates the protocol set for the template's editable rules, by rule id (basis points). */
  rates: Record<string, number>;
  /** The protocol's own sections, once it changed them (added, named, moved, deleted); else the template's. */
  sections?: BudgetSection[];
  /** Rules in percent the protocol adds after the template's (a fee on the whole), its rate its own. */
  rules?: BudgetRule[];
}

/** The settings a Budget field starts with: no section, no rule (the protocol adds its sections). */
export function defaultBudgetConfig(): BudgetConfig {
  return { currency: "EUR", sections: [], rules: [] };
}

/**
 * The budget as a protocol shows it: its own sections when it changed them (the template's
 * otherwise, its starting layout); the template's rules, then the protocol's own.
 */
export function budgetLayout(config: BudgetConfig, budget: Pick<ProtocolBudget, "sections" | "rules">): BudgetConfig {
  const own = (budget.rules ?? []).filter((r) => !config.rules.some((x) => x.id === r.id)).map(({ editable: _e, max: _m, ...r }) => r);
  return { currency: config.currency, sections: budget.sections ?? config.sections, rules: [...config.rules, ...own] };
}

export const emptyBudget = (): ProtocolBudget => ({ lines: [], rates: {} });

// ── Reading outside data ──

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => !!v && typeof v === "object" && !Array.isArray(v);
const str = (v: unknown) => (typeof v === "string" ? v : "");
const int = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? Math.round(v) : undefined);
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : undefined);
const ID = /^[A-Za-z0-9][A-Za-z0-9_-]*$/;

function text(v: unknown): LocalizedText {
  if (typeof v === "string") return v ? { fr: v, en: v } : {};
  if (!isObj(v)) return {};
  const out: LocalizedText = {};
  for (const l of ["fr", "en"] as const) if (typeof v[l] === "string" && v[l]) out[l] = v[l] as string;
  return out;
}

/** A cap made safe; none when it caps nothing. */
function readCap(raw: unknown): BudgetCap | undefined {
  if (!isObj(raw)) return undefined;
  const amount = int(raw.amount);
  const share = int(raw.share);
  const cap: BudgetCap = {
    ...(amount !== undefined && amount >= 0 ? { amount } : {}),
    ...(share !== undefined && share >= 0 ? { share, of: raw.of === "direct" ? ("direct" as const) : ("total" as const) } : {}),
  };
  return cap.amount !== undefined || cap.share !== undefined ? cap : undefined;
}

/** Sections made safe, their ids unique; `caps`, a template's (a protocol's sections hold none: the template's apply). */
function readSections(raw: unknown, taken: Set<string>, caps = false): BudgetSection[] {
  const out: BudgetSection[] = [];
  for (const s of Array.isArray(raw) ? raw : []) {
    if (!isObj(s) || !ID.test(str(s.id)) || taken.has(str(s.id))) continue;
    taken.add(str(s.id));
    const children = readSections(s.children, taken, caps);
    const cap = caps ? readCap(s.cap) : undefined;
    out.push({ id: str(s.id), label: text(s.label), ...(children.length ? { children } : {}), ...(cap ? { cap } : {}) });
  }
  return out;
}

/** Rules in percent, made safe; `ids`, the sections a base may name (any id when not given). */
function readRules(raw: unknown, ids?: Set<string>): BudgetRule[] {
  const rules: BudgetRule[] = [];
  for (const r of Array.isArray(raw) ? raw : []) {
    if (!isObj(r) || !ID.test(str(r.id)) || rules.some((x) => x.id === r.id)) continue;
    const max = int(r.max);
    const onTotal = r.onTotal === true;
    const named = Array.isArray(r.base) ? r.base : [];
    const base = onTotal ? [] : named.filter((b): b is string => typeof b === "string" && (ids ? ids.has(b) : ID.test(b)));
    // A rule naming sections none of which is left applies to nothing, not to every line (the flag is kept only then).
    const onSections = !onTotal && base.length === 0 && (r.onSections === true || named.length > 0);
    rules.push({
      id: str(r.id),
      label: text(r.label),
      rate: Math.max(0, int(r.rate) ?? 0),
      ...(max !== undefined && max >= 0 ? { max } : {}),
      ...(r.editable === true ? { editable: true } : {}),
      base,
      ...(onTotal ? { onTotal: true } : {}),
      ...(onSections ? { onSections: true } : {}),
    });
  }
  return rules;
}

/** A Budget field's settings from a template file, made safe; the defaults when there are none. */
export function readBudgetConfig(raw: unknown): BudgetConfig {
  if (!isObj(raw)) return defaultBudgetConfig();
  const sections = readSections(raw.sections, new Set(), true);
  const rules = readRules(raw.rules, new Set(sectionIds(sections)));
  return { currency: (CURRENCIES as readonly string[]).includes(str(raw.currency)) ? (raw.currency as Currency) : "EUR", sections, rules };
}

function readSource(raw: Obj): BudgetSource {
  const c = isObj(raw.copied) ? raw.copied : null;
  const per = c && (COST_PERIODS as readonly string[]).includes(str(c.per)) ? (c.per as CostPeriod) : null;
  const copied: CopiedRow | undefined =
    c && per && int(c.amount) !== undefined
      ? copiedOf({ amount: Math.max(0, int(c.amount)!), per, nature: (COST_NATURES as readonly string[]).includes(str(c.nature)) ? (c.nature as CostNature) : "other", unit: text(c.unit) })
      : undefined;
  const currency = (CURRENCIES as readonly string[]).includes(str(raw.currency)) ? (raw.currency as Currency) : undefined;
  return {
    tableLineageId: str(raw.tableLineageId),
    version: str(raw.version),
    rowId: str(raw.rowId),
    ...(copied ? { copied } : {}),
    ...(currency ? { currency } : {}),
    ...(typeof raw.vatIncluded === "boolean" ? { vatIncluded: raw.vatIncluded } : {}),
  };
}

/** A protocol's budget from storage or a file, made safe; its lines' ids unique (a duplicate gets a new one). */
export function readBudget(raw: unknown): ProtocolBudget {
  if (!isObj(raw)) return emptyBudget();
  const lines: BudgetLine[] = [];
  const ids = new Set<string>();
  for (const l of Array.isArray(raw.lines) ? raw.lines : []) {
    if (!isObj(l)) continue;
    let id = str(l.id);
    while (!id || ids.has(id)) id = generateId();
    ids.add(id);
    const per = (COST_PERIODS as readonly string[]).includes(str(l.per)) ? (l.per as CostPeriod) : "month";
    const unit = text(l.unit);
    const duration = num(l.duration);
    const source = isObj(l.source) && str(l.source.tableLineageId) && str(l.source.rowId) ? readSource(l.source) : undefined;
    lines.push({
      id,
      sectionId: str(l.sectionId),
      label: text(l.label),
      nature: (COST_NATURES as readonly string[]).includes(str(l.nature)) ? (l.nature as CostNature) : "other",
      amount: Math.max(0, int(l.amount) ?? 0),
      per,
      ...(per === "unit" && Object.keys(unit).length ? { unit } : {}),
      quantity: Math.max(0, num(l.quantity) ?? 1),
      ...(duration !== undefined && duration >= 0 && per !== "unit" && per !== "once" ? { duration } : {}),
      organizations: (Array.isArray(l.organizations) ? l.organizations : []).filter(isObj).map((o) => {
        const share = int(o.share);
        return { ...(str(o.lineageId) ? { lineageId: str(o.lineageId) } : {}), name: text(o.name), ...(share !== undefined && share >= 0 ? { share } : {}) };
      }),
      ...(source ? { source } : {}),
      ...(str(l.note) ? { note: str(l.note) } : {}),
    });
  }
  const rates: Record<string, number> = {};
  if (isObj(raw.rates)) for (const [k, v] of Object.entries(raw.rates)) if (int(v) !== undefined && (int(v) as number) >= 0) rates[k] = int(v) as number;
  const rules = readRules(raw.rules).map(({ editable: _e, max: _m, ...r }) => r);
  return {
    lines,
    rates,
    ...(Array.isArray(raw.sections) ? { sections: readSections(raw.sections, new Set()) } : {}),
    ...(rules.length ? { rules } : {}),
  };
}

// ── Sections ──

/** Every section's id, depth first. */
export function sectionIds(sections: readonly BudgetSection[]): string[] {
  return sections.flatMap((s) => [s.id, ...sectionIds(s.children ?? [])]);
}

/** The sections depth first, each with its depth (0 for a top one): to list them indented. */
export function flatSections(sections: readonly BudgetSection[], depth = 0): { section: BudgetSection; depth: number }[] {
  return sections.flatMap((s) => [{ section: s, depth }, ...flatSections(s.children ?? [], depth + 1)]);
}

/** A section and its sub-sections' ids. */
export function withDescendants(sections: readonly BudgetSection[], id: string): Set<string> {
  const found = flatSections(sections).find((x) => x.section.id === id)?.section;
  return new Set(found ? sectionIds([found]) : []);
}

// ── Lines ──

/** Whether a line counts periods (an amount a month, a year…): its duration multiplies it. */
export const countsPeriods = (per: CostPeriod) => per !== "unit" && per !== "once";

/** A line's cost, in cents: its amount × its quantity (or share of time) × its periods. */
export function lineTotal(line: Pick<BudgetLine, "amount" | "quantity" | "duration" | "per">): number {
  const periods = countsPeriods(line.per) ? (line.duration ?? 0) : 1;
  return Math.round(line.amount * line.quantity * periods);
}

/** A cost table as a line copying one of its rows records it. */
export type SourceTable = { lineageId: string; version: string; currency?: Currency; vatIncluded?: boolean };

/** The duration a new line of this row starts with: a year of a monthly job, else one period. */
export const defaultDuration = (row: Pick<CostRow, "nature" | "per">): number => (row.nature === "personnel" && row.per === "month" ? 12 : 1);

const sourceOf = (row: CostRow, table: SourceTable): BudgetSource => ({
  tableLineageId: table.lineageId,
  version: table.version,
  rowId: row.id,
  copied: copiedOf(row),
  ...(table.currency ? { currency: table.currency } : {}),
  ...(table.currency ? { vatIncluded: table.vatIncluded === true } : {}),
});

/** A line made from a cost reference row: its values copied, and where they come from. */
export function lineFromCostRow(row: CostRow, table: SourceTable, sectionId: string): BudgetLine {
  return {
    id: generateId(),
    sectionId,
    label: { ...row.label },
    nature: row.nature,
    amount: row.amount,
    per: row.per,
    ...(row.per === "unit" && row.unit ? { unit: { ...row.unit } } : {}),
    quantity: 1,
    ...(countsPeriods(row.per) ? { duration: defaultDuration(row) } : {}),
    organizations: [],
    source: sourceOf(row, table),
  };
}

/** How many months a period is, where that is exact: a year is 12 months; a day or an hour is no exact part of either. */
const MONTHS: Partial<Record<CostPeriod, number>> = { month: 1, year: 12 };

/**
 * A duration in `from` periods counted in `to` periods: the same span (12 months are 1 year).
 * Null when the two do not convert exactly (a month in days, a day in hours).
 */
export function convertDuration(duration: number, from: CostPeriod, to: CostPeriod): number | null {
  if (from === to) return duration;
  const a = MONTHS[from];
  const b = MONTHS[to];
  return a !== undefined && b !== undefined ? (duration * a) / b : null;
}

/**
 * A line's duration once its period becomes `row`'s: its own, counted in the new period where
 * that is exact (12 months, 1 year); else the one a new line of the row has, `reset` so that it
 * is pointed out. None when the new period counts no periods.
 */
export function durationForPeriod(line: Pick<BudgetLine, "per" | "duration">, row: Pick<CostRow, "nature" | "per">): { duration?: number; reset: boolean } {
  if (!countsPeriods(row.per)) return { reset: false };
  if (line.duration !== undefined && countsPeriods(line.per)) {
    const converted = convertDuration(line.duration, line.per, row.per);
    if (converted !== null) return { duration: converted, reset: false };
  }
  return { duration: defaultDuration(row), reset: true };
}

/**
 * Each organisation's part of an amount, in cents, summing to it exactly: the shares typed, the
 * others equal parts of what is left; the cents rounded off go to the largest remainders.
 */
export function splitAmount(amount: number, shares: readonly Pick<BudgetShare, "share">[]): number[] {
  if (shares.length === 0) return [];
  const typed = shares.reduce((n, s) => n + (s.share ?? 0), 0);
  const open = shares.filter((s) => s.share === undefined).length;
  const rest = Math.max(0, 10000 - typed);
  const weights = shares.map((s) => (s.share !== undefined ? s.share : open ? rest / open : 0));
  const total = weights.reduce((a, b) => a + b, 0);
  if (total <= 0) return shares.map(() => 0);
  const exact = weights.map((w) => (amount * w) / total);
  const out = exact.map(Math.floor);
  let left = amount - out.reduce((a, b) => a + b, 0);
  const order = exact.map((x, i) => ({ i, r: x - Math.floor(x) })).sort((a, b) => b.r - a.r);
  for (let k = 0; left > 0 && order.length; k = (k + 1) % order.length, left--) out[order[k].i]++;
  return out;
}

/** Whether a line's typed shares make 100 % (none typed: equal shares, always). */
export function sharesComplete(shares: readonly Pick<BudgetShare, "share">[]): boolean {
  if (!shares.some((s) => s.share !== undefined)) return true;
  const typed = shares.reduce((n, s) => n + (s.share ?? 0), 0);
  return shares.every((s) => s.share !== undefined) ? typed === 10000 : typed <= 10000;
}

// ── Totals ──

/** A rule's rate in a protocol: its own when the rule lets it set one, within the cap. */
export function ruleRate(rule: BudgetRule, budget: Pick<ProtocolBudget, "rates">): number {
  const set = rule.editable ? (budget.rates[rule.id] ?? rule.rate) : rule.rate;
  return rule.max !== undefined ? Math.min(set, rule.max) : set;
}

/** The key of the lines no organisation is named for. */
export const NO_ORGANIZATION = "";

const orgKey = (o: Pick<BudgetShare, "lineageId" | "name">) => o.lineageId ?? `name:${o.name.fr ?? o.name.en ?? ""}`;

export interface BudgetTotals {
  /** Each section's total, its sub-sections' included. */
  sections: Map<string, number>;
  /** The lines in no section of the budget's layout (the protocol's, else the template's): one removed. */
  unsorted: number;
  /** Every line together. */
  direct: number;
  /** Each rule's rate and amount. */
  rules: { rule: BudgetRule; rate: number; base: number; amount: number }[];
  total: number;
  /** Per organisation (`NO_ORGANIZATION` for lines naming none): its lines, its rules' part, its total; its name. */
  organizations: { key: string; name: LocalizedText; direct: number; rules: number; total: number }[];
}

/**
 * The budget's totals, in its layout (`budgetLayout`): each section's, every line's, each rule's
 * (its rate on the lines of the sections it applies to, or on the total so far), the whole, and
 * each organisation's (its share of each line, and of each rule on those lines). A rule's amount
 * is its rate on its whole base, rounded once, then split among the organisations in proportion
 * to their part of the base (`splitAmount`), so the organisations' totals add up to the whole,
 * cent for cent.
 */
export function budgetTotals(template: BudgetConfig, budget: ProtocolBudget): BudgetTotals {
  const config = budgetLayout(template, budget);
  const known = new Set(sectionIds(config.sections));
  const own = new Map<string, number>();
  let unsorted = 0;
  for (const line of budget.lines) {
    const t = lineTotal(line);
    if (known.has(line.sectionId)) own.set(line.sectionId, (own.get(line.sectionId) ?? 0) + t);
    else unsorted += t;
  }
  const sections = new Map<string, number>();
  const sum = (s: BudgetSection): number => {
    const t = (own.get(s.id) ?? 0) + (s.children ?? []).reduce((n, c) => n + sum(c), 0);
    sections.set(s.id, t);
    return t;
  };
  config.sections.forEach(sum);
  const direct = budget.lines.reduce((n, l) => n + lineTotal(l), 0);

  // Each line's part per organisation.
  const orgs = new Map<string, { key: string; name: LocalizedText; direct: number; rules: number; total: number }>();
  const org = (key: string, name: LocalizedText) => {
    let o = orgs.get(key);
    if (!o) orgs.set(key, (o = { key, name, direct: 0, rules: 0, total: 0 }));
    return o;
  };
  const parts = budget.lines.map((line) => {
    const t = lineTotal(line);
    if (line.organizations.length === 0) return [{ key: NO_ORGANIZATION, name: {}, amount: t }];
    const split = splitAmount(t, line.organizations);
    return line.organizations.map((o, i) => ({ key: orgKey(o), name: o.name, amount: split[i] }));
  });
  parts.forEach((ps) => ps.forEach((p) => (org(p.key, p.name).direct += p.amount)));

  // A rule's amount on its whole base, rounded once, shared among the organisations as their bases are.
  const apply = (rule: BudgetRule, rate: number, perOrg: Map<string, number>) => {
    const keys = [...perOrg.keys()];
    const base = keys.reduce((n, k) => n + perOrg.get(k)!, 0);
    const amount = Math.round((base * rate) / 10000);
    splitAmount(amount, keys.map((k) => ({ share: perOrg.get(k)! }))).forEach((part, i) => {
      const o = orgs.get(keys[i]);
      if (o) o.rules += part;
    });
    return { rule, rate, base, amount };
  };
  const rules = config.rules.map((rule) => {
    const rate = ruleRate(rule, budget);
    // On the total so far: each organisation's lines and its parts of the rules before.
    if (rule.onTotal) return apply(rule, rate, new Map([...orgs.values()].map((o) => [o.key, o.direct + o.rules])));
    const all = !appliesToSections(rule);
    const base = new Set(rule.base.flatMap((id) => [...withDescendants(config.sections, id)]));
    const perOrg = new Map<string, number>();
    budget.lines.forEach((line, i) => {
      if (!all && !base.has(line.sectionId)) return;
      for (const p of parts[i]) perOrg.set(p.key, (perOrg.get(p.key) ?? 0) + p.amount);
    });
    return apply(rule, rate, perOrg);
  });
  for (const o of orgs.values()) o.total = o.direct + o.rules;
  const total = direct + rules.reduce((n, r) => n + r.amount, 0);
  const organizations = [...orgs.values()].sort((a, b) => (a.key === NO_ORGANIZATION ? 1 : b.key === NO_ORGANIZATION ? -1 : 0));
  return { sections, unsorted, direct, rules, total, organizations };
}

// ── Editing the sections (the template's settings) ──

/** The sections with `fn` applied to each, depth first (null drops one, its sub-sections with it). */
const mapTree = (sections: readonly BudgetSection[], fn: (s: BudgetSection) => BudgetSection | null): BudgetSection[] =>
  sections.flatMap((s) => {
    const next = fn(s);
    if (!next) return [];
    const { children, ...rest } = next;
    const kids = children ? mapTree(children, fn) : [];
    return [kids.length ? { ...rest, children: kids } : rest];
  });

/** A new section, at the end of the top ones or of `parentId`'s sub-sections. */
export function addBudgetSection(sections: readonly BudgetSection[], parentId: string | null, label: LocalizedText): { sections: BudgetSection[]; id: string } {
  const taken = new Set(sectionIds(sections));
  let id = `s-${generateId().slice(0, 6)}`;
  while (taken.has(id)) id = `s-${generateId().slice(0, 6)}`;
  const section: BudgetSection = { id, label };
  if (parentId === null) return { sections: [...sections, section], id };
  return { sections: mapTree(sections, (s) => (s.id === parentId ? { ...s, children: [...(s.children ?? []), section] } : s)), id };
}

/** A section's cap set, or taken away (none given). */
export function capBudgetSection(sections: readonly BudgetSection[], id: string, cap: BudgetCap | undefined): BudgetSection[] {
  return mapTree(sections, (s) => {
    if (s.id !== id) return s;
    const { cap: _c, ...rest } = s;
    return cap && (cap.amount !== undefined || cap.share !== undefined) ? { ...rest, cap } : rest;
  });
}

export function renameBudgetSection(sections: readonly BudgetSection[], id: string, label: LocalizedText): BudgetSection[] {
  return mapTree(sections, (s) => (s.id === id ? { ...s, label } : s));
}

/**
 * The rules once these sections are gone: they no longer name them. A rule left naming none
 * applies to nothing (`onSections`), never to every line in their place.
 */
function withoutSections(rules: readonly BudgetRule[], gone: Set<string>): BudgetRule[] {
  return rules.map((r) => {
    if (!r.base.some((b) => gone.has(b))) return r;
    const base = r.base.filter((b) => !gone.has(b));
    return base.length ? { ...r, base } : { ...r, base, onSections: true };
  });
}

/** A section and its sub-sections removed; the rules no longer name them (one naming none of the others applies to nothing). */
export function removeBudgetSection(config: BudgetConfig, id: string): BudgetConfig {
  const gone = withDescendants(config.sections, id);
  return { ...config, sections: mapTree(config.sections, (s) => (s.id === id ? null : s)), rules: withoutSections(config.rules, gone) };
}

/** A section moved to where `overId`, one of its siblings, is (a drag); unchanged when they are not siblings. */
export function moveBudgetSectionTo(sections: readonly BudgetSection[], id: string, overId: string): BudgetSection[] {
  const move = (list: readonly BudgetSection[]): BudgetSection[] => {
    const i = list.findIndex((s) => s.id === id);
    const j = list.findIndex((s) => s.id === overId);
    if (i >= 0 && j >= 0) {
      const next = [...list];
      next.splice(j, 0, ...next.splice(i, 1));
      return next;
    }
    return list.map((s) => (s.children ? { ...s, children: move(s.children) } : s));
  };
  return move(sections);
}

/**
 * A section of a protocol's budget removed, its sub-sections and their lines with it; the
 * protocol's rules no longer name them (one naming none of the others applies to nothing). The
 * protocol's sections from then on.
 */
export function removeProtocolSection(template: BudgetConfig, budget: ProtocolBudget, id: string): ProtocolBudget {
  const sections = budget.sections ?? template.sections;
  const gone = withDescendants(sections, id);
  return {
    ...budget,
    sections: mapTree(sections, (s) => (s.id === id ? null : s)),
    lines: budget.lines.filter((l) => !gone.has(l.sectionId)),
    ...(budget.rules ? { rules: withoutSections(budget.rules, gone) } : {}),
  };
}

/** A line moved to where `overId` is (a drag in its section's table). */
export function moveBudgetLine(budget: ProtocolBudget, id: string, overId: string): ProtocolBudget {
  const i = budget.lines.findIndex((l) => l.id === id);
  const j = budget.lines.findIndex((l) => l.id === overId);
  if (i < 0 || j < 0 || i === j) return budget;
  const lines = [...budget.lines];
  lines.splice(j, 0, ...lines.splice(i, 1));
  return { ...budget, lines };
}

/** A section moved one place up (-1) or down (1) among its siblings. */
export function moveBudgetSection(sections: readonly BudgetSection[], id: string, by: -1 | 1): BudgetSection[] {
  const move = (list: readonly BudgetSection[]): BudgetSection[] => {
    const i = list.findIndex((s) => s.id === id);
    if (i >= 0) {
      const j = i + by;
      if (j < 0 || j >= list.length) return [...list];
      const next = [...list];
      [next[i], next[j]] = [next[j], next[i]];
      return next;
    }
    return list.map((s) => (s.children ? { ...s, children: move(s.children) } : s));
  };
  return move(sections);
}

// ── Caps (the template's) ──

export interface BudgetCapCheck {
  sectionId: string;
  cap: BudgetCap;
  /** The section's total, its sub-sections' included. */
  total: number;
  /** Its share, in basis points, of what the cap's share is of (none without a share cap, or when that is 0). */
  share?: number;
  overAmount: boolean;
  overShare: boolean;
}

/**
 * Each capped section of the template the protocol still has: its total, its share, and whether
 * it goes over its cap (an amount, a share of the direct costs or of the total). A section the
 * protocol added has no cap; one it renamed or moved keeps its own.
 */
export function budgetCapChecks(template: BudgetConfig, budget: ProtocolBudget, totals: BudgetTotals = budgetTotals(template, budget)): BudgetCapCheck[] {
  const out: BudgetCapCheck[] = [];
  for (const { section } of flatSections(template.sections)) {
    const cap = section.cap;
    if (!cap || !totals.sections.has(section.id)) continue;
    const total = totals.sections.get(section.id) ?? 0;
    const base = cap.of === "direct" ? totals.direct : totals.total;
    const share = cap.share !== undefined && base > 0 ? Math.round((total * 10000) / base) : undefined;
    out.push({
      sectionId: section.id,
      cap,
      total,
      ...(share !== undefined ? { share } : {}),
      overAmount: cap.amount !== undefined && total > cap.amount,
      overShare: cap.share !== undefined && base > 0 && total * 10000 > cap.share * base,
    });
  }
  return out;
}

// ── Updates from the cost references ──

/** A cost table as the updates read it: its currency and VAT, when known (a `CostTable` has them). */
export type CostTableVersion = SourceTable & { rows: readonly CostRow[] };

export type BudgetLineChange = "amount" | "per" | "nature" | "duration" | "vat";

export interface BudgetLineUpdate {
  line: BudgetLine;
  table: CostTableVersion;
  /** The row in the table as it is now; null when the newer version no longer has it. */
  row: CostRow | null;
  /** The line as the update would make it (the line itself when there is no row, or it is blocked). */
  next: BudgetLine;
  /** What the update changes: its amount, its period, its nature, its duration (counted in the new period), whether its cost includes VAT; its label, quantity and organisations are kept. */
  changes: BudgetLineChange[];
  /** The table is at a version older than the one the line was copied from (another one imported over it). */
  older: boolean;
  /** The duration could not be counted in the new period (a month in days): set as a new line's, to check. */
  durationReset: boolean;
  /** Not to apply: the table's amounts are in another currency than the budget's. */
  blocked?: "currency";
}

/**
 * A line taken from a cost row, its values from the row as the table has it now: its amount,
 * period and nature, its duration counted in the new period (`durationForPeriod`); the rest kept.
 */
export function updateLineFromRow(line: BudgetLine, row: CostRow, table: SourceTable): BudgetLine {
  const { unit: _u, duration: _d, ...rest } = line;
  const { duration } = durationForPeriod(line, row);
  return {
    ...rest,
    nature: row.nature,
    amount: row.amount,
    per: row.per,
    ...(row.per === "unit" && row.unit ? { unit: { ...row.unit } } : {}),
    ...(duration !== undefined ? { duration } : {}),
    source: sourceOf(row, table),
  };
}

/** Whether a row's values differ from those a line copied. */
const differs = (a: CopiedRow, b: CopiedRow) => a.amount !== b.amount || a.per !== b.per || a.nature !== b.nature || (a.per === "unit" && unitKey(a.unit) !== unitKey(b.unit));

/**
 * The lines taken from a cost table that changed since: its row's values no longer those the line
 * copied (the table edited, its version the same or not; another version of it imported, older
 * included), its currency or VAT no longer the ones copied, or the table at a newer version. What
 * an update would change. A line copied before the copied values were kept compares with its own.
 * An update from a table in another currency than the budget's (`currency`; the line's own when
 * not given) is listed but blocked: its amounts would be read in the wrong currency.
 */
export function budgetUpdates(budget: Pick<ProtocolBudget, "lines">, tables: readonly CostTableVersion[], currency?: Currency): BudgetLineUpdate[] {
  const out: BudgetLineUpdate[] = [];
  for (const line of budget.lines) {
    const source = line.source;
    if (!source) continue;
    const table = tables.find((x) => x.lineageId === source.tableLineageId);
    if (!table) continue;
    const order = compareVersions(table.version, source.version);
    const newer = order > 0;
    const row = table.rows.find((r) => r.id === source.rowId) ?? null;
    // Currency and VAT are compared once both the line and the table say them.
    const currencyChanged = !!source.currency && !!table.currency && table.currency !== source.currency;
    const vatChanged = source.vatIncluded !== undefined && !!table.currency && (table.vatIncluded === true) !== source.vatIncluded;
    // A row gone is said once the table has a newer version: an update can do nothing for it.
    if (!row ? !newer : !newer && !currencyChanged && !vatChanged && !differs(row, source.copied ?? line)) continue;
    const wanted = currency ?? source.currency;
    const blocked = !!row && !!table.currency && !!wanted && table.currency !== wanted;
    const next = row && !blocked ? updateLineFromRow(line, row, table) : line;
    const changes: BudgetLineChange[] = row ? (["amount", "per", "nature"] as const).filter((k) => next[k] !== line[k] || (k === "per" && unitKey(next.unit) !== unitKey(line.unit))) : [];
    if (row && !blocked && next.duration !== line.duration && countsPeriods(next.per)) changes.push("duration");
    if (row && vatChanged) changes.push("vat");
    out.push({
      line,
      table,
      row,
      next,
      changes,
      older: order < 0,
      durationReset: !!row && !blocked && next.per !== line.per && durationForPeriod(line, row).reset,
      ...(blocked ? { blocked: "currency" as const } : {}),
    });
  }
  return out;
}

const unitKey = (t: LocalizedText | undefined) => `${t?.fr ?? ""}|${t?.en ?? ""}`;

/** The updates picked applied: each line as `next` says (a blocked one, or one with no row, left as it is). */
export function applyBudgetUpdates(budget: ProtocolBudget, updates: readonly BudgetLineUpdate[]): ProtocolBudget {
  const next = new Map(updates.filter((u) => u.row && !u.blocked).map((u) => [u.line.id, u.next]));
  return { ...budget, lines: budget.lines.map((l) => next.get(l.id) ?? l) };
}

// ── Currency and VAT of the lines copied ──

/** The lines copied from a table in another currency than the budget's: their amounts are read in the budget's. */
export function linesInOtherCurrency(budget: Pick<ProtocolBudget, "lines">, currency: Currency): BudgetLine[] {
  return budget.lines.filter((l) => l.source?.currency !== undefined && l.source.currency !== currency);
}

/** Whether the budget holds lines copied from tables whose costs include VAT beside lines from tables whose costs do not. */
export function mixesVat(budget: Pick<ProtocolBudget, "lines">): boolean {
  const flags = new Set(budget.lines.map((l) => l.source?.vatIncluded).filter((v): v is boolean => v !== undefined));
  return flags.size > 1;
}
