import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, Package, Pencil, Plus, Trash2, UserRound } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DialogShell } from "@/components/ui/dialog-shell";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { MultiSelectFilter } from "@/components/ui/multi-select-filter";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useCostReferences } from "@/hooks/use-cost-references";
import { useOrganizationLibrary } from "@/hooks/use-organization-library";
import {
  budgetTotals,
  countsPeriods,
  defaultBudgetConfig,
  flatSections,
  lineFromCostRow,
  lineTotal,
  readBudget,
  ruleRate,
  sharesComplete,
  splitAmount,
  type BudgetConfig,
  type BudgetLine,
  type BudgetSection,
  type ProtocolBudget,
} from "@/lib/study-designer/budget";
import { COST_NATURES, COST_PERIODS, type CostPeriod } from "@/lib/study-designer/cost-kinds";
import { amountInput, costTableName, formatAmount, formatRate, parseAmount, parseRate, rateInput } from "@/lib/study-designer/cost-references";
import { generateId } from "@/lib/study-designer/defaults";
import { localizedText } from "@/lib/study-designer/protocol-template";
import { organizationName } from "@/lib/study-designer/organization-library";
import { withText } from "@/lib/study-designer/template-edit";
import type { TemplateField } from "@/lib/study-designer/template-fields";
import { cn } from "@/lib/utils";
import { useStudyDesigner } from "../context/StudyDesignerContext";
import { SectionHeader } from "../ui/SectionHeader";
import { FieldLabel } from "../ui/FormField";
import { tableLabels } from "../ui/table-labels";
import { useConfirmDelete } from "../ui/useConfirmDelete";
import { perText } from "../cost-references/CostRowsEditor";

type T = (key: string) => string;
const lang = (locale: string): "fr" | "en" => (locale === "en" ? "en" : "fr");

/** A number typed in either language ("0,5", "0.5"); null when it is not one. */
export function parseDecimal(text: string): number | null {
  const clean = text.replace(/\s/g, "").replace(",", ".");
  if (!/^\d+(\.\d+)?$/.test(clean)) return null;
  return Number(clean);
}
const decimalInput = (n: number | undefined, locale: string) => (n === undefined ? "" : locale === "en" ? String(n) : String(n).replace(".", ","));

/**
 * The protocol's budget, as its template's Budget field sets it up (`budget.ts`): a card per
 * section, nested as the template nests them, each with its lines and its total (its
 * sub-sections' included); then the totals: each section's, every line's, each rule in percent
 * (its rate set here when the template lets it, within its cap), the whole, and per organisation.
 * Lines are added and edited in a dialog, while editing.
 */
