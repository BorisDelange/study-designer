import { useEffect, useMemo, useState, type ReactNode } from "react";
import { AlertTriangle, Banknote, CornerDownRight, FileText, Gauge, GripVertical, MoreHorizontal, Package, Pencil, Plus, RefreshCw, Trash2, UserRound } from "lucide-react";
import { DndContext, closestCenter, KeyboardSensor, PointerSensor, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { restrictToVerticalAxis } from "@dnd-kit/modifiers";
import { SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { DialogShell } from "@/components/ui/dialog-shell";
import { DialogTabs } from "@/components/ui/entity-dialog-tabs";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { MultiSelectFilter } from "@/components/ui/multi-select-filter";
import { SearchSelect } from "@/components/ui/search-select";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { TruncatedText } from "@/components/ui/truncated-text";
import { useColumnVisibility } from "@/hooks/use-column-visibility";
import { useCostReferences } from "@/hooks/use-cost-references";
import { useOrganizationLibrary } from "@/hooks/use-organization-library";
import {
  addBudgetSection,
  applyBudgetUpdates,
  budgetCapChecks,
  budgetLayout,
  budgetUpdates,
  type BudgetCapCheck,
  budgetTotals,
  countsPeriods,
  defaultBudgetConfig,
  flatSections,
  lineFromCostRow,
  lineTotal,
  moveBudgetLine,
  moveBudgetSectionTo,
  readBudget,
  removeProtocolSection,
  renameBudgetSection,
  ruleRate,
  sectionIds,
  sharesComplete,
  splitAmount,
  withDescendants,
  type BudgetConfig,
  type BudgetLine,
  type BudgetRule,
  type BudgetSection,
  type ProtocolBudget,
} from "@/lib/study-designer/budget";
import { COST_PERIODS, type CostPeriod } from "@/lib/study-designer/cost-kinds";
import { amountInput, costTableName, formatAmount, formatRate, parseAmount, parseRate, rateInput } from "@/lib/study-designer/cost-references";
import { generateId } from "@/lib/study-designer/defaults";
import { localizedText, type LocalizedText } from "@/lib/study-designer/protocol-template";
import { organizationName } from "@/lib/study-designer/organization-library";
import { withText } from "@/lib/study-designer/template-edit";
import type { TemplateField } from "@/lib/study-designer/template-fields";
import { cn } from "@/lib/utils";
import { useStudyDesigner } from "../context/StudyDesignerContext";
import { SectionHeader } from "../ui/SectionHeader";
import { FieldLabel } from "../ui/FormField";
import { tableLabels } from "../ui/table-labels";
import { useConfirmDelete } from "../ui/useConfirmDelete";
import { NatureSwitch, perText } from "../cost-references/CostRowsEditor";
import { BudgetRuleDialog, ruleBaseText } from "./BudgetRules";
import BudgetUpdatesDialog from "./BudgetUpdatesDialog";
import { capText, lineFormula } from "@/lib/study-designer/budget-output";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

type T = (key: string) => string;
const lang = (locale: string): "fr" | "en" => (locale === "en" ? "en" : "fr");

/** A number typed in either language ("0,5", "0.5"); null when it is not one. */
export function parseDecimal(text: string): number | null {
  const clean = text.replace(/\s/g, "").replace(",", ".");
  if (!/^\d+(\.\d+)?$/.test(clean)) return null;
  return Number(clean);
}
const decimalInput = (n: number | undefined, locale: string) => (n === undefined ? "" : locale === "en" ? String(n) : String(n).replace(".", ","));

type SectionDialog = { kind: "new"; parentId: string | null } | { kind: "rename"; section: BudgetSection };

/**
 * The protocol's budget (`budget.ts`): a card per section, nested, each with its lines (a table
 * whose rows move by a handle) and its total (its sub-sections' included); then the totals: each
 * section's, every line's, each percentage (the template's, its rate set here when the template
 * lets it; the protocol's own, a fee on the whole), the whole, and per organisation. While
 * editing, sections are added, named, moved and deleted (the template's are where the protocol
 * starts), and lines and percentages are added and edited in dialogs.
 */
export default function BudgetBlock({ field, label, help, locale }: { field?: TemplateField; label?: string; help?: string; locale: string }) {
  const { activeProject, dispatch, state, t } = useStudyDesigner();
  const config = field?.budget ?? defaultBudgetConfig();
  const budget = useMemo(() => readBudget(activeProject?.budget), [activeProject?.budget]);
  const layout = useMemo(() => budgetLayout(config, budget), [config, budget]);
  const totals = useMemo(() => budgetTotals(config, budget), [config, budget]);
  const caps = useMemo(() => new Map(budgetCapChecks(config, budget, totals).map((c) => [c.sectionId, c])), [config, budget, totals]);
  const { tables: costTables } = useCostReferences(locale);
  const updates = useMemo(() => budgetUpdates(budget, costTables.map((x) => x.table)), [budget, costTables]);
  const [reviewing, setReviewing] = useState(false);
  const [editing, setEditing] = useState<{ line: BudgetLine; isNew: boolean } | null>(null);
  const [editingRule, setEditingRule] = useState<{ rule: BudgetRule; isNew: boolean } | null>(null);
  const [sectionDialog, setSectionDialog] = useState<SectionDialog | null>(null);
  const { confirmDelete, dialog } = useConfirmDelete(t);
  if (!activeProject) return null;
  const editable = state.editMode;
  const money = (cents: number) => formatAmount(cents, config.currency, locale);
  const save = (next: ProtocolBudget) => dispatch({ type: "UPDATE_SECTION", projectId: activeProject.id, section: "budget", data: next });
  const saveSections = (sections: BudgetSection[]) => save({ ...budget, sections });
  const saveLine = (line: BudgetLine, isNew: boolean) => save({ ...budget, lines: isNew ? [...budget.lines, line] : budget.lines.map((l) => (l.id === line.id ? line : l)) });
  const removeLine = (line: BudgetLine) => confirmDelete(localizedText(line.label, locale), () => save({ ...budget, lines: budget.lines.filter((l) => l.id !== line.id) }));
  const addLine = (sectionId: string) => setEditing({ isNew: true, line: { id: generateId(), sectionId, label: {}, nature: "personnel", amount: 0, per: "month", quantity: 1, duration: 12, organizations: [] } });
  const sectionName = (s: BudgetSection) => localizedText(s.label, locale) || t("sd.budget.unnamedSection");
  const known = new Set(sectionIds(layout.sections));
  const unsorted = budget.lines.filter((l) => !known.has(l.sectionId));
  const ownRules = budget.rules ?? [];
  const updatable = new Set(updates.map((u) => u.line.id));
  const exceeded = [...caps.values()].filter((c) => c.overAmount || c.overShare);
  const sectionNames = new Map(flatSections(layout.sections).map((x) => [x.section.id, sectionName(x.section)]));

  function removeSection(section: BudgetSection) {
    const gone = withDescendants(layout.sections, section.id);
    const count = budget.lines.filter((l) => gone.has(l.sectionId)).length;
    const message = count ? t(count === 1 ? "sd.budget.deleteSectionLine" : "sd.budget.deleteSectionLines").replace("{name}", sectionName(section)).replace("{count}", String(count)) : undefined;
    confirmDelete(sectionName(section), () => save(removeProtocolSection(config, budget, section.id)), message);
  }

  function saveSectionName(label: LocalizedText) {
    if (!sectionDialog) return;
    if (sectionDialog.kind === "rename") saveSections(renameBudgetSection(layout.sections, sectionDialog.section.id, label));
    else saveSections(addBudgetSection(layout.sections, sectionDialog.parentId, label).sections);
  }

  const sectionCard = (section: BudgetSection, depth: number, handle: ReactNode) => {
    const lines = budget.lines.filter((l) => l.sectionId === section.id);
    const name = sectionName(section);
    return (
      <section aria-label={name} data-testid="budget-section" className={cn("group/section", depth === 0 ? "rounded-xl border bg-card p-4 shadow-sm" : "mt-3 border-l-2 pl-4")}>
        <div className="flex items-center gap-2">
          {handle}
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <h3 className={cn("min-w-0 truncate font-semibold text-foreground", depth === 0 ? "text-base" : "text-sm")}>{name}</h3>
            {caps.has(section.id) && <CapChip check={caps.get(section.id)!} currency={config.currency} t={t} locale={locale} />}
          </div>
          <span className="shrink-0 text-sm font-semibold tabular-nums" data-testid="budget-section-total">
            {money(totals.sections.get(section.id) ?? 0)}
          </span>
          {editable && (
            <>
              <Button variant="outline" size="sm-tight" onClick={() => addLine(section.id)} aria-label={t("sd.budget.addLineIn").replace("{name}", name)}>
                <Plus size={12} />
                {t("sd.budget.addLine")}
              </Button>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="icon-sm" aria-label={t("sd.budget.sectionMenu").replace("{name}", name)} className="text-muted-foreground">
                    <MoreHorizontal size={14} />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onClick={() => setSectionDialog({ kind: "rename", section })}>
                    <Pencil size={14} />
                    {t("sd.budget.renameSection")}
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => setSectionDialog({ kind: "new", parentId: section.id })}>
                    <CornerDownRight size={14} />
                    {t("sd.budget.addSubsection")}
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem variant="destructive" onClick={() => removeSection(section)}>
                    <Trash2 size={14} />
                    {t("sd.budget.deleteSection")}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </>
          )}
        </div>
        {lines.length > 0 && (
          <LinesTable lines={lines} config={layout} editable={editable} updatable={updatable} onEdit={(line) => setEditing({ line, isNew: false })} onRemove={removeLine} onMove={(id, over) => save(moveBudgetLine(budget, id, over))} t={t} locale={locale} />
        )}
        {section.children && section.children.length > 0 && sectionList(section.children, depth + 1)}
      </section>
    );
  };

  const sectionList = (sections: BudgetSection[], depth: number) => (
    <SectionList sections={sections} depth={depth} editable={editable} dragLabel={(s) => t("sd.budget.dragSection").replace("{name}", sectionName(s))} onMove={(id, over) => saveSections(moveBudgetSectionTo(layout.sections, id, over))} render={sectionCard} />
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <SectionHeader title={label || t("sd.block.budget")} description={help} />
        <span className="text-sm text-muted-foreground">
          {t("sd.budget.total")} : <strong className="text-base text-foreground tabular-nums" data-testid="budget-total">{money(totals.total)}</strong>
        </span>
      </div>
      {updates.length > 0 && (
        <div className="flex flex-wrap items-center gap-3 rounded-lg border border-sky-500/40 bg-sky-500/5 px-4 py-2.5 text-sm" data-testid="budget-updates">
          <RefreshCw size={14} className="shrink-0 text-sky-700 dark:text-sky-400" />
          <span className="min-w-0 flex-1">{t(updates.length === 1 ? "sd.budget.updateAvailable" : "sd.budget.updatesAvailable").replace("{count}", String(updates.length))}</span>
          {editable ? (
            <Button variant="outline" size="sm-tight" onClick={() => setReviewing(true)}>
              {t("sd.budget.reviewUpdates")}
            </Button>
          ) : (
            <span className="text-xs text-muted-foreground">{t("sd.budget.updatesReadOnly")}</span>
          )}
        </div>
      )}
      {exceeded.length > 0 && (
        <div className="rounded-lg border border-amber-500/40 bg-amber-500/5 px-4 py-2.5 text-sm" data-testid="budget-cap-warnings">
          <p className="flex items-center gap-1.5 font-medium text-amber-800 dark:text-amber-300">
            <AlertTriangle size={14} />
            {t("sd.budget.capWarnings")}
          </p>
          <ul className="mt-1 list-disc space-y-0.5 pl-6 text-amber-900 dark:text-amber-200">
            {exceeded.map((c) => (
              <li key={c.sectionId}>
                <strong className="font-medium">{sectionNames.get(c.sectionId) ?? c.sectionId}</strong> : {capOverText(c, config.currency, t, locale)}
              </li>
            ))}
          </ul>
        </div>
      )}
      {layout.sections.length === 0 && <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">{t(editable ? "sd.budget.noSectionEdit" : "sd.budget.noSection")}</p>}
      {layout.sections.length > 0 && sectionList(layout.sections, 0)}
      {editable && (
        <Button variant="outline" size="sm" onClick={() => setSectionDialog({ kind: "new", parentId: null })}>
          <Plus size={14} />
          {t("sd.budget.addSection")}
        </Button>
      )}
      {unsorted.length > 0 && (
        <section className="rounded-xl border border-amber-500/40 bg-amber-500/5 p-4">
          <p className="flex items-center gap-1.5 text-sm font-medium text-amber-800 dark:text-amber-300">
            <AlertTriangle size={14} />
            {t("sd.budget.unsorted")}
          </p>
          <LinesTable lines={unsorted} config={layout} editable={editable} updatable={updatable} onEdit={(line) => setEditing({ line, isNew: false })} onRemove={removeLine} onMove={(id, over) => save(moveBudgetLine(budget, id, over))} t={t} locale={locale} />
        </section>
      )}

      <TotalsCard
        layout={layout}
        ownRules={new Set(ownRules.map((r) => r.id))}
        budget={budget}
        totals={totals}
        editable={editable}
        onRates={(rates) => save({ ...budget, rates })}
        onAddRule={() => setEditingRule({ isNew: true, rule: { id: `p-${generateId().slice(0, 6)}`, label: {}, rate: 0, base: [], onTotal: true } })}
        onEditRule={(rule) => setEditingRule({ isNew: false, rule })}
        onRemoveRule={(rule) => confirmDelete(localizedText(rule.label, locale), () => save({ ...budget, rules: ownRules.filter((r) => r.id !== rule.id) }))}
        t={t}
        locale={locale}
      />

      {editing && <BudgetLineDialog key={editing.line.id} line={editing.line} isNew={editing.isNew} config={layout} onClose={() => setEditing(null)} onSave={(l) => saveLine(l, editing.isNew)} t={t} locale={locale} />}
      {editingRule && (
        <BudgetRuleDialog
          key={editingRule.rule.id}
          rule={editingRule.rule}
          isNew={editingRule.isNew}
          sections={layout.sections}
          onClose={() => setEditingRule(null)}
          onSave={(rule) => save({ ...budget, rules: editingRule.isNew ? [...ownRules, rule] : ownRules.map((r) => (r.id === rule.id ? rule : r)) })}
          t={t}
          locale={locale}
        />
      )}
      {reviewing && <BudgetUpdatesDialog updates={updates} tables={costTables.map((x) => x.table)} currency={config.currency} onClose={() => setReviewing(false)} onApply={(picked) => save(applyBudgetUpdates(budget, picked))} t={t} locale={locale} />}
      {sectionDialog && <SectionNameDialog dialog={sectionDialog} onClose={() => setSectionDialog(null)} onSave={saveSectionName} t={t} locale={locale} />}
      {dialog}
    </div>
  );
}

/** Sibling sections, moved among themselves by their handle while editing. */
function SectionList({ sections, depth, editable, dragLabel, onMove, render }: { sections: BudgetSection[]; depth: number; editable: boolean; dragLabel: (s: BudgetSection) => string; onMove: (id: string, overId: string) => void; render: (s: BudgetSection, depth: number, handle: ReactNode) => ReactNode }) {
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }));
  const onDragEnd = (e: DragEndEvent) => {
    if (e.over && e.active.id !== e.over.id) onMove(String(e.active.id), String(e.over.id));
  };
  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} modifiers={[restrictToVerticalAxis]} onDragEnd={onDragEnd}>
      <SortableContext items={sections.map((s) => s.id)} strategy={verticalListSortingStrategy} disabled={!editable}>
        <div className={cn(depth === 0 && "space-y-4")}>
          {sections.map((s) => (
            <SortableSection key={s.id} id={s.id} disabled={!editable} label={dragLabel(s)}>
              {(handle) => render(s, depth, handle)}
            </SortableSection>
          ))}
        </div>
      </SortableContext>
    </DndContext>
  );
}

