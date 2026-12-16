import { useEffect, useState } from "react";
import { ArrowDown, ArrowUp, CornerDownRight, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DialogShell } from "@/components/ui/dialog-shell";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { MultiSelectFilter } from "@/components/ui/multi-select-filter";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  addBudgetSection,
  flatSections,
  moveBudgetSection,
  removeBudgetSection,
  renameBudgetSection,
  type BudgetConfig,
  type BudgetRule,
} from "@/lib/study-designer/budget";
import { CURRENCIES, type Currency } from "@/lib/study-designer/cost-kinds";
import { parseRate, rateInput } from "@/lib/study-designer/cost-references";
import { generateId } from "@/lib/study-designer/defaults";
import { localizedText } from "@/lib/study-designer/protocol-template";
import { withText } from "@/lib/study-designer/template-edit";
import { FieldLabel } from "../ui/FormField";
import { tableLabels } from "../ui/table-labels";

type T = (key: string) => string;

/**
 * The template's Budget field set up, in a dialog: its currency, its sections (as many as wanted,
 * each with sub-sections, nested freely, named in the page's language, moved and deleted with
 * their sub-sections) and its rules in percent (a name, a rate, a cap, whether a protocol sets its
 * own, the sections it applies to: none named, the whole budget). Kept on *Save*.
 */
