import { appliesToSections, budgetLayout, budgetTotals, countsPeriods, defaultBudgetConfig, flatSections, lineTotal, readBudget, ruleRate, sectionIds, type BudgetConfig, type BudgetLine, type BudgetRule, type BudgetSection } from "./budget";
import { formatAmount, formatRate } from "./cost-references";
import { localizedText } from "./protocol-template";

/** A table as the documents write it (`fields-output.ts`): `strong` rows in bold (totals), `numeric` columns at the right. */
export interface OutputTable {
  id: string;
  label: string;
  headers: string[];
  rows: string[][];
  strong?: number[];
  numeric?: number[];
}

type T = (key: string) => string;

const decimal = (n: number, locale: string) => new Intl.NumberFormat(locale === "en" ? "en-GB" : "fr-FR", { maximumFractionDigits: 2 }).format(n);

/** What an amount (a line's, a cost row's) is per, in words: "mois", "patient" (a unit named), "forfait (une fois)". */
export function perText(l: Pick<BudgetLine, "per" | "unit">, t: T, locale: string): string {
  return l.per === "unit" ? localizedText(l.unit, locale) || t("sd.cost.per.unit") : t(`sd.cost.per.${l.per}`);
}

/**
 * What a rule applies to, in words: the total so far, the direct costs, or the sections it names
 * that the layout has; a rule on sections none of which is left says that it applies to nothing.
 */
export function baseText(rule: Pick<BudgetRule, "base" | "onTotal" | "onSections">, sections: readonly BudgetSection[], t: T, locale: string): string {
  if (rule.onTotal) return t("sd.budget.onTotalBase");
  if (!appliesToSections(rule)) return t("sd.budget.wholeBudget");
  const names = new Map(flatSections(sections).map((x) => [x.section.id, localizedText(x.section.label, locale) || t("sd.budget.unnamedSection")]));
  const named = rule.base.filter((id) => names.has(id));
  return named.length ? named.map((id) => names.get(id)!).join(", ") : t("sd.budget.noBaseSection");
}

/**
 * A protocol's budget as the documents write it (report, Word, Markdown, Excel): a table per
 * section holding lines (its path "Personnel › Permanents" as its name, its lines, its total,
 * its sub-sections' included), the lines in no section, then the totals (each top section, the
 * direct costs, each percentage with its base and rate, the whole) and the split per
 * organisation. None when it holds no line.
 */
