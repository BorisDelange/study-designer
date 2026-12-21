import { useEffect, useState } from "react";
import { ArrowDown, ArrowUp, CornerDownRight, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DialogShell } from "@/components/ui/dialog-shell";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  addBudgetSection,
  capBudgetSection,
  type BudgetCap,
  flatSections,
  moveBudgetSection,
  removeBudgetSection,
  renameBudgetSection,
  type BudgetConfig,
  type BudgetRule,
} from "@/lib/study-designer/budget";
import { CURRENCIES, type Currency } from "@/lib/study-designer/cost-kinds";
import { amountInput, formatRate, parseAmount, parseRate, rateInput } from "@/lib/study-designer/cost-references";
import { capText } from "@/lib/study-designer/budget-output";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Gauge } from "lucide-react";
import { cn } from "@/lib/utils";
import { generateId } from "@/lib/study-designer/defaults";
import { localizedText } from "@/lib/study-designer/protocol-template";
import { withText } from "@/lib/study-designer/template-edit";
import { FieldLabel } from "../ui/FormField";
import { RuleBaseField } from "./BudgetRules";

type T = (key: string) => string;

/**
 * The template's Budget field set up, in a dialog: its currency, its sections (as many as wanted,
 * each with sub-sections, nested freely, named in the page's language, moved and deleted with
 * their sub-sections) and its rules in percent (a name, a rate, a cap, whether a protocol sets its
 * own, what it applies to: the direct costs, the total so far, or sections). Kept on *Save*.
 * The sections are where a protocol starts: it adds, names, moves and deletes its own. A
 * currency changed is said not to convert the amounts protocols already hold; a rate above its
 * cap is said to be held at it.
 */
