import { useEffect, useMemo, useState } from "react";
import { Check, ListChecks, Package, Pencil, Plus, SquareX, Trash2, UserRound } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { DialogShell } from "@/components/ui/dialog-shell";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { TruncatedText } from "@/components/ui/truncated-text";
import { useColumnVisibility } from "@/hooks/use-column-visibility";
import {
  COST_NATURES,
  COST_PERIODS,
  amountInput,
  formatAmount,
  newCostRow,
  parseAmount,
  type CostNature,
  type CostPeriod,
  type CostRow,
  type CostTable,
} from "@/lib/study-designer/cost-references";
import { localizedText } from "@/lib/study-designer/protocol-template";
import { withText } from "@/lib/study-designer/template-edit";
import { cn } from "@/lib/utils";
import { FieldLabel } from "../ui/FormField";
import ConfirmDialog from "../ui/ConfirmDialog";
import { tableLabels } from "../ui/table-labels";

type T = (key: string) => string;

interface EditorProps {
  table: CostTable;
  onChange: (table: CostTable) => void;
  t: T;
  locale: string;
}

const lang = (locale: string): "fr" | "en" => (locale === "en" ? "en" : "fr");
const NONE = "__none";

/** What an amount is per, in words: "month", "patient" (a unit named), "flat (once)". */
export function perText(row: Pick<CostRow, "per" | "unit">, t: T, locale: string): string {
  if (row.per === "unit") return localizedText(row.unit, locale) || t("sd.cost.per.unit");
  return t(`sd.cost.per.${row.per}`);
}

