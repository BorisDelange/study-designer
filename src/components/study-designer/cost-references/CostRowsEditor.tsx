import { useId, useState, type ReactNode } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { generateId } from "@/lib/study-designer/defaults";
import {
  COST_KINDS,
  formatAmount,
  sectionInUse,
  type CostKind,
  loadedMonthlyCost,
  monthlyGross,
  type CostSource,
  type CostTable,
  type EmployerRate,
  type RateRow,
  type SalaryGrid,
  type SalaryRow,
  type UnitCostRow,
} from "@/lib/study-designer/cost-references";
import { localizedText } from "@/lib/study-designer/protocol-template";
import { cn } from "@/lib/utils";
import { FieldLabel } from "../ui/FormField";
import { useConfirmDelete } from "../ui/useConfirmDelete";
import { AmountInput, IntegerInput, LocalizedInput, RateInput, TextInput } from "./cost-inputs";
import { COST_KIND_LOOK } from "./cost-kinds";

type T = (key: string) => string;

interface EditorProps {
  table: CostTable;
  onChange: (table: CostTable) => void;
  t: T;
  locale: string;
}

const lang = (locale: string): "fr" | "en" => (locale === "en" ? "en" : "fr");
const cell = "px-1 py-1 align-middle";
const head = "px-1 pb-1 text-left text-xs font-medium text-muted-foreground";

/**
 * The rows of a table, edited in place, one section per kind: the salary grid, unit costs,
 * rates. A section shows once it holds something, or once added here; the kinds not shown yet
 * are offered below (as cards with what each holds, while the table is empty).
 */
export default function CostRowsEditor(props: EditorProps) {
  const { table, onChange, t } = props;
  // Added during this visit: kept on screen even once its last row is deleted.
  const [opened, setOpened] = useState<ReadonlySet<CostKind>>(() => new Set());
  const shown = COST_KINDS.filter((k) => opened.has(k) || sectionInUse(table, k));
  const missing = COST_KINDS.filter((k) => !shown.includes(k));
  const add = (kind: CostKind) => {
    setOpened((prev) => new Set(prev).add(kind));
    onChange(withNewRow(table, kind));
  };
  return (
    <div className="space-y-8">
      {shown.map((kind) => (
        <Section key={kind} kind={kind} t={t} aside={kind === "unit" ? <VatToggle {...props} /> : undefined}>
          {kind === "salary" ? <SalaryEditor {...props} /> : kind === "unit" ? <UnitsEditor {...props} /> : <RatesEditor {...props} />}
        </Section>
      ))}
      <AddSections kinds={missing} large={shown.length === 0} onAdd={add} t={t} />
    </div>
  );
}

/** The table with a new row of a kind: a salary row continues the last one (same profile and grade, the next step). */
export function withNewRow(table: CostTable, kind: CostKind): CostTable {
  if (kind === "salary") {
    const grid = table.salary;
    const last = grid.rows[grid.rows.length - 1];
    const step = last?.step && /^\d+$/.test(last.step) ? String(Number(last.step) + 1) : undefined;
    const row: SalaryRow = { id: generateId(), profile: last ? { ...last.profile } : {}, ...(last?.grade ? { grade: last.grade } : {}), ...(step ? { step } : {}) };
    return { ...table, salary: { ...grid, rows: [...grid.rows, row] } };
  }
  if (kind === "unit") {
    const category = table.units.at(-1)?.category;
    return { ...table, units: [...table.units, { id: generateId(), item: {}, unit: {}, cost: 0, ...(category ? { category } : {}) }] };
  }
  return { ...table, rates: [...table.rates, { id: generateId(), label: {}, rate: 0, appliesTo: {} }] };
}