export default function BudgetSettingsDialog({ open, onOpenChange, config, onSave, t, locale }: { open: boolean; onOpenChange: (open: boolean) => void; config: BudgetConfig; onSave: (config: BudgetConfig) => void; t: T; locale: string }) {
  const l = locale === "en" ? "en" : "fr";
  const [draft, setDraft] = useState(config);
  useEffect(() => {
    if (open) setDraft(config);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  const flat = flatSections(draft.sections);
  const setRule = (id: string, patch: Partial<BudgetRule>) => setDraft((d) => ({ ...d, rules: d.rules.map((r) => (r.id === id ? { ...r, ...patch } : r)) }));

  return (
    <DialogShell open={open} onOpenChange={onOpenChange} kind="workbench" title={t("sd.budget.settingsTitle")} onConfirm={() => { onSave(draft); onOpenChange(false); }} confirmLabel={t("sd.readme.save")} noEnterSubmit>
      {/* p-1: room for a field's focus ring, which the dialog's scroll would cut at its edges. */}
      <div className="space-y-6 p-1">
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
        {draft.currency !== config.currency && (
          <p className="-mt-4 text-xs text-amber-700 dark:text-amber-400" role="status" data-testid="budget-currency-changed">
            {t("sd.budget.currencyChanged").replace("{currency}", draft.currency)}
          </p>
        )}

        <section aria-label={t("sd.budget.sections")} className="space-y-2">
          <FieldLabel label={t("sd.budget.sections")} info={t("sd.budget.sectionsInfo")} />
          {flat.length === 0 && <p className="text-xs text-muted-foreground">{t("sd.budget.noSection")}</p>}
          <ul className="space-y-2">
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
                  <CapButton id={section.id} cap={section.cap} name={name} currency={draft.currency} onChange={(cap) => setDraft((d) => ({ ...d, sections: capBudgetSection(d.sections, section.id, cap) }))} t={t} locale={locale} />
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
              <div key={rule.id} className="grid items-start gap-2 rounded-md border p-2 sm:grid-cols-[1fr_6rem_6rem_1.3fr_auto]" data-testid="budget-rule-setting">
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
                  <RuleBaseField rule={rule} sections={draft.sections} onChange={(patch) => setRule(rule.id, patch)} t={t} locale={locale} compact />
                </div>
                <div className="flex items-center gap-2 pt-6">
                  <label className="flex cursor-pointer items-center gap-1.5 text-xs whitespace-nowrap">
                    <Checkbox checked={!!rule.editable} onCheckedChange={(v) => setRule(rule.id, { editable: v === true || undefined })} />
                    {t("sd.budget.editableRate")}
                  </label>
                  <Button variant="ghost" size="icon-sm" className="text-muted-foreground hover:text-destructive" aria-label={t("sd.budget.removeRule").replace("{name}", name)} onClick={() => setDraft((d) => ({ ...d, rules: d.rules.filter((r) => r.id !== rule.id) }))}>
                    <Trash2 size={14} />
                  </Button>
                </div>
                {rule.max !== undefined && rule.rate > rule.max && (
                  <p className="text-xs text-amber-700 dark:text-amber-400 sm:col-span-5" data-testid="budget-rate-over-max">
                    {t("sd.budget.rateOverMax").replace("{max}", formatRate(rule.max, locale))}
                  </p>
                )}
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

/** A rate typed as a percentage, kept on blur or Enter; one that is not a percentage (a negative one included) is marked, then goes back. */
function PercentInput({ value, onChange, label, locale }: { value: number | undefined; onChange: (bp: number | undefined) => void; label: string; locale: string }) {
  const [draft, setDraft] = useState(rateInput(value, locale));
  useEffect(() => setDraft(rateInput(value, locale)), [value, locale]);
  const commit = () => {
    if (!draft.trim()) return onChange(undefined);
    const bp = parseRate(draft);
    if (bp === null) setDraft(rateInput(value, locale));
    else onChange(bp);
  };
  return (
    <span className="flex items-center gap-1">
      <Input value={draft} onChange={(e) => setDraft(e.target.value)} onBlur={commit} onKeyDown={(e) => e.key === "Enter" && commit()} aria-label={label} aria-invalid={(draft.trim() !== "" && parseRate(draft) === null) || undefined} inputMode="decimal" className="h-8 text-right tabular-nums" />
      <span className="text-xs text-muted-foreground">%</span>
    </span>
  );
}

/**
 * A section's cap, set in a popover: an amount, a share of the total or of the direct costs, or
 * both; shown on its button once set. A protocol over it is warned. A value that is not an
 * amount or a percentage (a negative one included) is marked and not kept.
 */
function CapButton({ id, cap, name, currency, onChange, t, locale }: { id: string; cap: BudgetCap | undefined; name: string; currency: Currency; onChange: (cap: BudgetCap | undefined) => void; t: T; locale: string }) {
  const [amount, setAmount] = useState(amountInput(cap?.amount, locale));
  const [share, setShare] = useState(rateInput(cap?.share, locale));
  const [of, setOf] = useState<"direct" | "total">(cap?.of ?? "total");
  const cents = amount.trim() ? parseAmount(amount) : undefined;
  const bp = share.trim() ? parseRate(share) : undefined;
  const commit = (next: { cents?: number | null; bp?: number | null; of?: "direct" | "total" }) => {
    // A field emptied takes its part of the cap away: "given as undefined" is not "not given".
    const a = "cents" in next ? next.cents : cents;
    const b = "bp" in next ? next.bp : bp;
    if (a === null || b === null) return;
    onChange({ ...(a !== undefined ? { amount: a } : {}), ...(b !== undefined ? { share: b, of: next.of ?? of } : {}) });
  };
  const label = cap ? capText(cap, currency, t, locale) : "";
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="sm" aria-label={t("sd.budget.capOf").replace("{name}", name)} title={t("sd.budget.cap")} className={cn("h-8 max-w-56 shrink-0 gap-1 px-2 text-xs", cap ? "text-foreground" : "text-muted-foreground")} data-testid="budget-cap-button">
          <Gauge size={14} />
          <span className="truncate">{label || t("sd.budget.cap")}</span>
        </Button>
      </PopoverTrigger>
      {/* The amount takes the focus, not the info button: its tooltip would open by itself. */}
      <PopoverContent
        align="end"
        className="w-80 space-y-3"
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          (e.currentTarget as HTMLElement).querySelector<HTMLInputElement>("input")?.focus();
        }}
      >
        <FieldLabel label={t("sd.budget.capOf").replace("{name}", name)} info={t("sd.budget.capInfo")} />
        <div className="space-y-1.5">
          <Label htmlFor={`cap-amount-${id}`} className="text-xs">
            {t("sd.budget.capAmount")} ({currency})
          </Label>
          <Input
            id={`cap-amount-${id}`}
            inputMode="decimal"
            className="h-8 text-right tabular-nums"
            value={amount}
            aria-invalid={cents === null || undefined}
            onChange={(e) => {
              setAmount(e.target.value);
              commit({ cents: e.target.value.trim() ? parseAmount(e.target.value) : undefined });
            }}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor={`cap-share-${id}`} className="text-xs">
            {t("sd.budget.capShare")}
          </Label>
          <div className="flex items-center gap-2">
            <Input
              id={`cap-share-${id}`}
              inputMode="decimal"
              className="h-8 w-20 text-right tabular-nums"
              value={share}
              aria-invalid={bp === null || undefined}
              onChange={(e) => {
                setShare(e.target.value);
                commit({ bp: e.target.value.trim() ? parseRate(e.target.value) : undefined });
              }}
            />
            <span className="text-xs text-muted-foreground">%</span>
            <Select
              value={of}
              onValueChange={(v) => {
                setOf(v as "direct" | "total");
                commit({ of: v as "direct" | "total" });
              }}
            >
              <SelectTrigger aria-label={t("sd.budget.capShareOf")} className="h-8 min-w-0 flex-1 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="total">{t("sd.budget.capOfTotal")}</SelectItem>
                <SelectItem value="direct">{t("sd.budget.capOfDirect")}</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
        {cap && (
          <Button
            variant="ghost"
            size="sm"
            className="h-7 px-2 text-xs text-muted-foreground"
            onClick={() => {
              setAmount("");
              setShare("");
              onChange(undefined);
            }}
          >
            {t("sd.budget.capClear")}
          </Button>
        )}
      </PopoverContent>
    </Popover>
  );
}