/** What a section over its cap takes, in words: "18 % of the total, over 15 %". */
function capOverText(c: BudgetCapCheck, currency: BudgetConfig["currency"], t: T, locale: string): string {
  const parts: string[] = [];
  if (c.overAmount) parts.push(t("sd.budget.capOverAmount").replace("{total}", formatAmount(c.total, currency, locale)).replace("{cap}", formatAmount(c.cap.amount!, currency, locale)));
  if (c.overShare)
    parts.push(
      t("sd.budget.capOverShare")
        .replace("{share}", formatRate(c.share ?? 0, locale))
        .replace("{of}", t(c.cap.of === "direct" ? "sd.budget.capOfDirect" : "sd.budget.capOfTotal"))
        .replace("{cap}", formatRate(c.cap.share!, locale)),
    );
  return parts.join(" ; ");
}

/** A section's cap beside its name: muted, amber once it goes over (what it takes in its title). */
function CapChip({ check, currency, t, locale }: { check: BudgetCapCheck; currency: BudgetConfig["currency"]; t: T; locale: string }) {
  const over = check.overAmount || check.overShare;
  return (
    <span
      data-testid="budget-cap"
      data-over={over || undefined}
      title={over ? `${t("sd.budget.capExceeded")} : ${capOverText(check, currency, t, locale)}` : t("sd.budget.cap")}
      className={cn("inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-normal", over ? "border-amber-500/50 bg-amber-500/10 text-amber-800 dark:text-amber-300" : "text-muted-foreground")}
    >
      {over ? <AlertTriangle size={11} /> : <Gauge size={11} />}
      {capText(check.cap, currency, t, locale)}
    </span>
  );
}