function Section({ kind, t, aside, children }: { kind: CostKind; t: T; aside?: ReactNode; children: ReactNode }) {
  const look = COST_KIND_LOOK[kind];
  const Icon = look.icon;
  const id = useId();
  return (
    <section aria-labelledby={id} className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id={id} className="flex items-center gap-2 text-sm font-semibold">
          <span className={cn("flex size-7 items-center justify-center rounded-md", look.tint)}>
            <Icon size={15} />
          </span>
          {t(look.label)}
        </h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

/** The kinds of rows not in the table yet: cards saying what each holds while the table is empty, else small buttons. */
function AddSections({ kinds, large, onAdd, t }: { kinds: CostKind[]; large: boolean; onAdd: (kind: CostKind) => void; t: T }) {
  if (!kinds.length) return null;
  if (large)
    return (
      <div className="space-y-3">
        <p className="text-sm text-muted-foreground">{t("sd.cost.noRows")}</p>
        <div className="grid gap-2 md:grid-cols-3">
          {kinds.map((k) => {
            const look = COST_KIND_LOOK[k];
            const Icon = look.icon;
            return (
              <button key={k} type="button" onClick={() => onAdd(k)} className="flex items-start gap-3 rounded-lg border border-dashed p-3 text-left transition-colors hover:bg-accent">
                <span className={cn("flex size-8 shrink-0 items-center justify-center rounded-md", look.tint)}>
                  <Icon size={16} />
                </span>
                <span>
                  <span className="block text-sm font-medium">{t(look.label)}</span>
                  <span className="block text-xs text-muted-foreground">{t(look.desc)}</span>
                </span>
              </button>
            );
          })}
        </div>
      </div>
    );
  return (
    <div className="flex flex-wrap items-center gap-2 border-t pt-4">
      <span className="text-xs text-muted-foreground">{t("sd.cost.addSection")}</span>
      {kinds.map((k) => (
        <Button key={k} variant="outline" size="sm" className="gap-1.5" onClick={() => onAdd(k)}>
          <Plus size={14} />
          {t(COST_KIND_LOOK[k].label)}
        </Button>
      ))}
    </div>
  );
}

/** Whether the unit costs include VAT. */
function VatToggle({ table, onChange, t }: EditorProps) {
  const id = useId();
  return (
    <label htmlFor={id} className="flex items-center gap-2 text-sm">
      <Checkbox id={id} checked={!!table.vatIncluded} onCheckedChange={(v) => onChange({ ...table, vatIncluded: v === true ? true : undefined })} />
      {t("sd.cost.vatIncluded")}
    </label>
  );
}

/** The source a row cites, among the table's. */
function SourceSelect({ sources, value, onChange, t }: { sources: CostSource[]; value: string | undefined; onChange: (id: string | undefined) => void; t: T }) {
  return (
    <select
      value={value ?? ""}
      onChange={(e) => onChange(e.target.value || undefined)}
      aria-label={t("sd.cost.source")}
      className="h-8 w-full min-w-24 rounded-md border bg-transparent px-2 text-xs"
    >
      <option value="">—</option>
      {sources.map((s) => (
        <option key={s.id} value={s.id}>
          {s.title}
        </option>
      ))}
    </select>
  );
}

/** Deletes a row: at once when it is empty, else after asking. */
function useRowDelete(t: T) {
  const { confirmDelete, dialog } = useConfirmDelete(t);
  return {
    dialog,
    remove: (name: string, written: boolean, run: () => void) => (written ? confirmDelete(name, run) : run()),
  };
}

function RowsTable({ header, children, empty, onAdd, addLabel }: { header: ReactNode; children: ReactNode; empty: boolean; onAdd: () => void; addLabel: string }) {
  return (
    <div className="space-y-2">
      <div className="overflow-x-auto rounded-lg border p-2">
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr>{header}</tr>
          </thead>
          <tbody>{children}</tbody>
        </table>
        {empty && <p className="px-1 py-3 text-sm text-muted-foreground">—</p>}
      </div>
      <Button variant="outline" size="sm" className="gap-1.5" onClick={onAdd}>
        <Plus size={14} />
        {addLabel}
      </Button>
    </div>
  );
}

function DeleteButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <Button variant="ghost" size="icon-sm" className="text-muted-foreground hover:text-destructive" aria-label={label} title={label} onClick={onClick}>
      <Trash2 size={14} />
    </Button>
  );
}

// ── Salary grid ──

