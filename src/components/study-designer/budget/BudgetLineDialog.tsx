import { useState } from "react";
import { Banknote, FileText } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { DialogShell } from "@/components/ui/dialog-shell";
import { DialogTabs } from "@/components/ui/entity-dialog-tabs";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { MultiSelectFilter } from "@/components/ui/multi-select-filter";
import { SearchSelect } from "@/components/ui/search-select";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useCostReferences } from "@/hooks/use-cost-references";
import { useOrganizationLibrary } from "@/hooks/use-organization-library";
import { countsPeriods, durationForPeriod, flatSections, lineFromCostRow, lineTotal, sharesComplete, splitAmount, type BudgetConfig, type BudgetLine } from "@/lib/study-designer/budget";
import { perText } from "@/lib/study-designer/budget-output";
import { COST_PERIODS, type CostPeriod } from "@/lib/study-designer/cost-kinds";
import { amountInput, costTableName, decimalInput, formatAmount, formatRate, parseAmount, parseDecimal, parseRate, rateInput } from "@/lib/study-designer/cost-references";
import { organizationName } from "@/lib/study-designer/organization-library";
import { localizedText } from "@/lib/study-designer/protocol-template";
import { withText } from "@/lib/study-designer/template-edit";
import { FieldLabel } from "../ui/FormField";
import { tableLabels } from "../ui/table-labels";
import { NatureSwitch } from "../cost-references/CostRowsEditor";
import { withAmount } from "./budget-text";

type T = (key: string) => string;
const lang = (locale: string): "fr" | "en" => (locale === "en" ? "en" : "fr");

/** A share as typed: its basis points, or none (an equal share); `invalid` while the text is not a percentage. */
type ShareDraft = { text: string; invalid: boolean };

interface BudgetLineDialogProps {
  line: BudgetLine;
  isNew: boolean;
  config: BudgetConfig;
  onClose: () => void;
  onSave: (l: BudgetLine) => void;
  t: T;
  locale: string;
}

/**
 * A line, added or edited, in two tabs. General: its section (the one it was added from), what
 * it is, the organisations it is for (equal shares, or shares typed), a note. Cost: a cost
 * reference row to copy (its table, in the budget's currency, then the row found by typing), its
 * nature, amount and period, its quantity (a share of time for personnel) and duration, its unit.
 * Its cost shows under both, as it is typed. A row picked gives its duration until one is typed.
 */