/** A section, sortable among its siblings: its handle given to what draws it. */
function SortableSection({ id, disabled, label, children }: { id: string; disabled: boolean; label: string; children: (handle: ReactNode) => ReactNode }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id, disabled });
  const handle = disabled ? null : (
    <button type="button" {...attributes} {...listeners} aria-label={label} title={label} className="-ml-1 flex size-5 shrink-0 cursor-grab items-center justify-center rounded text-muted-foreground opacity-40 hover:bg-accent hover:text-foreground hover:opacity-100 focus-visible:opacity-100">
      <GripVertical size={13} />
    </button>
  );
  return (
    <div ref={setNodeRef} style={{ transform: CSS.Translate.toString(transform), transition }} className={cn(isDragging && "relative z-10 opacity-90")}>
      {children(handle)}
    </div>
  );
}

/** A section named, new (at the top or under another) or renamed, in the page's language. */
function SectionNameDialog({ dialog, onClose, onSave, t, locale }: { dialog: SectionDialog; onClose: () => void; onSave: (label: LocalizedText) => void; t: T; locale: string }) {
  const l = lang(locale);
  const [label, setLabel] = useState<LocalizedText>(dialog.kind === "rename" ? dialog.section.label : {});
  const ok = !!(label[l] ?? "").trim();
  const title = dialog.kind === "rename" ? t("sd.budget.editSection") : t(dialog.parentId ? "sd.budget.newSubsection" : "sd.budget.newSection");
  const save = () => {
    if (!ok) return;
    onSave(label);
    onClose();
  };
  return (
    <DialogShell open onOpenChange={(open) => !open && onClose()} kind="form" title={title} onConfirm={save} confirmLabel={dialog.kind === "new" ? t("sd.cost.create") : undefined} confirmDisabled={!ok}>
      <div className="space-y-1.5">
        <FieldLabel label={t("sd.budget.sectionName")} htmlFor="sd-budget-section-name" required info={t("sd.labels.inPageLanguage")} />
        <Input id="sd-budget-section-name" data-autofocus value={label[l] ?? ""} placeholder={localizedText(label, l === "fr" ? "en" : "fr") || t("sd.budget.sectionPlaceholder")} onChange={(e) => setLabel(withText(label, l, e.target.value))} />
      </div>
    </DialogShell>
  );
}