/** A row's nature, a segmented switch the field's width (as the sidebar's Simple / Advanced): one of two, at a glance. */
export function NatureSwitch({ value, onChange, t }: { value: CostNature; onChange: (n: CostNature) => void; t: T }) {
  return (
    <div role="radiogroup" aria-label={t("sd.cost.nature")} className="flex w-full rounded-md bg-muted/60 p-0.5">
      {COST_NATURES.map((n) => {
        const Icon = n === "personnel" ? UserRound : Package;
        return (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={value === n}
            onClick={() => onChange(n)}
            className={cn("inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded px-3 py-1.5 text-xs font-medium transition-colors", value === n ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground")}
          >
            <Icon size={13} />
            {t(`sd.cost.nature.${n}`)}
          </button>
        );
      })}
    </div>
  );
}

const NATURE_TINT: Record<CostNature, string> = {
  personnel: "border-emerald-500/40 text-emerald-700 dark:text-emerald-400",
  other: "border-sky-500/40 text-sky-700 dark:text-sky-400",
};

/**
 * A table's rows, as Linkr's tables: one shape for every row (what it is, its nature, its
 * amount, what the amount is per, its source, a note), sorted and filtered in the header, columns
 * shown or hidden, several picked to delete at once. A row is added and edited in a dialog.
 */
export default function CostRowsEditor({ table, onChange, t, locale }: EditorProps) {
  const [visibility, setVisibility] = useColumnVisibility("linkr-sd-cost-rows-columns", {});
  const [editing, setEditing] = useState<CostRow | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [toDelete, setToDelete] = useState<CostRow[] | null>(null);
  const [selected, setSelected] = useState<Set<string> | null>(null);
  const picking = selected !== null;
  const sourceTitle = (id: string | undefined) => table.sources.find((s) => s.id === id)?.title ?? "";

  function edit(row: CostRow) {
    setIsNew(false);
    setEditing(row);
  }

  function add() {
    setIsNew(true);
    setEditing(newCostRow(table));
  }

  function save(row: CostRow) {
    onChange({ ...table, rows: isNew ? [...table.rows, row] : table.rows.map((r) => (r.id === row.id ? row : r)) });
  }

  const columns = useMemo<DataTableColumn<CostRow>[]>(() => {
    const name = (r: CostRow) => localizedText(r.label, locale) || "—";
    const cols: DataTableColumn<CostRow>[] = [
      { id: "label", header: t("sd.cost.label"), accessor: (r) => localizedText(r.label, locale), filter: true, sortable: true, cell: (r) => <TruncatedText text={name(r)} className="font-medium" /> },
      {
        id: "nature",
        header: t("sd.cost.nature"),
        accessor: (r) => t(`sd.cost.nature.${r.nature}`),
        filter: "select",
        sortable: true,
        width: 130,
        cell: (r) => (
          <Badge variant="outline" className={cn("whitespace-nowrap", NATURE_TINT[r.nature])}>
            {t(`sd.cost.nature.${r.nature}`)}
          </Badge>
        ),
      },
      { id: "amount", header: t(table.vatIncluded ? "sd.cost.amountTtc" : "sd.cost.amount"), accessor: (r) => r.amount, sortable: true, align: "right", width: 140, cell: (r) => <span className="tabular-nums">{formatAmount(r.amount, table.currency, locale)}</span> },
      { id: "per", header: t("sd.cost.per"), accessor: (r) => perText(r, t, locale), filter: "select", sortable: true, width: 140 },
    ];
    if (table.sources.length > 0) cols.push({ id: "source", header: t("sd.cost.source"), accessor: (r) => sourceTitle(r.sourceId), filter: "select", width: 180, cell: (r) => <TruncatedText text={sourceTitle(r.sourceId)} className="text-muted-foreground" /> });
    cols.push({ id: "note", header: t("sd.cost.note"), accessor: (r) => r.note ?? "", filter: true, cell: (r) => <TruncatedText text={r.note ?? ""} className="text-muted-foreground" /> });
    if (!picking) {
      cols.push({
        id: "_actions",
        header: "",
        width: 64,
        align: "right",
        cell: (r) => (
          <div className="flex items-center justify-end gap-0.5">
            <Button variant="ghost" size="icon-xs" aria-label={t("sd.cost.editRowNamed").replace("{name}", name(r))} className="text-muted-foreground hover:text-foreground" onClick={(e) => { e.stopPropagation(); edit(r); }}>
              <Pencil />
            </Button>
            <Button variant="ghost" size="icon-xs" aria-label={t("sd.cost.removeRowNamed").replace("{name}", name(r))} className="text-muted-foreground hover:text-destructive" onClick={(e) => { e.stopPropagation(); setToDelete([r]); }}>
              <Trash2 />
            </Button>
          </div>
        ),
      });
    }
    return cols;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [table, picking, t, locale]);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <label className="flex cursor-pointer items-center gap-2 text-xs text-muted-foreground">
          <Checkbox checked={!!table.vatIncluded} onCheckedChange={(v) => onChange({ ...table, vatIncluded: v === true || undefined })} />
          {t("sd.cost.vatIncluded")}
        </label>
        {picking && (
          <>
            <Button variant="outline" size="sm-tight" className="ml-auto" onClick={() => setSelected(new Set())} disabled={selected.size === 0}>
              <SquareX size={12} />
              {t("sd.conceptSets.deselectAll")}
            </Button>
            <Button variant="destructive" size="sm-tight" disabled={selected.size === 0} onClick={() => setToDelete(table.rows.filter((r) => selected.has(r.id)))}>
              <Trash2 size={12} />
              {t("sd.cost.deleteSelected").replace("{count}", String(selected.size))}
            </Button>
          </>
        )}
        {table.rows.length > 0 && (
          <Button variant="outline" size="sm" className={cn(!picking && "ml-auto")} onClick={() => setSelected(picking ? null : new Set())}>
            {picking ? <Check size={14} /> : <ListChecks size={14} />}
            {t(picking ? "sd.conceptSets.exitSelection" : "sd.conceptSets.select")}
          </Button>
        )}
        {!picking && (
          <Button size="sm" className={cn(table.rows.length === 0 && "ml-auto")} onClick={add}>
            <Plus size={14} />
            {t("sd.cost.addRow")}
          </Button>
        )}
      </div>
      <DataTable
        data={table.rows}
        columns={columns}
        rowKey={(r) => r.id}
        columnVisibility={visibility}
        onColumnVisibilityChange={setVisibility}
        emptyMessage={t("sd.cost.noRows")}
        labels={tableLabels(t)}
        onRowClick={picking ? undefined : edit}
        reorder={{
          onMove: (id, over) => {
            const rows = [...table.rows];
            const i = rows.findIndex((r) => r.id === id);
            const j = rows.findIndex((r) => r.id === over);
            if (i < 0 || j < 0) return;
            rows.splice(j, 0, ...rows.splice(i, 1));
            onChange({ ...table, rows });
          },
          handleLabel: (r) => t("sd.table.moveRow").replace("{name}", localizedText(r.label, locale) || "—"),
          pausedHint: t("sd.table.movePaused"),
        }}
        selection={
          picking
            ? {
                selected,
                onChange: (next) => setSelected(new Set([...next].map(String))),
                allLabel: t("sd.conceptSets.selectAll"),
                rowLabel: (r) => t("sd.cost.selectRow").replace("{name}", localizedText(r.label, locale) || "—"),
              }
            : undefined
        }
      />

      <CostRowDialog row={editing} isNew={isNew} table={table} onClose={() => setEditing(null)} onSave={save} t={t} locale={locale} />
      <ConfirmDialog
        open={toDelete !== null}
        onClose={() => setToDelete(null)}
        onConfirm={() => {
          const ids = new Set(toDelete?.map((r) => r.id));
          onChange({ ...table, rows: table.rows.filter((r) => !ids.has(r.id)) });
          if (selected) setSelected(new Set());
          setToDelete(null);
        }}
        title={toDelete && toDelete.length > 1 ? t("sd.cost.deleteRowsTitle").replace("{count}", String(toDelete.length)) : t("sd.cost.deleteRowTitle")}
        message={toDelete && toDelete.length === 1 && localizedText(toDelete[0].label, locale) ? `« ${localizedText(toDelete[0].label, locale)} »` : t("sd.cost.deleteRowDesc")}
        confirmLabel={t("sd.dialog.confirmDelete")}
        cancelLabel={t("sd.dialog.cancel")}
        variant="destructive"
      />
    </div>
  );
}

/**
 * A row, added or edited: what it is and its unit in the page's language (the other language
 * kept), its nature, its amount and what it is per, its source and a note. Saved on *Save*.
 */
function CostRowDialog({ row, isNew, table, onClose, onSave, t, locale }: { row: CostRow | null; isNew: boolean; table: CostTable; onClose: () => void; onSave: (row: CostRow) => void; t: T; locale: string }) {
  const l = lang(locale);
  const [draft, setDraft] = useState<CostRow | null>(row);
  const [amount, setAmount] = useState("");
  useEffect(() => {
    setDraft(row);
    setAmount(row && !(isNew && row.amount === 0) ? amountInput(row.amount, locale) : "");
  }, [row, isNew, locale]);

  if (!draft) return null;
  const set = (patch: Partial<CostRow>) => setDraft((d) => (d ? { ...d, ...patch } : d));
  const cents = amount.trim() ? parseAmount(amount) : 0;
  const named = !!localizedText(draft.label, locale).trim();
  const ok = named && cents !== null && cents >= 0;

  function save() {
    if (!draft || !ok) return;
    const { unit: _u, ...rest } = draft;
    const unit = draft.per === "unit" && localizedText(draft.unit, locale).trim() ? { unit: draft.unit } : {};
    onSave({ ...rest, ...unit, amount: cents ?? 0 });
    onClose();
  }

  const otherLabel = localizedText(draft.label, l === "fr" ? "en" : "fr");
  return (
    <DialogShell open onOpenChange={(open) => !open && onClose()} kind="form" title={t(isNew ? "sd.cost.newRow" : "sd.cost.editRow")} onConfirm={save} confirmLabel={isNew ? t("sd.cost.create") : undefined} confirmDisabled={!ok}>
      <div className="space-y-1.5">
        <FieldLabel label={t("sd.cost.label")} htmlFor="sd-cost-row-label" required info={t("sd.labels.inPageLanguage")} />
        <Input id="sd-cost-row-label" data-autofocus value={draft.label[l] ?? ""} placeholder={(draft.label[l] ? "" : otherLabel) || t("sd.cost.labelPlaceholder")} onChange={(e) => set({ label: withText(draft.label, l, e.target.value) })} />
      </div>
      <div className="space-y-1.5">
        <FieldLabel label={t("sd.cost.nature")} info={t("sd.cost.natureInfo")} />
        <NatureSwitch value={draft.nature} onChange={(nature) => set({ nature })} t={t} />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label htmlFor="sd-cost-row-amount">
            {t(table.vatIncluded ? "sd.cost.amountTtc" : "sd.cost.amount")} ({table.currency})
          </Label>
          <Input id="sd-cost-row-amount" inputMode="decimal" className="text-right tabular-nums" value={amount} onChange={(e) => setAmount(e.target.value)} aria-invalid={cents === null || undefined} />
          {cents === null && <p className="text-xs text-destructive">{t("sd.cost.amountInvalid")}</p>}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="sd-cost-row-per">{t("sd.cost.per")}</Label>
          <Select value={draft.per} onValueChange={(v) => set({ per: v as CostPeriod })}>
            <SelectTrigger id="sd-cost-row-per" className="w-full">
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
      </div>
      {draft.per === "unit" && (
        <div className="space-y-1.5">
          <FieldLabel label={t("sd.cost.unit")} htmlFor="sd-cost-row-unit" info={t("sd.labels.inPageLanguage")} />
          <Input id="sd-cost-row-unit" value={draft.unit?.[l] ?? ""} placeholder={t("sd.cost.unitPlaceholder")} onChange={(e) => set({ unit: withText(draft.unit ?? {}, l, e.target.value) })} />
        </div>
      )}
      {table.sources.length > 0 && (
        <div className="space-y-1.5">
          <Label htmlFor="sd-cost-row-source">{t("sd.cost.source")}</Label>
          <Select value={draft.sourceId ?? NONE} onValueChange={(v) => set({ sourceId: v === NONE ? undefined : v })}>
            <SelectTrigger id="sd-cost-row-source" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={NONE}>—</SelectItem>
              {table.sources.map((s, i) => (
                <SelectItem key={s.id} value={s.id}>
                  {s.title || `${t("sd.cost.source")} ${i + 1}`}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}
      <div className="space-y-1.5">
        <Label htmlFor="sd-cost-row-note">{t("sd.cost.note")}</Label>
        <Input id="sd-cost-row-note" value={draft.note ?? ""} onChange={(e) => set({ note: e.target.value || undefined })} />
      </div>
    </DialogShell>
  );
}