function SalaryEditor({ table, onChange, t, locale }: EditorProps) {
  const grid = table.salary;
  const l = lang(locale);
  const { remove, dialog } = useRowDelete(t);
  const set = (patch: Partial<SalaryGrid>) => onChange({ ...table, salary: { ...grid, ...patch } });
  const setRow = (id: string, patch: Partial<SalaryRow>) => set({ rows: grid.rows.map((r) => (r.id === id ? { ...r, ...patch } : r)) });
  const setRate = (id: string, patch: Partial<EmployerRate>) => set({ rates: grid.rates.map((r) => (r.id === id ? { ...r, ...patch } : r)) });
  const money = (cents: number) => formatAmount(cents, table.currency, locale);

  const periodId = useId();

  const rowName = (r: SalaryRow) => [localizedText(r.profile, locale), r.grade, r.step].filter(Boolean).join(" · ");

  return (
    <div className="space-y-6">
      {dialog}
      <section aria-label={t("sd.cost.gridSettings")} className="grid gap-4 rounded-lg border p-4 md:grid-cols-[minmax(0,14rem)_minmax(0,16rem)_1fr]">
        <div className="space-y-1.5">
          <FieldLabel label={t("sd.cost.period")} htmlFor={periodId} info={t("sd.cost.periodInfo")} />
          <select id={periodId} value={grid.period} onChange={(e) => set({ period: e.target.value === "year" ? "year" : "month" })} className="h-9 w-full rounded-md border bg-transparent px-2 text-sm">
            <option value="month">{t("sd.cost.periodMonth")}</option>
            <option value="year">{t("sd.cost.periodYear")}</option>
          </select>
        </div>
        <div className="space-y-1.5">
          <FieldLabel label={t("sd.cost.index100")} info={t("sd.cost.index100Info")} />
          <AmountInput value={grid.index100Value} onChange={(v) => set({ index100Value: v })} locale={locale} ariaLabel={t("sd.cost.index100")} className="h-9" />
        </div>
        <div className="space-y-1.5">
          <FieldLabel label={t("sd.cost.employerRates")} info={t("sd.cost.employerRatesInfo")} />
          <ul className="space-y-1.5">
            {grid.rates.map((r, i) => (
              <li key={r.id} className="flex items-center gap-2">
                <LocalizedInput value={r.label} onChange={(label) => setRate(r.id, { label })} lang={l} ariaLabel={t("sd.cost.statusN").replace("{n}", String(i + 1))} placeholder={t("sd.cost.statusPlaceholder")} />
                <RateInput value={r.rate} onChange={(rate) => setRate(r.id, { rate: rate ?? 0 })} locale={locale} ariaLabel={t("sd.cost.statusRateN").replace("{n}", String(i + 1))} className="w-24 shrink-0" />
                <DeleteButton
                  label={t("sd.cost.removeStatus")}
                  onClick={() => remove(localizedText(r.label, locale), !!localizedText(r.label, locale) || r.rate !== 0, () => set({ rates: grid.rates.filter((x) => x.id !== r.id) }))}
                />
              </li>
            ))}
          </ul>
          <Button variant="outline" size="sm" className="gap-1.5" onClick={() => set({ rates: [...grid.rates, { id: generateId(), label: {}, rate: 0 }] })}>
            <Plus size={14} />
            {t("sd.cost.addStatus")}
          </Button>
        </div>
      </section>

      <RowsTable
        empty={grid.rows.length === 0}
        onAdd={() => onChange(withNewRow(table, "salary"))}
        addLabel={t("sd.cost.addRow")}
        header={
          <>
            <th className={cn(head, "min-w-44")}>{t("sd.cost.profile")}</th>
            <th className={cn(head, "min-w-28")}>{t("sd.cost.grade")}</th>
            <th className={cn(head, "w-20")}>{t("sd.cost.step")}</th>
            <th className={cn(head, "w-24 text-right")}>{t("sd.cost.index")}</th>
            <th className={cn(head, "w-32 text-right")}>{t(grid.period === "year" ? "sd.cost.grossYear" : "sd.cost.grossMonth")}</th>
            {grid.rates.map((r) => (
              <th key={r.id} className={cn(head, "w-32 text-right")}>
                {t("sd.cost.loaded").replace("{status}", localizedText(r.label, locale) || "—")}
              </th>
            ))}
            {table.sources.length > 0 && <th className={cn(head, "w-36")}>{t("sd.cost.source")}</th>}
            <th className="w-9" />
          </>
        }
      >
        {grid.rows.map((r, i) => {
          const gross = monthlyGross(r, grid);
          const fromIndex = r.index !== undefined && grid.index100Value !== undefined;
          const n = String(i + 1);
          return (
            <tr key={r.id} className="border-t first:border-t-0">
              <td className={cell}>
                <LocalizedInput value={r.profile} onChange={(profile) => setRow(r.id, { profile })} lang={l} ariaLabel={t("sd.cost.profileN").replace("{n}", n)} />
              </td>
              <td className={cell}>
                <TextInput value={r.grade} onChange={(grade) => setRow(r.id, { grade })} ariaLabel={t("sd.cost.gradeN").replace("{n}", n)} />
              </td>
              <td className={cell}>
                <TextInput value={r.step} onChange={(step) => setRow(r.id, { step })} ariaLabel={t("sd.cost.stepN").replace("{n}", n)} />
              </td>
              <td className={cell}>
                <IntegerInput value={r.index} onChange={(index) => setRow(r.id, { index })} ariaLabel={t("sd.cost.indexN").replace("{n}", n)} />
              </td>
              <td className={cn(cell, "text-right tabular-nums")}>
                {fromIndex ? (
                  <span title={t("sd.cost.fromIndex")} data-testid="computed-gross">
                    {money(grid.period === "year" ? (gross ?? 0) * 12 : (gross ?? 0))}
                  </span>
                ) : (
                  <AmountInput value={r.gross} onChange={(v) => setRow(r.id, { gross: v })} locale={locale} ariaLabel={t("sd.cost.grossN").replace("{n}", n)} />
                )}
              </td>
              {grid.rates.map((rate) => (
                <td key={rate.id} className={cn(cell, "text-right tabular-nums text-muted-foreground")} data-testid="loaded-cost">
                  {gross === null ? "—" : money(loadedMonthlyCost(gross, rate.rate))}
                </td>
              ))}
              {table.sources.length > 0 && (
                <td className={cell}>
                  <SourceSelect sources={table.sources} value={r.sourceId} onChange={(sourceId) => setRow(r.id, { sourceId })} t={t} />
                </td>
              )}
              <td className={cell}>
                <DeleteButton
                  label={t("sd.cost.removeRowN").replace("{n}", n)}
                  onClick={() => remove(rowName(r), !!rowName(r) || r.index !== undefined || r.gross !== undefined, () => set({ rows: grid.rows.filter((x) => x.id !== r.id) }))}
                />
              </td>
            </tr>
          );
        })}
      </RowsTable>
      {grid.rates.length > 0 && <p className="text-xs text-muted-foreground">{t("sd.cost.loadedInfo")}</p>}
    </div>
  );
}