/** A section's lines, in a Linkr table: sorted in the header, moved by their handle while editing. */
function LinesTable({ lines, config, editable, updatable, onEdit, onRemove, onMove, t, locale }: { lines: BudgetLine[]; config: BudgetConfig; editable: boolean; updatable: Set<string>; onEdit: (l: BudgetLine) => void; onRemove: (l: BudgetLine) => void; onMove: (id: string, overId: string) => void; t: T; locale: string }) {
  const [visibility, setVisibility] = useColumnVisibility("linkr-sd-budget-lines-columns", {});
  const money = (cents: number) => formatAmount(cents, config.currency, locale);
  const name = (l: BudgetLine) => localizedText(l.label, locale) || "—";
  const columns: DataTableColumn<BudgetLine>[] = [
    {
      id: "label",
      header: t("sd.cost.label"),
      accessor: (l) => localizedText(l.label, locale),
      cell: (l) => {
        const Icon = l.nature === "personnel" ? UserRound : Package;
        return (
          <span className="flex min-w-0 items-center gap-1.5">
            <Icon size={13} className="shrink-0 text-muted-foreground" aria-label={t(`sd.cost.nature.${l.nature}`)} />
            <span className="min-w-0">
              <span className="flex min-w-0 items-center gap-1">
                <TruncatedText text={name(l)} className="font-medium" />
                {updatable.has(l.id) && (
                  <span title={t("sd.budget.updateAvailableLine")} className="shrink-0">
                    <RefreshCw size={11} className="text-sky-600" aria-label={t("sd.budget.updateAvailableLine")} />
                  </span>
                )}
              </span>
              {l.note && <TruncatedText text={l.note} className="block text-[10px] text-muted-foreground" />}
            </span>
          </span>
        );
      },
    },
    {
      id: "organizations",
      header: t("sd.budget.organizations"),
      accessor: (l) => l.organizations.map((o) => localizedText(o.name, locale)).join(", "),
      width: 170,
      cell: (l) => (
        <span className="flex min-w-0 items-center gap-1 overflow-hidden">
          {l.organizations.map((o, i) => (
            <Badge key={i} variant="outline" className="shrink-0 font-normal">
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
      ),
    },
    {
      id: "amount",
      header: t("sd.cost.amount"),
      accessor: (l) => l.amount,
      align: "right",
      width: 190,
      cell: (l) => (
        <span className="tabular-nums">
          {money(l.amount)} <span className="text-muted-foreground">/ {perText(l, t, locale)}</span>
        </span>
      ),
    },
    { id: "quantity", header: t("sd.budget.quantity"), accessor: (l) => l.quantity, align: "right", width: 90, cell: (l) => <span className="tabular-nums">{decimalInput(l.quantity, locale)}</span> },
    { id: "duration", header: t("sd.budget.duration"), accessor: (l) => (countsPeriods(l.per) ? (l.duration ?? 0) : null), align: "right", width: 70, cell: (l) => <span className="tabular-nums">{countsPeriods(l.per) ? decimalInput(l.duration ?? 0, locale) : "—"}</span> },
    {
      id: "total",
      header: t("sd.budget.lineTotal"),
      accessor: (l) => lineTotal(l),
      align: "right",
      width: 110,
      // How it is counted, on hover: the amount, the share of time or quantity, the periods, the cost.
      cell: (l) => {
        const f = lineFormula(l, config.currency, t, locale);
        return (
          <Tooltip>
            <TooltipTrigger asChild>
              <span className="cursor-help font-medium tabular-nums underline decoration-muted-foreground/40 decoration-dotted underline-offset-2" data-testid="budget-line-cost">
                {money(lineTotal(l))}
              </span>
            </TooltipTrigger>
            <TooltipContent side="left" className="text-right tabular-nums" data-testid="budget-line-formula">
              {f.steps.map((s, i) => (
                <div key={i}>{s}</div>
              ))}
              <div className="mt-1 border-t border-current/30 pt-1 font-semibold">{f.total}</div>
            </TooltipContent>
          </Tooltip>
        );
      },
    },
  ];
  if (editable)
    columns.push({
      id: "_actions",
      header: "",
      width: 64,
      align: "right",
      cell: (l) => (
        <div className="flex items-center justify-end gap-0.5">
          <Button variant="ghost" size="icon-xs" aria-label={t("sd.cost.editRowNamed").replace("{name}", name(l))} className="text-muted-foreground hover:text-foreground" onClick={(e) => { e.stopPropagation(); onEdit(l); }}>
            <Pencil />
          </Button>
          <Button variant="ghost" size="icon-xs" aria-label={t("sd.cost.removeRowNamed").replace("{name}", name(l))} className="text-muted-foreground hover:text-destructive" onClick={(e) => { e.stopPropagation(); onRemove(l); }}>
            <Trash2 />
          </Button>
        </div>
      ),
    });
  return (
    <div className="mt-3" data-testid="budget-lines">
      <DataTable
        data={lines}
        columns={columns}
        rowKey={(l) => l.id}
        columnVisibility={visibility}
        onColumnVisibilityChange={setVisibility}
        emptyMessage=""
        labels={tableLabels(t)}
        rowClassName={() => "budget-line"}
        onRowClick={editable ? onEdit : undefined}
        reorder={editable ? { onMove: (id, over) => onMove(String(id), String(over)), handleLabel: (l) => t("sd.table.moveRow").replace("{name}", name(l)), pausedHint: t("sd.table.movePaused") } : undefined}
      />
    </div>
  );
}

/**
 * The totals: each top section, every line, each percentage (a template's rate set here when it
 * lets the protocol; the protocol's own edited and removed here), the whole; then per organisation.
 */
function TotalsCard({ layout, ownRules, budget, totals, editable, onRates, onAddRule, onEditRule, onRemoveRule, t, locale }: { layout: BudgetConfig; ownRules: Set<string>; budget: ProtocolBudget; totals: ReturnType<typeof budgetTotals>; editable: boolean; onRates: (rates: Record<string, number>) => void; onAddRule: () => void; onEditRule: (r: BudgetRule) => void; onRemoveRule: (r: BudgetRule) => void; t: T; locale: string }) {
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
                <span className="block truncate text-xs text-muted-foreground">{t("sd.budget.ruleBase").replace("{base}", ruleBaseText(rule, layout.sections, t, locale))}</span>
              </span>
              {editable && rule.editable && !own ? (
                <RateField value={ruleRate(rule, budget)} max={rule.max} onChange={(bp) => onRates({ ...budget.rates, [rule.id]: bp })} label={t("sd.budget.rateOf").replace("{name}", name)} locale={locale} />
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
 * A line, added or edited, in two tabs. General: its section (the one it was added from), what
 * it is, the organisations it is for (equal shares, or shares typed), a note. Cost: a cost
 * reference row to copy (its table, then the row found by typing), its nature, amount and
 * period, its quantity (a share of time for personnel) and duration, its unit. Its cost shows
 * under both, as it is typed.
 */
function BudgetLineDialog({ line, isNew, config, onClose, onSave, t, locale }: { line: BudgetLine; isNew: boolean; config: BudgetConfig; onClose: () => void; onSave: (l: BudgetLine) => void; t: T; locale: string }) {
  const l = lang(locale);
  const { tables } = useCostReferences(locale);
  const { organizations } = useOrganizationLibrary(locale);
  const [draft, setDraft] = useState<BudgetLine>(line);
  const [amount, setAmount] = useState(isNew && line.amount === 0 ? "" : amountInput(line.amount, locale));
  const [quantity, setQuantity] = useState(decimalInput(line.quantity, locale));
  const [duration, setDuration] = useState(decimalInput(line.duration, locale));
  const [tableId, setTableId] = useState(() => tables.find((x) => x.table.lineageId === line.source?.tableLineageId)?.table.id ?? (tables.length === 1 ? tables[0].table.id : ""));
  const [customShares, setCustomShares] = useState(line.organizations.some((o) => o.share !== undefined));
  const set = (patch: Partial<BudgetLine>) => setDraft((d) => ({ ...d, ...patch }));
  const cents = amount.trim() ? parseAmount(amount) : 0;
  const qty = quantity.trim() ? parseDecimal(quantity) : null;
  const periods = countsPeriods(draft.per) ? (duration.trim() ? parseDecimal(duration) : 0) : 1;
  const named = !!localizedText(draft.label, locale).trim();
  const costOk = cents !== null && cents >= 0 && qty !== null && periods !== null;
  const ok = named && costOk && sharesComplete(customShares ? draft.organizations : []);
  const preview = costOk ? lineTotal({ amount: cents ?? 0, quantity: qty ?? 0, duration: periods ?? 0, per: draft.per }) : null;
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
                {tables.map((x) => (
                  <SelectItem key={x.table.id} value={x.table.id}>
                    {costTableName(x.table, locale)}
                  </SelectItem>
                ))}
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
    </>
  );

  return (
    <DialogShell open onOpenChange={(open) => !open && onClose()} kind="settings" className="sm:max-w-3xl" title={t(isNew ? "sd.budget.newLine" : "sd.budget.editLine")} onConfirm={save} confirmLabel={isNew ? t("sd.cost.create") : undefined} confirmDisabled={!ok}>
      <DialogTabs
        tabs={[
          { value: "general", label: t("sd.budget.tabGeneral"), icon: <FileText size={14} />, content: general, incomplete: !named },
          { value: "cost", label: t("sd.budget.tabCost"), icon: <Banknote size={14} />, content: cost, incomplete: !costOk },
        ]}
      />
      <p className="border-t pt-3 text-sm text-muted-foreground" data-testid="budget-line-preview">
        {t("sd.budget.lineTotal")} : <strong className="text-foreground tabular-nums">{preview === null ? "—" : formatAmount(preview, config.currency, locale)}</strong>
      </p>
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
