import { useUrlTab } from "@/hooks/use-url-tab";
import { useId, useState } from "react";
import { cn } from "@/lib/utils";
import { useStudyDesigner } from "../context/StudyDesignerContext";
import { SectionHeader } from "../ui/SectionHeader";
import { FieldLabel } from "../ui/FormField";
import { Button } from "@/components/ui/button";
import VariableTable from "../variables/VariableTable";
import VariableDialog from "../variables/VariableDialog";
import VariableTimeline from "../variables/VariableTimeline";
import ConceptSetDetail from "../variables/ConceptSetDetail";
import ConfirmDialog from "../ui/ConfirmDialog";
import { listDictionaryConceptSets } from "@/lib/study-designer/vocabularies/vocab-db";
import { generateId } from "@/lib/study-designer/defaults";
import type { VariableDefinition, ConceptSet, TemporalAnchor, TemporalAnchorType, AnchorOccurrence } from "@/lib/study-designer/types";
import { Plus, Trash2, GripVertical, X, LogIn, LogOut, DoorOpen, DoorClosed, Beaker, FileText, ChevronRight, ChevronsDownUp, ChevronsUpDown, type LucideIcon } from "lucide-react";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import {
  DndContext,
  closestCenter,
  PointerSensor,
  KeyboardSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
  arrayMove,
} from "@dnd-kit/sortable";
import { restrictToVerticalAxis } from "@dnd-kit/modifiers";
import { CSS } from "@dnd-kit/utilities";
import { INPUT_CLASS } from "@/components/ui/input";
import { LanguageSwitch } from "../ui/LanguageSwitch";
import { asLabelLanguage, labelInLanguage, localizedLabel, withLabel, type LabelLanguage } from "@/lib/study-designer/localized-labels";

const ANCHOR_TYPES: TemporalAnchorType[] = ["admission", "discharge", "unit_admission", "unit_discharge", "variable_event", "text"];
const ANCHOR_OCCURRENCES: AnchorOccurrence[] = ["first", "last", "each"];

interface AnchorTypeMeta {
  icon: LucideIcon;
  color: string;
  bgColor: string;
  borderColor: string;
}

const anchorTypeMeta: Record<TemporalAnchorType, AnchorTypeMeta> = {
  admission:      { icon: LogIn,      color: "text-emerald-500 dark:text-emerald-400", bgColor: "bg-emerald-500/5", borderColor: "border-l-emerald-500/50" },
  discharge:      { icon: LogOut,     color: "text-sky-500 dark:text-sky-400",         bgColor: "bg-sky-500/5",     borderColor: "border-l-sky-500/50" },
  unit_admission: { icon: DoorOpen,   color: "text-teal-500 dark:text-teal-400",       bgColor: "bg-teal-500/5",    borderColor: "border-l-teal-500/50" },
  unit_discharge: { icon: DoorClosed, color: "text-violet-500 dark:text-violet-400",   bgColor: "bg-violet-500/5",  borderColor: "border-l-violet-500/50" },
  variable_event: { icon: Beaker,     color: "text-amber-500 dark:text-amber-400",     bgColor: "bg-amber-500/5",   borderColor: "border-l-amber-500/50" },
  text:           { icon: FileText,   color: "text-gray-500 dark:text-gray-400",       bgColor: "bg-gray-500/5",    borderColor: "border-l-gray-500/50" },
};

function getConceptSetDisplayName(cs: ConceptSet, locale: string): string {
  const trans = cs.metadata?.translations;
  if (locale === "fr" && trans?.fr?.name) return trans.fr.name;
  if (locale === "en" && trans?.en?.name) return trans.en.name;
  return cs.name || cs.id;
}

const VISIT_BASED_TYPES: TemporalAnchorType[] = ["admission", "discharge", "unit_admission", "unit_discharge"];