// ── Unit costs ──

function UnitsEditor({ table, onChange, t, locale }: EditorProps) {
  const rows = table.units;
  const l = lang(locale);
  const { remove, dialog } = useRowDelete(t);
  const set = (units: UnitCostRow[]) => onChange({ ...table, units });
  const setRow = (id: string, patch: Partial<UnitCostRow>) => set(rows.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  return (
    <>
      {dialog}
      <RowsTable
        empty={rows.length === 0}
        onAdd={() => onChange(withNewRow(table, "unit"))}
        addLabel={t("sd.cost.addRow")}
        header={
          <>
            <th className={cn(head, "min-w-48")}>{t("sd.cost.item")}</th>
            <th className={cn(head, "min-w-32")}>{t("sd.cost.category")}</th>
            <th className={cn(head, "min-w-28")}>{t("sd.cost.unit")}</th>
            <th className={cn(head, "w-32 text-right")}>{t(table.vatIncluded ? "sd.cost.unitCostTtc" : "sd.cost.unitCost")}</th>
            {table.sources.length > 0 && <th className={cn(head, "w-36")}>{t("sd.cost.source")}</th>}
            <th className={cn(head, "min-w-32")}>{t("sd.cost.note")}</th>
            <th className="w-9" />
          </>
        }
      >
        {rows.map((r, i) => {
          const n = String(i + 1);
          const name = localizedText(r.item, locale);
          return (
            <tr key={r.id} className="border-t first:border-t-0">
              <td className={cell}>
                <LocalizedInput value={r.item} onChange={(item) => setRow(r.id, { item })} lang={l} ariaLabel={t("sd.cost.itemN").replace("{n}", n)} />
              </td>
              <td className={cell}>
                <TextInput value={r.category} onChange={(category) => setRow(r.id, { category })} ariaLabel={t("sd.cost.categoryN").replace("{n}", n)} />
              </td>
              <td className={cell}>
                <LocalizedInput value={r.unit} onChange={(unit) => setRow(r.id, { unit })} lang={l} ariaLabel={t("sd.cost.unitN").replace("{n}", n)} placeholder={t("sd.cost.unitPlaceholder")} />
              </td>
              <td className={cell}>
                <AmountInput value={r.cost} onChange={(cost) => setRow(r.id, { cost: cost ?? 0 })} locale={locale} ariaLabel={t("sd.cost.costN").replace("{n}", n)} />
              </td>
              {table.sources.length > 0 && (
                <td className={cell}>
                  <SourceSelect sources={table.sources} value={r.sourceId} onChange={(sourceId) => setRow(r.id, { sourceId })} t={t} />
                </td>
              )}
              <td className={cell}>
                <TextInput value={r.note} onChange={(note) => setRow(r.id, { note })} ariaLabel={t("sd.cost.noteN").replace("{n}", n)} />
              </td>
              <td className={cell}>
                <DeleteButton label={t("sd.cost.removeRowN").replace("{n}", n)} onClick={() => remove(name, !!name || r.cost !== 0, () => set(rows.filter((x) => x.id !== r.id)))} />
              </td>
            </tr>
          );
        })}
      </RowsTable>
    </>
  );
}

// ── Rates ──

function RatesEditor({ table, onChange, t, locale }: EditorProps) {
  const rows = table.rates;
  const l = lang(locale);
  const { remove, dialog } = useRowDelete(t);
  const set = (rates: RateRow[]) => onChange({ ...table, rates });
  const setRow = (id: string, patch: Partial<RateRow>) => set(rows.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  return (
    <>
      {dialog}
      <RowsTable
        empty={rows.length === 0}
        onAdd={() => onChange(withNewRow(table, "rate"))}
        addLabel={t("sd.cost.addRow")}
        header={
          <>
            <th className={cn(head, "min-w-48")}>{t("sd.cost.rule")}</th>
            <th className={cn(head, "w-28 text-right")}>{t("sd.cost.rate")}</th>
            <th className={cn(head, "min-w-48")}>{t("sd.cost.appliesTo")}</th>
            {table.sources.length > 0 && <th className={cn(head, "w-36")}>{t("sd.cost.source")}</th>}
            <th className={cn(head, "min-w-32")}>{t("sd.cost.note")}</th>
            <th className="w-9" />
          </>
        }
      >
        {rows.map((r, i) => {
          const n = String(i + 1);
          const name = localizedText(r.label, locale);
          return (
            <tr key={r.id} className="border-t first:border-t-0">
              <td className={cell}>
                <LocalizedInput value={r.label} onChange={(label) => setRow(r.id, { label })} lang={l} ariaLabel={t("sd.cost.ruleN").replace("{n}", n)} />
              </td>
              <td className={cell}>
                <RateInput value={r.rate} onChange={(rate) => setRow(r.id, { rate: rate ?? 0 })} locale={locale} ariaLabel={t("sd.cost.rateRowN").replace("{n}", n)} />
              </td>
              <td className={cell}>
                <LocalizedInput value={r.appliesTo} onChange={(appliesTo) => setRow(r.id, { appliesTo })} lang={l} ariaLabel={t("sd.cost.appliesToN").replace("{n}", n)} placeholder={t("sd.cost.appliesToPlaceholder")} />
              </td>
              {table.sources.length > 0 && (
                <td className={cell}>
                  <SourceSelect sources={table.sources} value={r.sourceId} onChange={(sourceId) => setRow(r.id, { sourceId })} t={t} />
                </td>
              )}
              <td className={cell}>
                <TextInput value={r.note} onChange={(note) => setRow(r.id, { note })} ariaLabel={t("sd.cost.noteN").replace("{n}", n)} />
              </td>
              <td className={cell}>
                <DeleteButton label={t("sd.cost.removeRowN").replace("{n}", n)} onClick={() => remove(name, !!name || r.rate !== 0, () => set(rows.filter((x) => x.id !== r.id)))} />
              </td>
            </tr>
          );
        })}
      </RowsTable>
    </>
  );
}