export default function BudgetSettingsDialog({ open, onOpenChange, config, onSave, t, locale }: { open: boolean; onOpenChange: (open: boolean) => void; config: BudgetConfig; onSave: (config: BudgetConfig) => void; t: T; locale: string }) {
  const l = locale === "en" ? "en" : "fr";
  const [draft, setDraft] = useState(config);
  useEffect(() => {
    if (open) setDraft(config);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  const flat = flatSections(draft.sections);
  const sectionOptions = flat.map(({ section, depth }) => ({ value: section.id, label: `${"· ".repeat(depth)}${localizedText(section.label, locale) || section.id}` }));
  const setRule = (id: string, patch: Partial<BudgetRule>) => setDraft((d) => ({ ...d, rules: d.rules.map((r) => (r.id === id ? { ...r, ...patch } : r)) }));

  return (
    <DialogShell open={open} onOpenChange={onOpenChange} kind="workbench" title={t("sd.budget.settingsTitle")} onConfirm={() => { onSave(draft); onOpenChange(false); }} confirmLabel={t("sd.readme.save")} noEnterSubmit>
      <div className="space-y-6 pr-1">
        <div className="w-48 space-y-1.5">
          <Label htmlFor="sd-budget-currency">{t("sd.cost.currency")}</Label>
          <Select value={draft.currency} onValueChange={(v) => setDraft((d) => ({ ...d, currency: v as Currency }))}>
            <SelectTrigger id="sd-budget-currency" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {CURRENCIES.map((c) => (
                <SelectItem key={c} value={c}>
                  {t(`sd.cost.currency.${c}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <section aria-label={t("sd.budget.sections")} className="space-y-2">
          <FieldLabel label={t("sd.budget.sections")} info={t("sd.budget.sectionsInfo")} />
          {flat.length === 0 && <p className="text-xs text-muted-foreground">{t("sd.budget.noSection")}</p>}
          <ul className="space-y-1">
            {flat.map(({ section, depth }) => {
              const name = localizedText(section.label, locale) || section.id;
              return (
                <li key={section.id} className="flex items-center gap-1" style={{ paddingLeft: depth * 20 }} data-testid="budget-section-setting">
                  {depth > 0 && <CornerDownRight size={13} className="shrink-0 text-muted-foreground" />}
                  <Input
                    value={section.label[l] ?? ""}
                    placeholder={localizedText(section.label, l === "fr" ? "en" : "fr") || t("sd.budget.sectionName")}
                    aria-label={t("sd.budget.sectionNameOf").replace("{name}", name)}
                    onChange={(e) => setDraft((d) => ({ ...d, sections: renameBudgetSection(d.sections, section.id, withText(section.label, l, e.target.value)) }))}
                    className="h-8 min-w-0 flex-1"
                  />
                  <Button variant="ghost" size="icon-sm" title={t("sd.budget.addSubsection")} aria-label={t("sd.budget.addSubsectionTo").replace("{name}", name)} onClick={() => setDraft((d) => ({ ...d, sections: addBudgetSection(d.sections, section.id, {}).sections }))}>
                    <Plus size={14} />
                  </Button>
                  <Button variant="ghost" size="icon-sm" aria-label={t("sd.ptpl.moveUp")} onClick={() => setDraft((d) => ({ ...d, sections: moveBudgetSection(d.sections, section.id, -1) }))}>
                    <ArrowUp size={14} />
                  </Button>
                  <Button variant="ghost" size="icon-sm" aria-label={t("sd.ptpl.moveDown")} onClick={() => setDraft((d) => ({ ...d, sections: moveBudgetSection(d.sections, section.id, 1) }))}>
                    <ArrowDown size={14} />
                  </Button>
                  <Button variant="ghost" size="icon-sm" className="text-muted-foreground hover:text-destructive" aria-label={t("sd.budget.removeSection").replace("{name}", name)} onClick={() => setDraft((d) => removeBudgetSection(d, section.id))}>
                    <Trash2 size={14} />
                  </Button>
                </li>
              );
            })}
          </ul>
          <Button variant="outline" size="sm" onClick={() => setDraft((d) => ({ ...d, sections: addBudgetSection(d.sections, null, {}).sections }))}>
            <Plus size={14} />
            {t("sd.budget.addSection")}
          </Button>
        </section>

        <section aria-label={t("sd.budget.rulesTitle")} className="space-y-2">
          <FieldLabel label={t("sd.budget.rulesTitle")} info={t("sd.budget.rulesInfo")} />
          {draft.rules.length === 0 && <p className="text-xs text-muted-foreground">{t("sd.budget.noRule")}</p>}
          {draft.rules.map((rule) => {
            const name = localizedText(rule.label, locale) || t("sd.budget.ruleName");
            return (
              <div key={rule.id} className="grid items-end gap-2 rounded-md border p-2 sm:grid-cols-[1fr_6rem_6rem_1fr_auto]" data-testid="budget-rule-setting">
                <div className="space-y-1">
                  <Label className="text-xs">{t("sd.budget.ruleName")}</Label>
                  <Input value={rule.label[l] ?? ""} placeholder={t("sd.budget.ruleNamePlaceholder")} aria-label={t("sd.budget.ruleName")} onChange={(e) => setRule(rule.id, { label: withText(rule.label, l, e.target.value) })} className="h-8" />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">{t("sd.budget.rate")}</Label>
                  <PercentInput value={rule.rate} label={t("sd.budget.rateOf").replace("{name}", name)} onChange={(v) => setRule(rule.id, { rate: v ?? 0 })} locale={locale} />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">{t("sd.budget.max")}</Label>
                  <PercentInput value={rule.max} label={t("sd.budget.maxOf").replace("{name}", name)} onChange={(v) => setRule(rule.id, { max: v })} locale={locale} />
                </div>
                <div className="min-w-0 space-y-1">
                  <Label className="text-xs">{t("sd.budget.base")}</Label>
                  <MultiSelectFilter
                    value={rule.base}
                    options={sectionOptions}
                    placeholder={t("sd.budget.wholeBudgetCap")}
                    labels={tableLabels(t).select!}
                    triggerClass="h-8 w-full rounded-md border border-input bg-transparent px-2 text-xs"
                    onChange={(base) => setRule(rule.id, { base })}
                  />
                </div>
                <div className="flex items-center gap-2 pb-1.5">
                  <label className="flex cursor-pointer items-center gap-1.5 text-xs whitespace-nowrap">
                    <Checkbox checked={!!rule.editable} onCheckedChange={(v) => setRule(rule.id, { editable: v === true || undefined })} />
                    {t("sd.budget.editableRate")}
                  </label>
                  <Button variant="ghost" size="icon-sm" className="text-muted-foreground hover:text-destructive" aria-label={t("sd.budget.removeRule").replace("{name}", name)} onClick={() => setDraft((d) => ({ ...d, rules: d.rules.filter((r) => r.id !== rule.id) }))}>
                    <Trash2 size={14} />
                  </Button>
                </div>
              </div>
            );
          })}
          <Button variant="outline" size="sm" onClick={() => setDraft((d) => ({ ...d, rules: [...d.rules, { id: `r-${generateId().slice(0, 6)}`, label: {}, rate: 0, base: [] }] }))}>
            <Plus size={14} />
            {t("sd.budget.addRule")}
          </Button>
        </section>
      </div>
    </DialogShell>
  );
}

function PercentInput({ value, onChange, label, locale }: { value: number | undefined; onChange: (bp: number | undefined) => void; label: string; locale: string }) {
  const [draft, setDraft] = useState(rateInput(value, locale));
  useEffect(() => setDraft(rateInput(value, locale)), [value, locale]);
  const commit = () => {
    if (!draft.trim()) return onChange(undefined);
    const bp = parseRate(draft);
    if (bp === null || bp < 0) setDraft(rateInput(value, locale));
    else onChange(bp);
  };
  return (
    <span className="flex items-center gap-1">
      <Input value={draft} onChange={(e) => setDraft(e.target.value)} onBlur={commit} onKeyDown={(e) => e.key === "Enter" && commit()} aria-label={label} inputMode="decimal" className="h-8 text-right tabular-nums" />
      <span className="text-xs text-muted-foreground">%</span>
    </span>
  );
}
