import { useState } from "react";
import { ArrowRight } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { DialogShell } from "@/components/ui/dialog-shell";
import { lineTotal, type BudgetLine, type BudgetLineUpdate } from "@/lib/study-designer/budget";
import type { Currency } from "@/lib/study-designer/cost-kinds";
import { costTableName, formatAmount, type CostTable } from "@/lib/study-designer/cost-references";
import { localizedText } from "@/lib/study-designer/protocol-template";
import { cn } from "@/lib/utils";

type T = (key: string) => string;

/**
 * The lines taken from a cost table that has a newer version, side by side: the line, its table
 * and versions, its amount and its cost before and after. The ones picked (all the ones that can
 * be, to start with) take the newer values on *Update*: their amount, period and nature; their
 * label, quantity, duration and organisations kept. A line the newer version no longer has is
 * shown, not updated.
 */
export default function BudgetUpdatesDialog({ updates, tables, currency, onClose, onApply, t, locale }: { updates: BudgetLineUpdate[]; tables: CostTable[]; currency: Currency; onClose: () => void; onApply: (picked: BudgetLineUpdate[]) => void; t: T; locale: string }) {
  const [picked, setPicked] = useState(() => new Set(updates.filter((u) => u.row).map((u) => u.line.id)));
  const money = (cents: number) => formatAmount(cents, currency, locale);
  const per = (l: BudgetLine) => (l.per === "unit" ? localizedText(l.unit, locale) || t("sd.cost.per.unit") : t(`sd.cost.per.${l.per}`));
  const tableName = (lineageId: string) => {
    const table = tables.find((x) => x.lineageId === lineageId);
    return table ? costTableName(table, locale) : lineageId;
  };
  const chosen = updates.filter((u) => u.row && picked.has(u.line.id));
  const toggle = (id: string) =>
    setPicked((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const head = "px-2 py-1.5 text-left text-xs font-medium text-muted-foreground";

  return (
    <DialogShell
      open
      onOpenChange={(open) => !open && onClose()}
      kind="settings"
      className="sm:max-w-4xl"
      title={t("sd.budget.updatesTitle")}
      description={t("sd.budget.updateHint")}
      onConfirm={() => {
        onApply(chosen);
        onClose();
      }}
      confirmLabel={t("sd.budget.updateApply").replace("{count}", String(chosen.length))}
      confirmDisabled={chosen.length === 0}
    >
      <div className="overflow-x-auto rounded-lg border">
        <table className="w-full text-sm" data-testid="budget-updates-table">
          <thead className="bg-muted/40">
            <tr>
              <th className="w-8" />
              <th className={head}>{t("sd.budget.updateLine")}</th>
              <th className={head}>{t("sd.budget.updateVersion")}</th>
              <th className={cn(head, "text-right")}>{t("sd.cost.amount")}</th>
              <th className={cn(head, "text-right")}>{t("sd.budget.lineTotal")}</th>
            </tr>
          </thead>
          <tbody>
            {updates.map((u) => {
              const name = localizedText(u.line.label, locale) || "—";
              const before = lineTotal(u.line);
              const after = lineTotal(u.next);
              return (
                <tr key={u.line.id} className={cn("border-t align-top", !u.row && "text-muted-foreground")}>
                  <td className="px-2 py-2">
                    {u.row && <Checkbox checked={picked.has(u.line.id)} onCheckedChange={() => toggle(u.line.id)} aria-label={t("sd.budget.selectUpdate").replace("{name}", name)} />}
                  </td>
                  <td className="px-2 py-2">
                    <span className="block font-medium text-foreground">{name}</span>
                    <span className="block text-xs text-muted-foreground">{tableName(u.table.lineageId)}</span>
                  </td>
                  <td className="px-2 py-2 text-xs whitespace-nowrap tabular-nums">
                    {u.line.source?.version === u.table.version ? (
                      <>
                        {u.table.version} <span className="text-muted-foreground">· {t("sd.budget.tableEdited")}</span>
                      </>
                    ) : (
                      <>
                        {u.line.source?.version} <ArrowRight size={11} className="inline" /> {u.table.version}
                      </>
                    )}
                  </td>
                  {u.row ? (
                    <>
                      <td className="px-2 py-2 text-right text-xs whitespace-nowrap tabular-nums">
                        {u.changes.length === 0 ? (
                          <span className="text-muted-foreground">{t("sd.budget.updateSame")}</span>
                        ) : (
                          <>
                            <span className="text-muted-foreground line-through">
                              {money(u.line.amount)} / {per(u.line)}
                            </span>
                            <span className="block font-medium">
                              {money(u.next.amount)} / {per(u.next)}
                            </span>
                          </>
                        )}
                      </td>
                      <td className="px-2 py-2 text-right text-xs whitespace-nowrap tabular-nums">
                        {before === after ? (
                          money(after)
                        ) : (
                          <>
                            <span className="text-muted-foreground line-through">{money(before)}</span>
                            <span className="block font-medium">
                              {money(after)}{" "}
                              <span className={after > before ? "text-amber-700 dark:text-amber-400" : "text-emerald-700 dark:text-emerald-400"}>
                                ({after > before ? "+" : "−"}
                                {money(Math.abs(after - before))})
                              </span>
                            </span>
                          </>
                        )}
                      </td>
                    </>
                  ) : (
                    <td colSpan={2} className="px-2 py-2 text-right text-xs italic">
                      {t("sd.budget.updateGone")}
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </DialogShell>
  );
}
