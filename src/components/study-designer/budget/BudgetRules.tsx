import { useState } from "react";
import { DialogShell } from "@/components/ui/dialog-shell";
import { Input } from "@/components/ui/input";
import { MultiSelectFilter } from "@/components/ui/multi-select-filter";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { flatSections, type BudgetRule, type BudgetSection } from "@/lib/study-designer/budget";
import { parseRate, rateInput } from "@/lib/study-designer/cost-references";
import { localizedText } from "@/lib/study-designer/protocol-template";
import { withText } from "@/lib/study-designer/template-edit";
import { cn } from "@/lib/utils";
import { FieldLabel } from "../ui/FormField";
import { tableLabels } from "../ui/table-labels";

type T = (key: string) => string;
type BaseMode = "direct" | "total" | "sections";

const modeOf = (rule: Pick<BudgetRule, "base" | "onTotal">): BaseMode => (rule.onTotal ? "total" : rule.base.length ? "sections" : "direct");

/** What a rule applies to, in words: "direct costs", "the total, the percentages above included", the sections named. */
export function ruleBaseText(rule: Pick<BudgetRule, "base" | "onTotal">, sections: readonly BudgetSection[], t: T, locale: string): string {
  if (rule.onTotal) return t("sd.budget.onTotalBase");
  if (!rule.base.length) return t("sd.budget.wholeBudget");
  const names = new Map(flatSections(sections).map((x) => [x.section.id, localizedText(x.section.label, locale) || x.section.id]));
  return rule.base.map((id) => names.get(id) ?? id).join(", ");
}

/**
 * What a rule applies to: the direct costs (every line), the total so far (the lines and the
 * percentages before it: a fee on the whole), or the sections picked (their sub-sections' included).
 */
export function RuleBaseField({ rule, sections, onChange, t, locale, compact }: { rule: Pick<BudgetRule, "base" | "onTotal">; sections: readonly BudgetSection[]; onChange: (patch: Pick<BudgetRule, "base" | "onTotal">) => void; t: T; locale: string; compact?: boolean }) {
  // Its own state: "sections" with none picked yet still reads as the direct costs.
  const [mode, setMode] = useState<BaseMode>(modeOf(rule));
  const options = flatSections(sections).map(({ section, depth }) => ({ value: section.id, label: `${"· ".repeat(depth)}${localizedText(section.label, locale) || section.id}` }));
  const h = compact ? "h-8 text-xs" : "";
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <Select
        value={mode}
        onValueChange={(v) => {
          setMode(v as BaseMode);
          if (v === "total") onChange({ base: [], onTotal: true });
          else onChange({ base: v === "sections" ? rule.base : [], onTotal: undefined });
        }}
      >
        <SelectTrigger aria-label={t("sd.budget.base")} className={cn("w-full", h)}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {(["direct", "total", "sections"] as const).map((m) => (
            <SelectItem key={m} value={m} disabled={m === "sections" && options.length === 0}>
              {t(`sd.budget.base.${m}`)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {mode === "sections" && (
        <MultiSelectFilter
          value={rule.base}
          options={options}
          placeholder={t("sd.budget.baseSections")}
          labels={tableLabels(t).select!}
          triggerClass={cn("w-full rounded-md border border-input bg-transparent px-2", compact ? "h-8 text-xs" : "h-9 text-sm")}
          onChange={(base) => onChange({ base, onTotal: undefined })}
        />
      )}
    </div>
  );
}

/** A percentage the protocol adds (a fee on the whole): its name, its rate, what it applies to. */
export function BudgetRuleDialog({ rule, isNew, sections, onClose, onSave, t, locale }: { rule: BudgetRule; isNew: boolean; sections: readonly BudgetSection[]; onClose: () => void; onSave: (rule: BudgetRule) => void; t: T; locale: string }) {
  const l = locale === "en" ? "en" : "fr";
  const [draft, setDraft] = useState(rule);
  const [rate, setRate] = useState(isNew && rule.rate === 0 ? "" : rateInput(rule.rate, locale));
  const bp = rate.trim() ? parseRate(rate) : null;
  const ok = !!localizedText(draft.label, locale).trim() && bp !== null && bp >= 0;
  const save = () => {
    if (!ok) return;
    onSave({ ...draft, rate: bp ?? 0 });
    onClose();
  };
  return (
    <DialogShell open onOpenChange={(open) => !open && onClose()} kind="form" title={t(isNew ? "sd.budget.newRule" : "sd.budget.editRule")} onConfirm={save} confirmLabel={isNew ? t("sd.cost.create") : undefined} confirmDisabled={!ok}>
      <div className="space-y-1.5">
        <FieldLabel label={t("sd.budget.ruleName")} htmlFor="sd-budget-rule-name" required />
        <Input id="sd-budget-rule-name" data-autofocus value={draft.label[l] ?? ""} placeholder={t("sd.budget.feePlaceholder")} onChange={(e) => setDraft((d) => ({ ...d, label: withText(d.label, l, e.target.value) }))} />
      </div>
      <div className="grid grid-cols-[8rem_1fr] gap-3">
        <div className="space-y-1.5">
          <FieldLabel label={t("sd.budget.rate")} htmlFor="sd-budget-rule-rate" required />
          <span className="flex items-center gap-1">
            <Input id="sd-budget-rule-rate" inputMode="decimal" className="text-right tabular-nums" value={rate} onChange={(e) => setRate(e.target.value)} aria-invalid={(rate.trim() !== "" && bp === null) || undefined} />
            <span className="text-sm text-muted-foreground">%</span>
          </span>
        </div>
        <div className="min-w-0 space-y-1.5">
          <FieldLabel label={t("sd.budget.base")} info={t("sd.budget.baseInfo")} />
          <RuleBaseField rule={draft} sections={sections} onChange={(patch) => setDraft((d) => ({ ...d, ...patch }))} t={t} locale={locale} />
        </div>
      </div>
    </DialogShell>
  );
}