export default function BudgetLineDialog({ line, isNew, config, onClose, onSave, t, locale }: BudgetLineDialogProps) {
  const l = lang(locale);
  const { tables } = useCostReferences(locale);
  const { organizations } = useOrganizationLibrary(locale);
  const usable = tables.filter((x) => x.table.currency === config.currency);
  const [draft, setDraft] = useState<BudgetLine>(line);
  const [amount, setAmount] = useState(isNew && line.amount === 0 ? "" : amountInput(line.amount, locale));
  const [quantity, setQuantity] = useState(decimalInput(line.quantity, locale));
  const [duration, setDuration] = useState(decimalInput(line.duration, locale));
  // A new line's duration is a default until the user types one: a row picked then gives its own.
  const [durationTyped, setDurationTyped] = useState(!isNew);
  const [tableId, setTableId] = useState(() => usable.find((x) => x.table.lineageId === line.source?.tableLineageId)?.table.id ?? (usable.length === 1 ? usable[0].table.id : ""));
  const [customShares, setCustomShares] = useState(line.organizations.some((o) => o.share !== undefined));
  const [shareTexts, setShareTexts] = useState<Record<number, ShareDraft>>({});
  const set = (patch: Partial<BudgetLine>) => setDraft((d) => ({ ...d, ...patch }));
  const cents = amount.trim() ? parseAmount(amount) : 0;
  const qty = quantity.trim() ? parseDecimal(quantity) : null;
  const periods = countsPeriods(draft.per) ? (duration.trim() ? parseDecimal(duration) : 0) : 1;
  const named = !!localizedText(draft.label, locale).trim();
  const costOk = cents !== null && qty !== null && periods !== null;
  const sharesInvalid = customShares && Object.values(shareTexts).some((s) => s.invalid);
  const ok = named && costOk && !sharesInvalid && sharesComplete(customShares ? draft.organizations : []);
  const preview = costOk ? lineTotal({ amount: cents ?? 0, quantity: qty ?? 0, duration: periods ?? 0, per: draft.per }) : null;
  const table = usable.find((x) => x.table.id === tableId)?.table;

  function pickRow(rowId: string) {
    const row = table?.rows.find((r) => r.id === rowId);
    if (!table || !row) return;
    const made = lineFromCostRow(row, table, draft.sectionId);
    setDraft((d) => ({ ...d, label: made.label, nature: made.nature, amount: made.amount, per: made.per, unit: made.unit, source: made.source }));
    setAmount(amountInput(made.amount, locale));
    if (!countsPeriods(made.per)) return;
    // A duration typed is kept, counted in the row's period where that is exact; else the row's.
    const typed = durationTyped && duration.trim() ? parseDecimal(duration) : null;
    const kept = typed !== null ? durationForPeriod({ per: draft.per, duration: typed }, row) : null;
    setDuration(decimalInput(kept && !kept.reset ? kept.duration : made.duration, locale));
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

  const general = (
    <>
      <div className="space-y-1.5">
        <FieldLabel label={t("sd.budget.section")} htmlFor="sd-budget-section" info={t("sd.budget.sectionInfo")} />
        <Select value={draft.sectionId} onValueChange={(v) => set({ sectionId: v })}>
          <SelectTrigger id="sd-budget-section" className="w-full">
            <SelectValue placeholder="—" />
          </SelectTrigger>
          <SelectContent>
            {flatSections(config.sections).map(({ section, depth }) => (
              <SelectItem key={section.id} value={section.id}>
                <span style={{ paddingLeft: depth * 14 }}>{localizedText(section.label, locale) || t("sd.budget.unnamedSection")}</span>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-1.5">
        <FieldLabel label={t("sd.cost.label")} htmlFor="sd-budget-label" required info={t("sd.labels.inPageLanguage")} />
        <Input id="sd-budget-label" data-autofocus value={draft.label[l] ?? ""} placeholder={localizedText(draft.label, l === "fr" ? "en" : "fr") || t("sd.cost.labelPlaceholder")} onChange={(e) => set({ label: withText(draft.label, l, e.target.value) })} />
      </div>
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
            onChange={(ids) => {
              setShareTexts({});
              set({
                organizations: ids.map((id) => {
                  const kept = draft.organizations.find((o) => o.lineageId === id);
                  const org = organizations.find((o) => o.lineageId === id);
                  return kept ?? { lineageId: id, name: org ? { ...org.name } : {} };
                }),
              });
            }}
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
                  <ShareInput
                    value={o.share}
                    draft={shareTexts[i]}
                    label={t("sd.budget.shareOf").replace("{name}", localizedText(o.name, locale))}
                    locale={locale}
                    onDraft={(d) => setShareTexts((s) => ({ ...s, [i]: d }))}
                    onChange={(share) => set({ organizations: draft.organizations.map((x, j) => (j === i ? { ...x, share } : x)) })}
                  />
                ) : (
                  <span className="text-xs text-muted-foreground tabular-nums">{formatRate(Math.round(10000 / draft.organizations.length), locale)}</span>
                )}
                <span className="w-28 text-right text-xs text-muted-foreground tabular-nums">{formatAmount(split[i] ?? 0, config.currency, locale)}</span>
              </div>
            ))}
            {sharesInvalid ? (
              <p className="text-xs text-destructive">{t("sd.budget.sharesInvalid")}</p>
            ) : (
              customShares && !sharesComplete(draft.organizations) && <p className="text-xs text-destructive">{t("sd.budget.sharesIncomplete")}</p>
            )}
          </div>
        )}
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="sd-budget-note">{t("sd.cost.note")}</Label>
        <Input id="sd-budget-note" value={draft.note ?? ""} onChange={(e) => set({ note: e.target.value || undefined })} />
      </div>
    </>
  );

  const cost = (
    <>
      {tables.length > 0 && (
        <div className="space-y-1.5">
          <FieldLabel label={t("sd.budget.fromCostTable")} info={t("sd.budget.fromCostTableInfo")} />
          <div className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-2">
            <Select value={tableId} onValueChange={setTableId}>
              <SelectTrigger aria-label={t("sd.budget.costTable")} className="w-full min-w-0">
                <SelectValue placeholder={t("sd.budget.costTable")} />
              </SelectTrigger>
              <SelectContent>
                {/* A table in another currency is listed, not offered: its amounts would be read in the budget's. The reason is in its text: never picked, it never shows in the trigger. */}
                {tables.map((x) =>
                  x.table.currency === config.currency ? (
                    <SelectItem key={x.table.id} value={x.table.id}>
                      {costTableName(x.table, locale)}
                    </SelectItem>
                  ) : (
                    <SelectItem key={x.table.id} value={x.table.id} disabled>
                      {costTableName(x.table, locale)} ({t("sd.budget.tableOtherCurrency").replace("{currency}", x.table.currency).replace("{budget}", config.currency)})
                    </SelectItem>
                  ),
                )}
              </SelectContent>
            </Select>
            <SearchSelect
              value={draft.source && draft.source.tableLineageId === table?.lineageId ? draft.source.rowId : ""}
              options={(table?.rows ?? []).map((r) => ({ value: r.id, label: localizedText(r.label, locale) || "—", hint: `${formatAmount(r.amount, table!.currency, locale)} / ${perText(r, t, locale)}` }))}
              onChange={pickRow}
              disabled={!table}
              placeholder={t("sd.budget.costRow")}
              searchLabel={t("sd.budget.searchRow")}
              noMatch={t("sd.budget.noRowMatch")}
            />
          </div>
        </div>
      )}
      <div className="space-y-1.5">
        <FieldLabel label={t("sd.cost.nature")} info={t("sd.cost.natureInfo")} />
        <NatureSwitch value={draft.nature} onChange={(nature) => set({ nature })} t={t} />
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="min-w-0 space-y-1.5">
          <Label htmlFor="sd-budget-amount" className="whitespace-nowrap">
            {t("sd.cost.amount")} ({config.currency})
          </Label>
          <Input id="sd-budget-amount" inputMode="decimal" className="text-right tabular-nums" value={amount} onChange={(e) => setAmount(e.target.value)} aria-invalid={cents === null || undefined} />
        </div>
        <div className="min-w-0 space-y-1.5">
          <Label htmlFor="sd-budget-per" className="whitespace-nowrap">{t("sd.cost.per")}</Label>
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
        <div className="min-w-0 space-y-1.5">
          <Label htmlFor="sd-budget-quantity" className="whitespace-nowrap">{t(draft.nature === "personnel" ? "sd.budget.fte" : "sd.budget.quantity")}</Label>
          <Input id="sd-budget-quantity" inputMode="decimal" className="text-right tabular-nums" value={quantity} onChange={(e) => setQuantity(e.target.value)} aria-invalid={qty === null || undefined} />
        </div>
        {countsPeriods(draft.per) && (
          <div className="min-w-0 space-y-1.5">
            <Label htmlFor="sd-budget-duration" className="whitespace-nowrap">{t(`sd.budget.durationIn.${draft.per}`)}</Label>
            <Input
              id="sd-budget-duration"
              inputMode="decimal"
              className="text-right tabular-nums"
              value={duration}
              onChange={(e) => {
                setDuration(e.target.value);
                setDurationTyped(true);
              }}
              aria-invalid={periods === null || undefined}
            />
          </div>
        )}
      </div>
      {draft.per === "unit" && (
        <div className="space-y-1.5">
          <Label htmlFor="sd-budget-unit">{t("sd.cost.unit")}</Label>
          <Input id="sd-budget-unit" value={draft.unit?.[l] ?? ""} placeholder={t("sd.cost.unitPlaceholder")} onChange={(e) => set({ unit: withText(draft.unit ?? {}, l, e.target.value) })} />
        </div>
      )}
    </>
  );

  return (
    <DialogShell open onOpenChange={(open) => !open && onClose()} kind="settings" className="sm:max-w-3xl" title={t(isNew ? "sd.budget.newLine" : "sd.budget.editLine")} onConfirm={save} confirmLabel={isNew ? t("sd.cost.create") : undefined} confirmDisabled={!ok}>
      <DialogTabs
        tabs={[
          { value: "general", label: t("sd.budget.tabGeneral"), icon: <FileText size={14} />, content: general, incomplete: !named || sharesInvalid },
          { value: "cost", label: t("sd.budget.tabCost"), icon: <Banknote size={14} />, content: cost, incomplete: !costOk },
        ]}
      />
      <p className="border-t pt-3 text-sm text-muted-foreground" data-testid="budget-line-preview">
        {withAmount(t("sd.budget.lineTotalAmount"), <strong className="text-foreground tabular-nums">{preview === null ? "—" : formatAmount(preview, config.currency, locale)}</strong>)}
      </p>
    </DialogShell>
  );
}

/**
 * An organisation's share, typed as a percentage: kept in the line as it is typed; a text that is
 * not a percentage stays shown, marked invalid, and holds the dialog's *Save* (`draft.invalid`)
 * rather than leaving the share of before in place.
 */
function ShareInput({ value, draft, onChange, onDraft, label, locale }: { value: number | undefined; draft: ShareDraft | undefined; onChange: (bp: number | undefined) => void; onDraft: (d: ShareDraft) => void; label: string; locale: string }) {
  const text = draft?.text ?? rateInput(value, locale);
  return (
    <span className="flex items-center gap-1">
      <Input
        value={text}
        aria-label={label}
        aria-invalid={draft?.invalid || undefined}
        inputMode="decimal"
        className="h-7 w-16 text-right tabular-nums"
        onChange={(e) => {
          const bp = e.target.value.trim() ? parseRate(e.target.value) : undefined;
          onDraft({ text: e.target.value, invalid: bp === null });
          if (bp !== null) onChange(bp);
        }}
      />
      <span className="text-xs text-muted-foreground">%</span>
    </span>
  );
}