export default function BudgetBlock({ field, label, help, locale }: { field?: TemplateField; label?: string; help?: string; locale: string }) {
  const { activeProject, dispatch, state, t } = useStudyDesigner();
  const config = field?.budget ?? defaultBudgetConfig();
  const budget = useMemo(() => readBudget(activeProject?.budget), [activeProject?.budget]);
  const totals = useMemo(() => budgetTotals(config, budget), [config, budget]);
  const [editing, setEditing] = useState<{ line: BudgetLine; isNew: boolean } | null>(null);
  const { confirmDelete, dialog } = useConfirmDelete(t);
  if (!activeProject) return null;
  const editable = state.editMode;
  const money = (cents: number) => formatAmount(cents, config.currency, locale);
  const save = (next: ProtocolBudget) => dispatch({ type: "UPDATE_SECTION", projectId: activeProject.id, section: "budget", data: next });
  const saveLine = (line: BudgetLine, isNew: boolean) => save({ ...budget, lines: isNew ? [...budget.lines, line] : budget.lines.map((l) => (l.id === line.id ? line : l)) });
  const remove = (line: BudgetLine) => confirmDelete(localizedText(line.label, locale), () => save({ ...budget, lines: budget.lines.filter((l) => l.id !== line.id) }));
  const add = (sectionId: string) => setEditing({ isNew: true, line: { id: generateId(), sectionId, label: {}, nature: "personnel", amount: 0, per: "month", quantity: 1, duration: 12, organizations: [] } });
  const known = new Set(flatSections(config.sections).map((x) => x.section.id));
  const unsorted = budget.lines.filter((l) => !known.has(l.sectionId));

  const sectionCard = (section: BudgetSection, depth: number) => {
    const lines = budget.lines.filter((l) => l.sectionId === section.id);
    const name = localizedText(section.label, locale) || section.id;
    return (
      <section key={section.id} aria-label={name} data-testid="budget-section" className={cn(depth === 0 ? "rounded-xl border bg-card p-4 shadow-sm" : "mt-3 border-l-2 pl-4")}>
        <div className="flex items-center gap-2">
          <h3 className={cn("min-w-0 flex-1 truncate font-semibold text-foreground", depth === 0 ? "text-base" : "text-sm")}>{name}</h3>
          <span className="shrink-0 text-sm font-semibold tabular-nums" data-testid="budget-section-total">
            {money(totals.sections.get(section.id) ?? 0)}
          </span>
          {editable && (
            <Button variant="outline" size="sm-tight" onClick={() => add(section.id)} aria-label={t("sd.budget.addLineIn").replace("{name}", name)}>
              <Plus size={12} />
              {t("sd.budget.addLine")}
            </Button>
          )}
        </div>
        {lines.length > 0 && <LinesTable lines={lines} config={config} editable={editable} onEdit={(line) => setEditing({ line, isNew: false })} onRemove={remove} t={t} locale={locale} />}
        {(section.children ?? []).map((c) => sectionCard(c, depth + 1))}
      </section>
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <SectionHeader title={label || t("sd.block.budget")} description={help} />
        <span className="text-sm text-muted-foreground">
          {t("sd.budget.total")} : <strong className="text-base text-foreground tabular-nums" data-testid="budget-total">{money(totals.total)}</strong>
        </span>
      </div>
      {config.sections.length === 0 && <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">{t("sd.budget.noSection")}</p>}
      {config.sections.map((s) => sectionCard(s, 0))}
      {unsorted.length > 0 && (
        <section className="rounded-xl border border-amber-500/40 bg-amber-500/5 p-4">
          <p className="flex items-center gap-1.5 text-sm font-medium text-amber-800 dark:text-amber-300">
            <AlertTriangle size={14} />
            {t("sd.budget.unsorted")}
          </p>
          <LinesTable lines={unsorted} config={config} editable={editable} onEdit={(line) => setEditing({ line, isNew: false })} onRemove={remove} t={t} locale={locale} />
        </section>
      )}

      <TotalsCard config={config} budget={budget} totals={totals} editable={editable} onRates={(rates) => save({ ...budget, rates })} t={t} locale={locale} />

      {editing && <BudgetLineDialog key={editing.line.id} line={editing.line} isNew={editing.isNew} config={config} onClose={() => setEditing(null)} onSave={(l) => saveLine(l, editing.isNew)} t={t} locale={locale} />}
      {dialog}
    </div>
  );
}

function LinesTable({ lines, config, editable, onEdit, onRemove, t, locale }: { lines: BudgetLine[]; config: BudgetConfig; editable: boolean; onEdit: (l: BudgetLine) => void; onRemove: (l: BudgetLine) => void; t: T; locale: string }) {
  const money = (cents: number) => formatAmount(cents, config.currency, locale);
  const head = "px-2 py-1.5 text-left text-xs font-medium text-muted-foreground";
  return (
    <div className="mt-3 overflow-x-auto rounded-lg border">
      <table className="w-full text-sm">
        <thead className="bg-muted/40">
          <tr>
            <th className={head}>{t("sd.cost.label")}</th>
            <th className={head}>{t("sd.budget.organizations")}</th>
            <th className={cn(head, "text-right")}>{t("sd.cost.amount")}</th>
            <th className={cn(head, "text-right")}>{t("sd.budget.quantity")}</th>
            <th className={cn(head, "text-right")}>{t("sd.budget.duration")}</th>
            <th className={cn(head, "text-right")}>{t("sd.budget.lineTotal")}</th>
            {editable && <th className="w-16" />}
          </tr>
        </thead>
        <tbody>
          {lines.map((l) => {
            const name = localizedText(l.label, locale) || "—";
            const Icon = l.nature === "personnel" ? UserRound : Package;
            return (
              <tr key={l.id} data-testid="budget-line" className={cn("border-t", editable && "cursor-pointer hover:bg-accent/50")} onClick={editable ? () => onEdit(l) : undefined}>
                <td className="px-2 py-1.5">
                  <span className="flex min-w-0 items-center gap-1.5">
                    <Icon size={13} className="shrink-0 text-muted-foreground" aria-label={t(`sd.cost.nature.${l.nature}`)} />
                    <span className="truncate font-medium">{name}</span>
                  </span>
                  {l.note && <span className="block truncate text-xs text-muted-foreground">{l.note}</span>}
                </td>
                <td className="px-2 py-1.5">
                  <span className="flex flex-wrap gap-1">
                    {l.organizations.map((o, i) => (
                      <Badge key={i} variant="outline" className="font-normal">
                        {localizedText(o.name, locale)}
                        {o.share !== undefined && ` · ${formatRate(o.share, locale)}`}
                      </Badge>
                    ))}
                    {!sharesComplete(l.organizations) && (
                      <span title={t("sd.budget.sharesIncomplete")}>
                        <AlertTriangle size={13} className="text-amber-600" />
                      </span>
                    )}
                  </span>
                </td>
                <td className="px-2 py-1.5 text-right whitespace-nowrap tabular-nums">
                  {money(l.amount)} <span className="text-xs text-muted-foreground">/ {perText(l, t, locale)}</span>
                </td>
                <td className="px-2 py-1.5 text-right tabular-nums">{decimalInput(l.quantity, locale)}</td>
                <td className="px-2 py-1.5 text-right tabular-nums">{countsPeriods(l.per) ? decimalInput(l.duration ?? 0, locale) : "—"}</td>
                <td className="px-2 py-1.5 text-right font-medium whitespace-nowrap tabular-nums">{money(lineTotal(l))}</td>
                {editable && (
                  <td className="px-1 py-1 text-right">
                    <span className="flex justify-end gap-0.5">
                      <Button variant="ghost" size="icon-xs" aria-label={t("sd.cost.editRowNamed").replace("{name}", name)} className="text-muted-foreground hover:text-foreground" onClick={(e) => { e.stopPropagation(); onEdit(l); }}>
                        <Pencil />
                      </Button>
                      <Button variant="ghost" size="icon-xs" aria-label={t("sd.cost.removeRowNamed").replace("{name}", name)} className="text-muted-foreground hover:text-destructive" onClick={(e) => { e.stopPropagation(); onRemove(l); }}>
                        <Trash2 />
                      </Button>
                    </span>
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/** The totals: each top section, every line, each rule (its rate set here when the template lets it), the whole; then per organisation. */
function TotalsCard({ config, budget, totals, editable, onRates, t, locale }: { config: BudgetConfig; budget: ProtocolBudget; totals: ReturnType<typeof budgetTotals>; editable: boolean; onRates: (rates: Record<string, number>) => void; t: T; locale: string }) {
  const money = (cents: number) => formatAmount(cents, config.currency, locale);
  const names = new Map(flatSections(config.sections).map((x) => [x.section.id, localizedText(x.section.label, locale) || x.section.id]));
  const row = "flex items-center gap-3 border-t py-1.5 text-sm first:border-t-0";
  const showOrgs = totals.organizations.some((o) => o.key !== "");
  return (
    <section aria-label={t("sd.budget.totals")} className="rounded-xl border bg-card p-4 shadow-sm" data-testid="budget-totals">
      <h3 className="mb-2 text-base font-semibold text-foreground">{t("sd.budget.totals")}</h3>
      <div>
        {config.sections.map((s) => (
          <div key={s.id} className={row}>
            <span className="min-w-0 flex-1 truncate">{names.get(s.id)}</span>
            <span className="tabular-nums">{money(totals.sections.get(s.id) ?? 0)}</span>
          </div>
        ))}
        {totals.unsorted > 0 && (
          <div className={row}>
            <span className="min-w-0 flex-1 truncate text-amber-700 dark:text-amber-400">{t("sd.budget.unsorted")}</span>
            <span className="tabular-nums">{money(totals.unsorted)}</span>
          </div>
        )}
        {totals.rules.length > 0 && (
          <div className={cn(row, "font-medium")}>
            <span className="min-w-0 flex-1">{t("sd.budget.direct")}</span>
            <span className="tabular-nums">{money(totals.direct)}</span>
          </div>
        )}
        {totals.rules.map(({ rule, rate, amount }) => {
          const base = rule.base.length ? rule.base.map((id) => names.get(id) ?? id).join(", ") : t("sd.budget.wholeBudget");
          return (
            <div key={rule.id} className={row} data-testid="budget-rule">
              <span className="min-w-0 flex-1">
                <span className="block truncate">{localizedText(rule.label, locale) || rule.id}</span>
                <span className="block truncate text-xs text-muted-foreground">{t("sd.budget.ruleBase").replace("{base}", base)}</span>
              </span>
              {editable && rule.editable ? (
                <RateField value={ruleRate(rule, budget)} max={rule.max} onChange={(bp) => onRates({ ...budget.rates, [rule.id]: bp })} label={t("sd.budget.rateOf").replace("{name}", localizedText(rule.label, locale) || rule.id)} locale={locale} />
              ) : (
                <span className="text-xs text-muted-foreground tabular-nums">{formatRate(rate, locale)}</span>
              )}
              <span className="w-32 text-right tabular-nums">{money(amount)}</span>
            </div>
          );
        })}
        <div className="flex items-center gap-3 border-t-2 pt-2 text-base font-semibold">
          <span className="min-w-0 flex-1">{t("sd.budget.total")}</span>
          <span className="tabular-nums">{money(totals.total)}</span>
        </div>
      </div>
      {showOrgs && (
        <div className="mt-4">
          <h4 className="mb-1 text-sm font-semibold text-foreground">{t("sd.budget.byOrganization")}</h4>
          <table className="w-full text-sm" data-testid="budget-by-organization">
            <thead>
              <tr className="text-xs text-muted-foreground">
                <th className="py-1 text-left font-medium">{t("sd.budget.organization")}</th>
                <th className="py-1 text-right font-medium">{t("sd.budget.direct")}</th>
                {totals.rules.length > 0 && <th className="py-1 text-right font-medium">{t("sd.budget.rules")}</th>}
                <th className="py-1 text-right font-medium">{t("sd.budget.total")}</th>
              </tr>
            </thead>
            <tbody>
              {totals.organizations.map((o) => (
                <tr key={o.key} className="border-t">
                  <td className="py-1">{o.key === "" ? <em className="text-muted-foreground">{t("sd.budget.noOrganization")}</em> : localizedText(o.name, locale)}</td>
                  <td className="py-1 text-right tabular-nums">{money(o.direct)}</td>
                  {totals.rules.length > 0 && <td className="py-1 text-right tabular-nums">{money(o.rules)}</td>}
                  <td className="py-1 text-right font-medium tabular-nums">{money(o.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

/** A rate typed as a percentage, kept on blur or Enter, held within its cap. */
function RateField({ value, max, onChange, label, locale }: { value: number; max?: number; onChange: (bp: number) => void; label: string; locale: string }) {
  const [draft, setDraft] = useState(rateInput(value, locale));
  useEffect(() => setDraft(rateInput(value, locale)), [value, locale]);
  const commit = () => {
    const bp = parseRate(draft);
    if (bp === null || bp < 0) return setDraft(rateInput(value, locale));
    const kept = max !== undefined ? Math.min(bp, max) : bp;
    onChange(kept);
    setDraft(rateInput(kept, locale));
  };
  return (
    <span className="flex items-center gap-1">
      <Input value={draft} onChange={(e) => setDraft(e.target.value)} onBlur={commit} onKeyDown={(e) => e.key === "Enter" && commit()} aria-label={label} inputMode="decimal" className="h-7 w-16 text-right tabular-nums" />
      <span className="text-xs text-muted-foreground">%</span>
      {max !== undefined && <span className="text-[10px] text-muted-foreground">≤ {formatRate(max, locale)}</span>}
    </span>
  );
}

/**
 * A line, added or edited: its section, a cost reference row to copy (or typed), what it is,
 * its nature, amount and period, its quantity (a share of time for personnel) and duration, the
 * organisations it is for (equal shares, or shares typed), a note; its cost shown as it is typed.
 */
function BudgetLineDialog({ line, isNew, config, onClose, onSave, t, locale }: { line: BudgetLine; isNew: boolean; config: BudgetConfig; onClose: () => void; onSave: (l: BudgetLine) => void; t: T; locale: string }) {
  const l = lang(locale);
  const { tables } = useCostReferences(locale);
  const { organizations } = useOrganizationLibrary(locale);
  const [draft, setDraft] = useState<BudgetLine>(line);
  const [amount, setAmount] = useState(isNew && line.amount === 0 ? "" : amountInput(line.amount, locale));
  const [quantity, setQuantity] = useState(decimalInput(line.quantity, locale));
  const [duration, setDuration] = useState(decimalInput(line.duration, locale));
  const [tableId, setTableId] = useState("");
  const [customShares, setCustomShares] = useState(line.organizations.some((o) => o.share !== undefined));
  const set = (patch: Partial<BudgetLine>) => setDraft((d) => ({ ...d, ...patch }));
  const cents = amount.trim() ? parseAmount(amount) : 0;
  const qty = quantity.trim() ? parseDecimal(quantity) : null;
  const periods = countsPeriods(draft.per) ? (duration.trim() ? parseDecimal(duration) : 0) : 1;
  const named = !!localizedText(draft.label, locale).trim();
  const ok = named && cents !== null && cents >= 0 && qty !== null && periods !== null && sharesComplete(customShares ? draft.organizations : []);
  const preview = ok ? lineTotal({ amount: cents ?? 0, quantity: qty ?? 0, duration: periods ?? 0, per: draft.per }) : null;
  const table = tables.find((x) => x.table.id === tableId)?.table;

  function pickRow(rowId: string) {
    const row = table?.rows.find((r) => r.id === rowId);
    if (!table || !row) return;
    const made = lineFromCostRow(row, table, draft.sectionId);
    setDraft((d) => ({ ...d, label: made.label, nature: made.nature, amount: made.amount, per: made.per, unit: made.unit, source: made.source }));
    setAmount(amountInput(made.amount, locale));
    if (made.duration !== undefined && !duration.trim()) setDuration(decimalInput(made.duration, locale));
  }

  function save() {
    if (!ok) return;
    const { unit: _u, duration: _d, ...rest } = draft;
    onSave({
      ...rest,
      ...(draft.per === "unit" && draft.unit && localizedText(draft.unit, locale).trim() ? { unit: draft.unit } : {}),
      amount: cents ?? 0,
      quantity: qty ?? 0,
      ...(countsPeriods(draft.per) ? { duration: periods ?? 0 } : {}),
      organizations: customShares ? draft.organizations : draft.organizations.map(({ share: _s, ...o }) => o),
    });
    onClose();
  }

  const orgOptions = organizations.map((o) => ({ value: o.lineageId, label: organizationName(o, locale) }));
  const pickedOrgs = draft.organizations.map((o) => o.lineageId ?? "").filter(Boolean);
  const split = splitAmount(preview ?? 0, customShares ? draft.organizations : draft.organizations.map(() => ({})));

  return (
    <DialogShell open onOpenChange={(open) => !open && onClose()} kind="settings" className="sm:max-w-2xl" title={t(isNew ? "sd.budget.newLine" : "sd.budget.editLine")} onConfirm={save} confirmLabel={isNew ? t("sd.cost.create") : undefined} confirmDisabled={!ok}>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="sd-budget-section">{t("sd.budget.section")}</Label>
          <Select value={draft.sectionId} onValueChange={(v) => set({ sectionId: v })}>
            <SelectTrigger id="sd-budget-section" className="w-full">
              <SelectValue placeholder="—" />
            </SelectTrigger>
            <SelectContent>
              {flatSections(config.sections).map(({ section, depth }) => (
                <SelectItem key={section.id} value={section.id}>
                  {"  ".repeat(depth * 2)}
                  {localizedText(section.label, locale) || section.id}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        {tables.length > 0 && (
          <div className="space-y-1.5">
            <FieldLabel label={t("sd.budget.fromCostTable")} info={t("sd.budget.fromCostTableInfo")} />
            <div className="flex gap-2">
              <Select value={tableId} onValueChange={setTableId}>
                <SelectTrigger aria-label={t("sd.budget.costTable")} className="w-1/2 min-w-0">
                  <SelectValue placeholder={t("sd.budget.costTable")} />
                </SelectTrigger>
                <SelectContent>
                  {tables.map((x) => (
                    <SelectItem key={x.table.id} value={x.table.id}>
                      {costTableName(x.table, locale)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select value="" onValueChange={pickRow} disabled={!table}>
                <SelectTrigger aria-label={t("sd.budget.costRow")} className="w-1/2 min-w-0">
                  <SelectValue placeholder={t("sd.budget.costRow")} />
                </SelectTrigger>
                <SelectContent>
                  {(table?.rows ?? []).map((r) => (
                    <SelectItem key={r.id} value={r.id}>
                      {localizedText(r.label, locale)} · {formatAmount(r.amount, table!.currency, locale)} / {perText(r, t, locale)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        )}
      </div>
      <div className="space-y-1.5">
        <FieldLabel label={t("sd.cost.label")} htmlFor="sd-budget-label" required info={t("sd.labels.inPageLanguage")} />
        <Input id="sd-budget-label" data-autofocus value={draft.label[l] ?? ""} placeholder={localizedText(draft.label, l === "fr" ? "en" : "fr") || t("sd.cost.labelPlaceholder")} onChange={(e) => set({ label: withText(draft.label, l, e.target.value) })} />
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <div className="space-y-1.5">
          <FieldLabel label={t("sd.cost.nature")} info={t("sd.cost.natureInfo")} />
          <div role="radiogroup" aria-label={t("sd.cost.nature")} className="inline-flex rounded-md bg-muted/60 p-0.5">
            {COST_NATURES.map((n) => {
              const Icon = n === "personnel" ? UserRound : Package;
              return (
                <button key={n} type="button" role="radio" aria-checked={draft.nature === n} onClick={() => set({ nature: n })} className={cn("inline-flex cursor-pointer items-center gap-1.5 rounded px-3 py-1 text-xs font-medium transition-colors", draft.nature === n ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground")}>
                  <Icon size={13} />
                  {t(`sd.cost.nature.${n}`)}
                </button>
              );
            })}
          </div>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,1fr)]">
        <div className="space-y-1.5">
          <Label htmlFor="sd-budget-amount">
            {t("sd.cost.amount")} ({config.currency})
          </Label>
          <Input id="sd-budget-amount" inputMode="decimal" className="text-right tabular-nums" value={amount} onChange={(e) => setAmount(e.target.value)} aria-invalid={cents === null || undefined} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="sd-budget-per">{t("sd.cost.per")}</Label>
          <Select value={draft.per} onValueChange={(v) => set({ per: v as CostPeriod })}>
            <SelectTrigger id="sd-budget-per" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {COST_PERIODS.map((p) => (
                <SelectItem key={p} value={p}>
                  {t(`sd.cost.per.${p}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="sd-budget-quantity">{t(draft.nature === "personnel" ? "sd.budget.fte" : "sd.budget.quantity")}</Label>
          <Input id="sd-budget-quantity" inputMode="decimal" className="text-right tabular-nums" value={quantity} onChange={(e) => setQuantity(e.target.value)} aria-invalid={qty === null || undefined} />
        </div>
        {countsPeriods(draft.per) && (
          <div className="space-y-1.5">
            <Label htmlFor="sd-budget-duration">{t("sd.budget.durationIn").replace("{per}", t(`sd.cost.per.${draft.per}`))}</Label>
            <Input id="sd-budget-duration" inputMode="decimal" className="text-right tabular-nums" value={duration} onChange={(e) => setDuration(e.target.value)} aria-invalid={periods === null || undefined} />
          </div>
        )}
      </div>
      {draft.per === "unit" && (
        <div className="space-y-1.5">
          <Label htmlFor="sd-budget-unit">{t("sd.cost.unit")}</Label>
          <Input id="sd-budget-unit" value={draft.unit?.[l] ?? ""} placeholder={t("sd.cost.unitPlaceholder")} onChange={(e) => set({ unit: withText(draft.unit ?? {}, l, e.target.value) })} />
        </div>
      )}
      <p className="text-sm text-muted-foreground" data-testid="budget-line-preview">
        {t("sd.budget.lineTotal")} : <strong className="text-foreground tabular-nums">{preview === null ? "—" : formatAmount(preview, config.currency, locale)}</strong>
      </p>
      <div className="space-y-1.5">
        <FieldLabel label={t("sd.budget.organizations")} info={t("sd.budget.organizationsInfo")} />
        {organizations.length === 0 ? (
          <p className="text-xs text-muted-foreground">{t("sd.budget.noOrganizations")}</p>
        ) : (
          <MultiSelectFilter
            value={pickedOrgs}
            options={orgOptions}
            placeholder={t("sd.budget.organizations")}
            labels={tableLabels(t).select!}
            triggerClass="h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm"
            onChange={(ids) =>
              set({
                organizations: ids.map((id) => {
                  const kept = draft.organizations.find((o) => o.lineageId === id);
                  const org = organizations.find((o) => o.lineageId === id);
                  return kept ?? { lineageId: id, name: org ? { ...org.name } : {} };
                }),
              })
            }
          />
        )}
        {draft.organizations.length > 1 && (
          <div className="space-y-1.5 rounded-md border p-2">
            <label className="flex cursor-pointer items-center gap-2 text-xs">
              <Checkbox checked={customShares} onCheckedChange={(v) => setCustomShares(v === true)} />
              {t("sd.budget.customShares")}
            </label>
            {draft.organizations.map((o, i) => (
              <div key={o.lineageId ?? i} className="flex items-center gap-2 text-sm">
                <span className="min-w-0 flex-1 truncate">{localizedText(o.name, locale)}</span>
                {customShares ? (
                  <ShareInput value={o.share} label={t("sd.budget.shareOf").replace("{name}", localizedText(o.name, locale))} locale={locale} onChange={(share) => set({ organizations: draft.organizations.map((x, j) => (j === i ? { ...x, share } : x)) })} />
                ) : (
                  <span className="text-xs text-muted-foreground tabular-nums">{formatRate(Math.round(10000 / draft.organizations.length), locale)}</span>
                )}
                <span className="w-28 text-right text-xs text-muted-foreground tabular-nums">{formatAmount(split[i] ?? 0, config.currency, locale)}</span>
              </div>
            ))}
            {customShares && !sharesComplete(draft.organizations) && <p className="text-xs text-destructive">{t("sd.budget.sharesIncomplete")}</p>}
          </div>
        )}
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="sd-budget-note">{t("sd.cost.note")}</Label>
        <Input id="sd-budget-note" value={draft.note ?? ""} onChange={(e) => set({ note: e.target.value || undefined })} />
      </div>
    </DialogShell>
  );
}

function ShareInput({ value, onChange, label, locale }: { value: number | undefined; onChange: (bp: number | undefined) => void; label: string; locale: string }) {
  const [draft, setDraft] = useState(rateInput(value, locale));
  return (
    <span className="flex items-center gap-1">
      <Input
        value={draft}
        aria-label={label}
        inputMode="decimal"
        className="h-7 w-16 text-right tabular-nums"
        onChange={(e) => {
          setDraft(e.target.value);
          const bp = e.target.value.trim() ? parseRate(e.target.value) : undefined;
          if (bp !== null && (bp === undefined || bp >= 0)) onChange(bp);
        }}
      />
      <span className="text-xs text-muted-foreground">%</span>
    </span>
  );
}