export function budgetTables(fieldId: string, template: BudgetConfig | undefined, raw: unknown, t: T, locale: string): OutputTable[] {
  const config = template ?? defaultBudgetConfig();
  const budget = readBudget(raw);
  if (budget.lines.length === 0) return [];
  const layout = budgetLayout(config, budget);
  const totals = budgetTotals(config, budget);
  const money = (cents: number) => formatAmount(cents, config.currency, locale);
  const name = (s: BudgetSection) => localizedText(s.label, locale) || t("sd.budget.unnamedSection");
  const headers = [t("sd.cost.label"), t("sd.budget.organizations"), t("sd.cost.amount"), t("sd.budget.quantity"), t("sd.budget.duration"), t("sd.budget.lineTotal")];
  const lineRow = (l: BudgetLine) => [
    [localizedText(l.label, locale) || "—", l.note].filter(Boolean).join(" — "),
    l.organizations.map((o) => `${localizedText(o.name, locale)}${o.share !== undefined ? ` (${formatRate(o.share, locale)})` : ""}`).join(", "),
    `${money(l.amount)} / ${perText(l, t, locale)}`,
    decimal(l.quantity, locale),
    countsPeriods(l.per) ? decimal(l.duration ?? 0, locale) : "—",
    money(lineTotal(l)),
  ];
  const tables: OutputTable[] = [];
  const linesTable = (id: string, label: string, lines: BudgetLine[], total: number) =>
    tables.push({ id: `${fieldId}.${id}`, label, headers, rows: [...lines.map(lineRow), [t("sd.budget.total"), "", "", "", "", money(total)]], strong: [lines.length], numeric: [2, 3, 4, 5] });

  // Each section holding lines, its path as its name.
  const walk = (sections: readonly BudgetSection[], path: string[]) =>
    sections.forEach((s) => {
      const here = [...path, name(s)];
      const lines = budget.lines.filter((l) => l.sectionId === s.id);
      if (lines.length) linesTable(s.id, here.join(" › "), lines, totals.sections.get(s.id) ?? 0);
      walk(s.children ?? [], here);
    });
  walk(layout.sections, []);
  const known = new Set(sectionIds(layout.sections));
  const unsorted = budget.lines.filter((l) => !known.has(l.sectionId));
  if (unsorted.length) linesTable("_unsorted", t("sd.budget.unsorted"), unsorted, totals.unsorted);

  // The totals.
  const rows: string[][] = layout.sections.map((s) => [name(s), "", money(totals.sections.get(s.id) ?? 0)]);
  if (totals.unsorted) rows.push([t("sd.budget.unsorted"), "", money(totals.unsorted)]);
  const strong: number[] = [];
  if (totals.rules.length) {
    strong.push(rows.length);
    rows.push([t("sd.budget.direct"), "", money(totals.direct)]);
    for (const r of totals.rules) rows.push([`${localizedText(r.rule.label, locale) || r.rule.id} (${t("sd.budget.ruleBase").replace("{base}", baseText(r.rule, layout.sections, t, locale))})`, formatRate(ruleRate(r.rule, budget), locale), money(r.amount)]);
  }
  strong.push(rows.length);
  rows.push([t("sd.budget.total"), "", money(totals.total)]);
  tables.push({ id: `${fieldId}._totals`, label: t("sd.budget.totals"), headers: [t("sd.budget.item"), t("sd.budget.rate"), t("sd.cost.amount")], rows, strong, numeric: [1, 2] });

  // Per organisation, when a line names one.
  if (totals.organizations.some((o) => o.key !== "")) {
    const withRules = totals.rules.length > 0;
    tables.push({
      id: `${fieldId}._organizations`,
      label: t("sd.budget.byOrganization"),
      headers: [t("sd.budget.organization"), t("sd.budget.direct"), ...(withRules ? [t("sd.budget.rules")] : []), t("sd.budget.total")],
      rows: totals.organizations.map((o) => [o.key === "" ? t("sd.budget.noOrganization") : localizedText(o.name, locale), money(o.direct), ...(withRules ? [money(o.rules)] : []), money(o.total)]),
      numeric: withRules ? [1, 2, 3] : [1, 2],
    });
  }
  return tables;
}

/** A cap in words: "≤ 50 000,00 €", "≤ 15 % du total", or both. */
export function capText(cap: import("./budget").BudgetCap, currency: BudgetConfig["currency"], t: T, locale: string): string {
  const parts: string[] = [];
  if (cap.amount !== undefined) parts.push(`≤ ${formatAmount(cap.amount, currency, locale)}`);
  if (cap.share !== undefined) parts.push(`≤ ${formatRate(cap.share, locale)} ${t(cap.of === "direct" ? "sd.budget.capOfDirect" : "sd.budget.capOfTotal")}`);
  return parts.join(" · ");
}

/**
 * How a line's cost is counted, a step a line, as its cost cell's tooltip shows it:
 * "2 400,00 € / mois", "× 0,5 ETP", "× 12 mois", then the cost. A step that multiplies by 1
 * (a quantity of one, an amount once) is left out.
 */
export function lineFormula(line: BudgetLine, currency: BudgetConfig["currency"], t: T, locale: string): { steps: string[]; total: string } {
  const plural = new Intl.PluralRules(locale === "en" ? "en-GB" : "fr-FR");
  const steps = [`${formatAmount(line.amount, currency, locale)} / ${perText(line, t, locale)}`];
  if (line.nature === "personnel") steps.push(`× ${decimal(line.quantity, locale)} ${t("sd.budget.fteShort")}`);
  else if (line.quantity !== 1) steps.push(`× ${decimal(line.quantity, locale)}${line.per === "unit" ? ` ${perText(line, t, locale)}` : ""}`);
  if (countsPeriods(line.per)) {
    const n = line.duration ?? 0;
    steps.push(`× ${decimal(n, locale)} ${t(`sd.budget.periods.${line.per}.${plural.select(n) === "one" ? "one" : "other"}`)}`);
  }
  return { steps, total: formatAmount(lineTotal(line), currency, locale) };
}