function CareSiteNamesList({
  names,
  onChange,
  readOnly,
  placeholder,
}: {
  names: string[];
  onChange: (names: string[]) => void;
  readOnly: boolean;
  placeholder: string;
}) {
  const [newName, setNewName] = useState("");

  function addName() {
    const label = newName.trim();
    if (!label) return;
    onChange([...names, label]);
    setNewName("");
  }

  return (
    <div className="space-y-1">
      {names.map((name, idx) => (
        <div key={idx} className="flex items-center gap-1.5">
          <input
            type="text"
            value={name}
            onChange={(e) => {
              const updated = [...names];
              updated[idx] = e.target.value;
              onChange(updated);
            }}
            readOnly={readOnly}
            className={cn(INPUT_CLASS, "px-2 text-xs flex-1")}
          />
          {!readOnly && (
            <button
              type="button"
              onClick={() => onChange(names.filter((_, i) => i !== idx))}
              className="h-6 w-6 flex items-center justify-center rounded hover:bg-accent transition-colors shrink-0"
            >
              <X className="h-3 w-3 text-muted-foreground" />
            </button>
          )}
        </div>
      ))}
      {!readOnly && (
        <div className="flex items-center gap-1.5">
          <input
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addName(); } }}
            placeholder={placeholder}
            className={cn(INPUT_CLASS, "px-2 text-xs flex-1 border-dashed")}
          />
          <button
            type="button"
            onClick={addName}
            className="h-6 w-6 flex items-center justify-center rounded hover:bg-accent transition-colors shrink-0"
          >
            <Plus className="h-3.5 w-3.5 text-muted-foreground" />
          </button>
        </div>
      )}
    </div>
  );
}

