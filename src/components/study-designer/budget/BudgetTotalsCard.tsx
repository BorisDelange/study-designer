import { Pencil, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ruleRate, type BudgetConfig, type BudgetRule, type BudgetTotals, type ProtocolBudget } from "@/lib/study-designer/budget";
import { baseText } from "@/lib/study-designer/budget-output";
import { formatAmount, formatRate } from "@/lib/study-designer/cost-references";
import { localizedText } from "@/lib/study-designer/protocol-template";
import { cn } from "@/lib/utils";
import RateField from "./RateField";

type T = (key: string) => string;

interface BudgetTotalsCardProps {
  layout: BudgetConfig;
  ownRules: Set<string>;
  budget: ProtocolBudget;
  totals: BudgetTotals;
  editable: boolean;
  onRates: (rates: Record<string, number>) => void;
  onAddRule: () => void;
  onEditRule: (r: BudgetRule) => void;
  onRemoveRule: (r: BudgetRule) => void;
  t: T;
  locale: string;
}

/**
 * The totals: each top section, every line, each percentage (a template's rate set here when it
 * lets the protocol; the protocol's own edited and removed here), the whole; then per organisation.
 */
export default function BudgetTotalsCard({ layout, ownRules, budget, totals, editable, onRates, onAddRule, onEditRule, onRemoveRule, t, locale }: BudgetTotalsCardProps) {
  const money = (cents: number) => formatAmount(cents, layout.currency, locale);
  const row = "flex items-center gap-3 border-t py-1.5 text-sm first:border-t-0";
  const showOrgs = totals.organizations.some((o) => o.key !== "");
  return (
    <section aria-label={t("sd.budget.totals")} className="rounded-xl border bg-card p-4 shadow-sm" data-testid="budget-totals">
      <div className="mb-2 flex items-center gap-2">
        <h3 className="flex-1 text-base font-semibold text-foreground">{t("sd.budget.totals")}</h3>
        {editable && (
          <Button variant="outline" size="sm-tight" onClick={onAddRule}>
            <Plus size={12} />
            {t("sd.budget.addPercentage")}
          </Button>
        )}
      </div>
      <div>
        {layout.sections.map((s) => (
          <div key={s.id} className={row}>
            <span className="min-w-0 flex-1 truncate">{localizedText(s.label, locale) || t("sd.budget.unnamedSection")}</span>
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
          const name = localizedText(rule.label, locale) || rule.id;
          const own = ownRules.has(rule.id);
          return (
            <div key={rule.id} className={row} data-testid="budget-rule">
              <span className="min-w-0 flex-1">
                {/* The protocol's own percentage is edited beside its name: the amounts stay aligned at the right. */}
                <span className="flex min-w-0 items-center gap-1">
                  <span className="truncate">{name}</span>
                  {editable && own && (
                    <span className="flex shrink-0 items-center">
                      <Button variant="ghost" size="icon-xs" aria-label={t("sd.budget.editRuleNamed").replace("{name}", name)} className="text-muted-foreground hover:text-foreground" onClick={() => onEditRule(rule)}>
                        <Pencil />
                      </Button>
                      <Button variant="ghost" size="icon-xs" aria-label={t("sd.budget.removeRule").replace("{name}", name)} className="text-muted-foreground hover:text-destructive" onClick={() => onRemoveRule(rule)}>
                        <Trash2 />
                      </Button>
                    </span>
                  )}
                </span>
                <span className="block truncate text-xs text-muted-foreground">{t("sd.budget.ruleBase").replace("{base}", baseText(rule, layout.sections, t, locale))}</span>
              </span>
              {editable && rule.editable && !own ? (
                <RateField value={ruleRate(rule, budget)} max={rule.max} onChange={(bp) => onRates({ ...budget.rates, [rule.id]: bp })} label={t("sd.budget.rateOf").replace("{name}", name)} heldText={t("sd.budget.rateHeld")} locale={locale} />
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
