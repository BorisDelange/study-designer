import { useMemo, useState, type ReactNode } from "react";
import { AlertTriangle, CornerDownRight, Gauge, GripVertical, MoreHorizontal, Package, Pencil, Plus, RefreshCw, Trash2, UserRound } from "lucide-react";
import { DndContext, closestCenter, KeyboardSensor, PointerSensor, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { restrictToVerticalAxis } from "@dnd-kit/modifiers";
import { SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { DialogShell } from "@/components/ui/dialog-shell";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { TruncatedText } from "@/components/ui/truncated-text";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useColumnVisibility } from "@/hooks/use-column-visibility";
import { useCostReferences } from "@/hooks/use-cost-references";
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
  linesInOtherCurrency,
  lineTotal,
  mixesVat,
  moveBudgetLine,
  moveBudgetSectionTo,
  readBudget,
  removeProtocolSection,
  renameBudgetSection,
  sectionIds,
  sharesComplete,
  withDescendants,
  type BudgetConfig,
  type BudgetLine,
  type BudgetRule,
  type BudgetSection,
  type ProtocolBudget,
} from "@/lib/study-designer/budget";
import { capText, lineFormula, perText } from "@/lib/study-designer/budget-output";
import { decimalInput, formatAmount, formatRate } from "@/lib/study-designer/cost-references";
import { generateId } from "@/lib/study-designer/defaults";
import { localizedText, type LocalizedText } from "@/lib/study-designer/protocol-template";
import { withText } from "@/lib/study-designer/template-edit";
import type { TemplateField } from "@/lib/study-designer/template-fields";
import { cn } from "@/lib/utils";
import { useStudyDesigner } from "../context/StudyDesignerContext";
import { SectionHeader } from "../ui/SectionHeader";
import { FieldLabel } from "../ui/FormField";
import { tableLabels } from "../ui/table-labels";
import { useConfirmDelete } from "../ui/useConfirmDelete";
import { BudgetRuleDialog } from "./BudgetRules";
import BudgetLineDialog from "./BudgetLineDialog";
import BudgetTotalsCard from "./BudgetTotalsCard";
import BudgetUpdatesDialog from "./BudgetUpdatesDialog";
import { withAmount, withSlots } from "./budget-text";

type T = (key: string) => string;
const lang = (locale: string): "fr" | "en" => (locale === "en" ? "en" : "fr");

/** The settings of a Budget field the template has not set up: one object, so the memos below hold. */
const NO_SETTINGS = defaultBudgetConfig();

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
  const config = field?.budget ?? NO_SETTINGS;
  const budget = useMemo(() => readBudget(activeProject?.budget), [activeProject?.budget]);
  const layout = useMemo(() => budgetLayout(config, budget), [config, budget]);
  const totals = useMemo(() => budgetTotals(config, budget), [config, budget]);
  const caps = useMemo(() => new Map(budgetCapChecks(config, budget, totals).map((c) => [c.sectionId, c])), [config, budget, totals]);
  const { tables: costTables } = useCostReferences(locale);
  const updates = useMemo(() => budgetUpdates(budget, costTables.map((x) => x.table), config.currency), [budget, costTables, config.currency]);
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
  const otherCurrency = linesInOtherCurrency(budget, config.currency).length;
  const vatMixed = mixesVat(budget);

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
          {withAmount(
            t("sd.budget.totalAmount"),
            <strong className="text-base text-foreground tabular-nums" data-testid="budget-total">
              {money(totals.total)}
            </strong>,
          )}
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
              <li key={c.sectionId}>{withSlots(t("sd.budget.capWarning"), { name: <strong className="font-medium">{sectionNames.get(c.sectionId) ?? c.sectionId}</strong>, text: capOverText(c, config.currency, t, locale) })}</li>
            ))}
          </ul>
        </div>
      )}
      {(otherCurrency > 0 || vatMixed) && (
        <div className="space-y-1 rounded-lg border border-amber-500/40 bg-amber-500/5 px-4 py-2.5 text-sm text-amber-900 dark:text-amber-200" data-testid="budget-currency-warnings">
          {otherCurrency > 0 && (
            <p className="flex items-start gap-1.5">
              <AlertTriangle size={14} className="mt-0.5 shrink-0" />
              {t(otherCurrency === 1 ? "sd.budget.otherCurrencyLine" : "sd.budget.otherCurrencyLines").replace("{count}", String(otherCurrency)).replaceAll("{currency}", config.currency)}
            </p>
          )}
          {vatMixed && (
            <p className="flex items-start gap-1.5">
              <AlertTriangle size={14} className="mt-0.5 shrink-0" />
              {t("sd.budget.vatMixed")}
            </p>
          )}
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

      <BudgetTotalsCard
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
  return parts.join(t("sd.budget.listSeparator"));
}

/** A section's cap beside its name: muted, amber once it goes over (what it takes in its title). */
function CapChip({ check, currency, t, locale }: { check: BudgetCapCheck; currency: BudgetConfig["currency"]; t: T; locale: string }) {
  const over = check.overAmount || check.overShare;
  return (
    <span
      data-testid="budget-cap"
      data-over={over || undefined}
      title={over ? t("sd.budget.capExceededText").replace("{text}", capOverText(check, currency, t, locale)) : t("sd.budget.cap")}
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
            <Tooltip>
              <TooltipTrigger asChild>
                <span role="img" aria-label={t("sd.budget.sharesIncomplete")} className="shrink-0">
                  <AlertTriangle size={13} className="text-amber-600" aria-hidden />
                </span>
              </TooltipTrigger>
              <TooltipContent>{t("sd.budget.sharesIncomplete")}</TooltipContent>
            </Tooltip>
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