function SortableAnchorRow({
  anchor,
  readOnly,
  open,
  onToggle,
  onUpdate,
  onRemove,
  t,
  conceptSets,
  locale,
  lang,
}: {
  anchor: TemporalAnchor;
  readOnly: boolean;
  /** Whether its fields show; the header alone otherwise. */
  open: boolean;
  onToggle: () => void;
  onUpdate: (id: string, changes: Partial<TemporalAnchor>) => void;
  onRemove: (id: string) => void;
  t: (key: string) => string;
  conceptSets: ConceptSet[];
  locale: string;
  /** The language its name and description are written in. */
  lang: LabelLanguage;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: anchor.id });
  const style = { transform: CSS.Transform.toString(transform), transition };
  const ids = useId();

  const meta = anchorTypeMeta[anchor.type] || anchorTypeMeta.text;
  const AnchorIcon = meta.icon;
  const isVisitBased = VISIT_BASED_TYPES.includes(anchor.type);
  const isUnitType = anchor.type === "unit_admission" || anchor.type === "unit_discharge";
  const careSitePlaceholder = isUnitType
    ? t("sd.variables.anchorCareSitePlaceholderUnit")
    : t("sd.variables.anchorCareSitePlaceholderVisit");
  const name = localizedLabel(anchor, "name", lang);
  const description = localizedLabel(anchor, "description", lang);
  const title = name || t("sd.variables.anchorUntitled");
  const bodyId = `${ids}-body`;

  return (
    <div
      ref={setNodeRef}
      style={style}
      data-testid="anchor-card"
      className={cn("rounded-lg border border-l-[3px]", meta.bgColor, meta.borderColor, isDragging && "relative z-10 opacity-70 shadow-md")}
    >
      {/* The header: always shown, a click folds or unfolds the fields. */}
      <div className="flex items-center gap-1.5 px-2 py-2">
        {!readOnly && (
          <button
            type="button"
            aria-label={`${t("sd.variables.dragAnchor")} ${title}`}
            className="shrink-0 cursor-grab touch-none rounded p-0.5 text-muted-foreground/50 hover:text-muted-foreground active:cursor-grabbing"
            {...attributes}
            {...listeners}
          >
            <GripVertical className="h-3.5 w-3.5" />
          </button>
        )}
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={open}
          aria-controls={bodyId}
          className="flex min-w-0 flex-1 items-center gap-2 rounded text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <ChevronRight className={cn("h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform", open && "rotate-90")} />
          <AnchorIcon className={cn("h-4 w-4 shrink-0", meta.color)} />
          <span className={cn("min-w-0 truncate text-sm font-medium", name ? "text-foreground" : "italic text-muted-foreground")}>{title}</span>
          <span className="shrink-0 text-xs text-muted-foreground">· {t(`sd.variables.anchorType.${anchor.type}`)}</span>
          {!open && description && <span className="min-w-0 truncate text-xs text-muted-foreground">— {description}</span>}
        </button>
        {!readOnly && (
          <Button
            variant="ghost"
            size="icon-xs"
            onClick={() => onRemove(anchor.id)}
            aria-label={`${t("sd.variables.deleteAnchor")} ${title}`}
            className="shrink-0 text-muted-foreground hover:text-destructive"
          >
            <Trash2 />
          </Button>
        )}
      </div>

      {/* The fields, on the card's whole width: each column lines up with the others. */}
      {open && (
        <div id={bodyId} className="space-y-5 border-t border-border/60 px-3 pt-3 pb-4">
          <div className="grid grid-cols-1 items-start gap-x-3 gap-y-5 sm:grid-cols-2">
            <div className="space-y-2">
              <FieldLabel label={t("sd.variables.anchorName")} info={t("sd.variables.anchorNameInfo")} htmlFor={`${ids}-name`} />
              <input
                id={`${ids}-name`}
                value={labelInLanguage(anchor, "name", lang)}
                onChange={(e) => onUpdate(anchor.id, withLabel(anchor, "name", lang, e.target.value))}
                readOnly={readOnly}
                placeholder={localizedLabel(anchor, "name", lang) || t("sd.variables.anchorName")}
                className={INPUT_CLASS}
              />
            </div>
            <div className="space-y-2">
              <FieldLabel label={t("sd.variables.anchorType")} info={t("sd.variables.anchorTypeInfo")} htmlFor={`${ids}-type`} />
              <select
                id={`${ids}-type`}
                value={anchor.type}
                onChange={(e) => onUpdate(anchor.id, { type: e.target.value as TemporalAnchorType })}
                disabled={readOnly}
                className={INPUT_CLASS}
              >
                {ANCHOR_TYPES.map((at) => (
                  <option key={at} value={at}>{t(`sd.variables.anchorType.${at}`)}</option>
                ))}
              </select>
            </div>

            {anchor.type === "variable_event" && (
              <div className="space-y-2">
                <FieldLabel label={t("sd.variables.anchorConceptSet")} info={t("sd.variables.anchorConceptSetInfo")} htmlFor={`${ids}-set`} />
                <select
                  id={`${ids}-set`}
                  value={anchor.variableEventConfig?.conceptSetId || ""}
                  onChange={(e) => {
                    const cs = conceptSets.find((c) => c.id === e.target.value);
                    onUpdate(anchor.id, {
                      variableEventConfig: {
                        ...anchor.variableEventConfig,
                        conceptSetId: e.target.value,
                        conceptSetName: cs?.name || "",
                        occurrence: anchor.variableEventConfig?.occurrence || "first",
                      },
                    });
                  }}
                  disabled={readOnly}
                  className={INPUT_CLASS}
                >
                  <option value="">—</option>
                  {conceptSets.map((cs) => (
                    <option key={cs.id} value={cs.id}>{getConceptSetDisplayName(cs, locale)}</option>
                  ))}
                </select>
              </div>
            )}

            {(isVisitBased || anchor.type === "variable_event") && (
              <div className="space-y-2">
                <FieldLabel label={t("sd.variables.anchorOccurrence")} info={t("sd.variables.anchorOccurrenceInfo")} htmlFor={`${ids}-occurrence`} />
                <select
                  id={`${ids}-occurrence`}
                  value={(isVisitBased ? anchor.visitConfig?.occurrence : anchor.variableEventConfig?.occurrence) || "first"}
                  onChange={(e) => {
                    const occurrence = e.target.value as AnchorOccurrence;
                    onUpdate(
                      anchor.id,
                      isVisitBased
                        ? { visitConfig: { ...anchor.visitConfig, occurrence } }
                        : { variableEventConfig: { ...anchor.variableEventConfig, conceptSetId: anchor.variableEventConfig?.conceptSetId || "", occurrence } },
                    );
                  }}
                  disabled={readOnly}
                  className={INPUT_CLASS}
                >
                  {ANCHOR_OCCURRENCES.map((occ) => (
                    <option key={occ} value={occ}>{t(`sd.variables.anchorOccurrence.${occ}`)}</option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {isVisitBased && (
            <div className="space-y-2">
              <FieldLabel label={t("sd.variables.anchorCareSiteNames")} info={t("sd.variables.anchorCareSiteNamesInfo")} />
              <CareSiteNamesList
                names={anchor.visitConfig?.careSiteNames || []}
                onChange={(careSiteNames) => {
                  onUpdate(anchor.id, {
                    visitConfig: {
                      ...anchor.visitConfig,
                      occurrence: anchor.visitConfig?.occurrence || "first",
                      careSiteNames,
                    },
                  });
                }}
                readOnly={readOnly}
                placeholder={careSitePlaceholder}
              />
            </div>
          )}

          <div className="space-y-2">
            <FieldLabel label={t("sd.variables.anchorDetails")} info={t("sd.variables.anchorDetailsInfo")} htmlFor={`${ids}-details`} />
            <input
              id={`${ids}-details`}
              value={labelInLanguage(anchor, "description", lang)}
              onChange={(e) => onUpdate(anchor.id, withLabel(anchor, "description", lang, e.target.value))}
              readOnly={readOnly}
              placeholder={t("sd.variables.anchorDetailsPlaceholder")}
              className={INPUT_CLASS}
            />
          </div>
        </div>
      )}
    </div>
  );
}

const VARIABLE_TABS = ["overview", "anchors", "variables"] as const;

export default function VariablesSection({ locale = "fr" }: { locale?: string }) {
  const { activeProject, dispatch, state, t } = useStudyDesigner();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [dialogKey, setDialogKey] = useState(0);
  const [editingVar, setEditingVar] = useState<VariableDefinition | null>(null);
  const [detailVar, setDetailVar] = useState<VariableDefinition | null>(null);
  const [detailConceptSet, setDetailConceptSet] = useState<ConceptSet | null>(null);
  const [deleteAnchorId, setDeleteAnchorId] = useState<string | null>(null);
  const [deleteVarId, setDeleteVarId] = useState<string | null>(null);
  // The anchors whose fields show; all folded at first, the list then reads as an overview.
  const [openAnchors, setOpenAnchors] = useState<Set<string>>(() => new Set());
  // The language the anchors' names and descriptions are read and written in.
  const [anchorLang, setAnchorLang] = useState<LabelLanguage>(() => asLabelLanguage(locale));

  const [tab, setTab] = useUrlTab({ key: `variables:${activeProject?.id}`, tabs: VARIABLE_TABS, defaultTab: "overview" });
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor),
  );

  if (!activeProject) return null;

  const readOnly = !state.editMode;
  const variables = [...activeProject.variables].sort((a, b) => a.order - b.order);
  const anchors = [...(activeProject.anchors || [])].sort((a, b) => a.order - b.order);
  const conceptSets = activeProject.conceptSets;

  // ── Variable handlers ──
  function handleSave(variable: VariableDefinition) {
    const existing = activeProject!.variables.find((v) => v.id === variable.id);
    let updated: VariableDefinition[];
    if (existing) {
      updated = activeProject!.variables.map((v) => (v.id === variable.id ? variable : v));
    } else {
      updated = [...activeProject!.variables, { ...variable, order: activeProject!.variables.length }];
    }
    dispatch({ type: "UPDATE_SECTION", projectId: activeProject!.id, section: "variables", data: updated });
  }

  function handleDelete(id: string) {
    dispatch({
      type: "UPDATE_SECTION",
      projectId: activeProject!.id,
      section: "variables",
      data: activeProject!.variables.filter((v) => v.id !== id).map((v, i) => ({ ...v, order: i })),
    });
  }

  async function handleViewConcepts(variable: VariableDefinition) {
    setDetailVar(variable);
    const inProtocol = activeProject?.conceptSets.find((s) => s.id === variable.conceptSetId);
    if (inProtocol) {
      setDetailConceptSet(inProtocol);
      return;
    }
    try {
      const installed = await listDictionaryConceptSets();
      const set = installed.find((s) => s.set.id === variable.conceptSetId)?.set;
      if (set) setDetailConceptSet(set);
    } catch {
      // No dictionary store in this browser: the detail shows the variable alone.
    }
  }

  function handleToggleConcept(conceptId: string) {
    if (!detailVar) return;
    const excluded = detailVar.excludedConceptIds.includes(conceptId)
      ? detailVar.excludedConceptIds.filter((id) => id !== conceptId)
      : [...detailVar.excludedConceptIds, conceptId];
    const updated = activeProject!.variables.map((v) => (v.id === detailVar.id ? { ...v, excludedConceptIds: excluded } : v));
    dispatch({ type: "UPDATE_SECTION", projectId: activeProject!.id, section: "variables", data: updated });
    setDetailVar({ ...detailVar, excludedConceptIds: excluded });
  }

  // ── Anchor handlers ──
  function addAnchor() {
    const newAnchor: TemporalAnchor = { id: generateId(), name: "", description: "", type: "text", order: anchors.length };
    dispatch({ type: "UPDATE_SECTION", projectId: activeProject!.id, section: "anchors", data: [...(activeProject!.anchors || []), newAnchor] });
    // A new anchor opens, to be filled in.
    setOpenAnchors((prev) => new Set(prev).add(newAnchor.id));
  }

  function toggleAnchor(id: string) {
    setOpenAnchors((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function updateAnchor(id: string, changes: Partial<TemporalAnchor>) {
    dispatch({
      type: "UPDATE_SECTION",
      projectId: activeProject!.id,
      section: "anchors",
      data: (activeProject!.anchors || []).map((a) => (a.id === id ? { ...a, ...changes } : a)),
    });
  }

  function removeAnchor(id: string) {
    dispatch({
      type: "UPDATE_SECTION",
      projectId: activeProject!.id,
      section: "anchors",
      data: (activeProject!.anchors || []).filter((a) => a.id !== id).map((a, i) => ({ ...a, order: i })),
    });
  }

  function handleAnchorDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIdx = anchors.findIndex((a) => a.id === active.id);
    const newIdx = anchors.findIndex((a) => a.id === over.id);
    if (oldIdx === -1 || newIdx === -1) return;
    const reordered = arrayMove(anchors, oldIdx, newIdx).map((a, i) => ({ ...a, order: i }));
    dispatch({ type: "UPDATE_SECTION", projectId: activeProject!.id, section: "anchors", data: reordered });
  }

  return (
    <div className="space-y-6">
      <SectionHeader title={t("sd.variables.title")} description={t("sd.variables.desc")} />

      <Tabs value={tab} onValueChange={(v) => setTab(v as (typeof VARIABLE_TABS)[number])}>
        <TabsList>
          <TabsTrigger value="overview">{t("sd.variables.overviewTab")}</TabsTrigger>
          <TabsTrigger value="anchors">{t("sd.variables.anchorsTab")}</TabsTrigger>
          <TabsTrigger value="variables">{t("sd.variables.variablesTab")}</TabsTrigger>
        </TabsList>

        {/* Overview tab */}
        <TabsContent value="overview">
          <VariableTimeline variables={variables} />
        </TabsContent>

        {/* Anchors tab: the actions at the top right, as on every list; each anchor folds. */}
        <TabsContent value="anchors">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-end gap-2">
              {anchors.length > 0 && (
                <>
                  <LanguageSwitch
                    className="mr-auto"
                    value={anchorLang}
                    onChange={setAnchorLang}
                    missing={(l) => anchors.some((a) => !labelInLanguage(a, "name", l).trim())}
                    t={t}
                  />
                  <Button variant="ghost" size="sm" onClick={() => setOpenAnchors(new Set(anchors.map((a) => a.id)))}>
                    <ChevronsUpDown size={14} />
                    {t("sd.variables.expandAll")}
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => setOpenAnchors(new Set())}>
                    <ChevronsDownUp size={14} />
                    {t("sd.variables.collapseAll")}
                  </Button>
                </>
              )}
              {!readOnly && (
                <Button size="sm" onClick={addAnchor}>
                  <Plus size={14} />
                  {t("sd.variables.addAnchor")}
                </Button>
              )}
            </div>

            {anchors.length === 0 && (
              <p className="text-sm text-muted-foreground italic">{t("sd.variables.noAnchors")}</p>
            )}

            <DndContext
              sensors={sensors}
              collisionDetection={closestCenter}
              modifiers={[restrictToVerticalAxis]}
              onDragEnd={handleAnchorDragEnd}
            >
              <SortableContext items={anchors.map((a) => a.id)} strategy={verticalListSortingStrategy}>
                <div className="space-y-2">
                  {anchors.map((anchor) => (
                    <SortableAnchorRow
                      key={anchor.id}
                      anchor={anchor}
                      readOnly={readOnly}
                      open={openAnchors.has(anchor.id)}
                      onToggle={() => toggleAnchor(anchor.id)}
                      onUpdate={updateAnchor}
                      onRemove={setDeleteAnchorId}
                      t={t}
                      conceptSets={conceptSets}
                      locale={locale}
                      lang={anchorLang}
                    />
                  ))}
                </div>
              </SortableContext>
            </DndContext>
          </div>
        </TabsContent>

        {/* Variables tab */}
        <TabsContent value="variables">
          <div className="space-y-6">
            <div className="flex justify-end">
              {!readOnly && (
                <Button size="sm" onClick={() => { setEditingVar(null); setDialogKey((k) => k + 1); setDialogOpen(true); }}>
                  <Plus size={14} />
                  {t("sd.variables.addVariable")}
                </Button>
              )}
            </div>

            <VariableTable
              variables={variables}
              onEdit={(v) => { setEditingVar(v); setDialogKey((k) => k + 1); setDialogOpen(true); }}
              onDelete={setDeleteVarId}
              onViewConcepts={handleViewConcepts}
              readOnly={readOnly}
            />

          </div>
        </TabsContent>
      </Tabs>

      <VariableDialog
        key={dialogKey}
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        onSave={handleSave}
        editingVariable={editingVar}
        locale={locale}
      />

      {detailConceptSet && detailVar && (
        <ConceptSetDetail
          conceptSet={detailConceptSet}
          excludedIds={detailVar.excludedConceptIds}
          onToggleConcept={handleToggleConcept}
          onClose={() => { setDetailConceptSet(null); setDetailVar(null); }}
          locale={locale}
        />
      )}

      <ConfirmDialog
        open={deleteAnchorId !== null}
        onClose={() => setDeleteAnchorId(null)}
        onConfirm={() => { if (deleteAnchorId) removeAnchor(deleteAnchorId); }}
        title={t("sd.variables.deleteAnchorTitle")}
        message={t("sd.variables.deleteAnchorMessage")}
        confirmLabel={t("sd.project.delete")}
        cancelLabel={t("sd.dialog.cancel")}
        variant="destructive"
      />

      <ConfirmDialog
        open={deleteVarId !== null}
        onClose={() => setDeleteVarId(null)}
        onConfirm={() => { if (deleteVarId) handleDelete(deleteVarId); }}
        title={t("sd.variables.deleteVariableTitle")}
        message={t("sd.variables.deleteVariableMessage")}
        confirmLabel={t("sd.project.delete")}
        cancelLabel={t("sd.dialog.cancel")}
        variant="destructive"
      />
    </div>
  );
}
