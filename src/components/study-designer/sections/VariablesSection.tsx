import { useUrlTab } from "@/hooks/use-url-tab";
import { useState } from "react";
import { cn } from "@/lib/utils";
import { useStudyDesigner } from "../context/StudyDesignerContext";
import { SectionHeader } from "../ui/SectionHeader";
import { FieldInfo } from "../ui/FormField";
import VariableTable from "../variables/VariableTable";
import VariableDialog from "../variables/VariableDialog";
import VariableTimeline from "../variables/VariableTimeline";
import ConceptSetDetail from "../variables/ConceptSetDetail";
import ConfirmDialog from "../ui/ConfirmDialog";
import { listDictionaryConceptSets } from "@/lib/study-designer/vocabularies/vocab-db";
import { generateId } from "@/lib/study-designer/defaults";
import type { VariableDefinition, ConceptSet, TemporalAnchor, TemporalAnchorType, AnchorOccurrence } from "@/lib/study-designer/types";
import { Plus, Trash2, GripVertical, X, LogIn, LogOut, DoorOpen, DoorClosed, Beaker, FileText, type LucideIcon } from "lucide-react";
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
            className="h-7 flex-1 rounded-md border border-border bg-background px-2 text-xs focus:border-violet-500 focus:outline-none focus:ring-1 focus:ring-violet-500"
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
            className="h-7 flex-1 rounded-md border border-dashed border-border bg-background px-2 text-xs focus:border-violet-500 focus:outline-none focus:ring-1 focus:ring-violet-500"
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
  onUpdate,
  onRemove,
  t,
  conceptSets,
  locale,
}: {
  anchor: TemporalAnchor;
  readOnly: boolean;
  onUpdate: (id: string, changes: Partial<TemporalAnchor>) => void;
  onRemove: (id: string) => void;
  t: (key: string) => string;
  conceptSets: ConceptSet[];
  locale: string;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: anchor.id });
  const style = { transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? 0.5 : 1 };

  const meta = anchorTypeMeta[anchor.type] || anchorTypeMeta.text;
  const AnchorIcon = meta.icon;
  const isVisitBased = VISIT_BASED_TYPES.includes(anchor.type);
  const isUnitType = anchor.type === "unit_admission" || anchor.type === "unit_discharge";
  const careSitePlaceholder = isUnitType
    ? t("sd.variables.anchorCareSitePlaceholderUnit")
    : t("sd.variables.anchorCareSitePlaceholderVisit");

  return (
    <div ref={setNodeRef} style={style} className={cn("relative rounded-lg border border-l-[3px] p-3 space-y-2", meta.bgColor, meta.borderColor, isDragging && "opacity-50")}>
      {/* Trash icon — absolute top-right */}
      {!readOnly && (
        <button
          onClick={() => onRemove(anchor.id)}
          className="absolute top-2 right-2 rounded p-1 text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      )}

      <div className="flex items-start gap-2 pr-7">
        {!readOnly && (
          <button
            type="button"
            className="shrink-0 mt-5 cursor-grab rounded p-0.5 text-muted-foreground/40 hover:text-muted-foreground active:cursor-grabbing"
            {...attributes}
            {...listeners}
          >
            <GripVertical className="h-3.5 w-3.5" />
          </button>
        )}
        <AnchorIcon className={cn("h-4 w-4 shrink-0 mt-5", meta.color)} />
        <div className="flex-1 space-y-2">
          {/* Row 1: Name */}
          <div className="space-y-1">
            <div className="flex items-center gap-1">
              <label className="block text-sm font-medium text-foreground/80">{t("sd.variables.anchorName")}</label>
              <FieldInfo text={t("sd.variables.anchorNameInfo")} />
            </div>
            <input
              value={anchor.name}
              onChange={(e) => onUpdate(anchor.id, { name: e.target.value })}
              readOnly={readOnly}
              placeholder={t("sd.variables.anchorName")}
              className="h-7 w-full rounded-md border border-border bg-background px-2 text-xs focus:border-violet-500 focus:outline-none focus:ring-1 focus:ring-violet-500"
            />
          </div>
          {/* Row 2: Type + Occurrence */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div className="space-y-1">
              <div className="flex items-center gap-1">
                <label className="block text-sm font-medium text-foreground/80">{t("sd.variables.anchorType")}</label>
                <FieldInfo text={t("sd.variables.anchorTypeInfo")} />
              </div>
              <select
                value={anchor.type}
                onChange={(e) => onUpdate(anchor.id, { type: e.target.value as TemporalAnchorType })}
                disabled={readOnly}
                className="h-7 w-full rounded-md border border-border bg-background px-2 text-xs focus:border-violet-500 focus:outline-none focus:ring-1 focus:ring-violet-500"
              >
                {ANCHOR_TYPES.map((at) => (
                  <option key={at} value={at}>{t(`sd.variables.anchorType.${at}`)}</option>
                ))}
              </select>
            </div>
            {isVisitBased && (
              <div className="space-y-1">
                <div className="flex items-center gap-1">
                  <label className="block text-sm font-medium text-foreground/80">{t("sd.variables.anchorOccurrence")}</label>
                  <FieldInfo text={t("sd.variables.anchorOccurrenceInfo")} />
                </div>
                <select
                  value={anchor.visitConfig?.occurrence || "first"}
                  onChange={(e) => {
                    onUpdate(anchor.id, {
                      visitConfig: {
                        ...anchor.visitConfig,
                        occurrence: e.target.value as AnchorOccurrence,
                      },
                    });
                  }}
                  disabled={readOnly}
                  className="h-7 w-full rounded-md border border-border bg-background px-2 text-xs focus:border-violet-500 focus:outline-none focus:ring-1 focus:ring-violet-500"
                >
                  {ANCHOR_OCCURRENCES.map((occ) => (
                    <option key={occ} value={occ}>{t(`sd.variables.anchorOccurrence.${occ}`)}</option>
                  ))}
                </select>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Care site names — for all visit-based types */}
      {isVisitBased && (
        <div className="pl-7">
          <div className="space-y-1">
            <div className="flex items-center gap-1">
              <label className="block text-sm font-medium text-foreground/80">{t("sd.variables.anchorCareSiteNames")}</label>
              <FieldInfo text={t("sd.variables.anchorCareSiteNamesInfo")} />
            </div>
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
        </div>
      )}

      {anchor.type === "variable_event" && (
        <div className="pl-7 grid grid-cols-1 sm:grid-cols-2 gap-2">
          <div className="space-y-1">
            <div className="flex items-center gap-1">
              <label className="block text-sm font-medium text-foreground/80">{t("sd.variables.anchorConceptSet")}</label>
              <FieldInfo text={t("sd.variables.anchorConceptSetInfo")} />
            </div>
            <select
              value={anchor.variableEventConfig?.conceptSetId || ""}
              onChange={(e) => {
                const cs = conceptSets.find((s) => s.id === e.target.value);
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
              className="h-7 w-full rounded-md border border-border bg-background px-2 text-xs focus:border-violet-500 focus:outline-none focus:ring-1 focus:ring-violet-500"
            >
              <option value="">—</option>
              {conceptSets.map((cs) => (
                <option key={cs.id} value={cs.id}>{getConceptSetDisplayName(cs, locale)}</option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <div className="flex items-center gap-1">
              <label className="block text-sm font-medium text-foreground/80">{t("sd.variables.anchorOccurrence")}</label>
              <FieldInfo text={t("sd.variables.anchorOccurrenceInfo")} />
            </div>
            <select
              value={anchor.variableEventConfig?.occurrence || "first"}
              onChange={(e) => {
                onUpdate(anchor.id, {
                  variableEventConfig: {
                    ...anchor.variableEventConfig,
                    conceptSetId: anchor.variableEventConfig?.conceptSetId || "",
                    occurrence: e.target.value as AnchorOccurrence,
                  },
                });
              }}
              disabled={readOnly}
              className="h-7 w-full rounded-md border border-border bg-background px-2 text-xs focus:border-violet-500 focus:outline-none focus:ring-1 focus:ring-violet-500"
            >
              {ANCHOR_OCCURRENCES.map((occ) => (
                <option key={occ} value={occ}>{t(`sd.variables.anchorOccurrence.${occ}`)}</option>
              ))}
            </select>
          </div>
        </div>
      )}

      {/* Précisions — for all anchor types */}
      <div className="pl-7">
        <div className="space-y-1">
          <div className="flex items-center gap-1">
            <label className="block text-sm font-medium text-foreground/80">{t("sd.variables.anchorDetails")}</label>
            <FieldInfo text={t("sd.variables.anchorDetailsInfo")} />
          </div>
          <input
            value={anchor.description}
            onChange={(e) => onUpdate(anchor.id, { description: e.target.value })}
            readOnly={readOnly}
            placeholder={t("sd.variables.anchorDetailsPlaceholder")}
            className="h-7 w-full rounded-md border border-border bg-background px-2 text-xs focus:border-violet-500 focus:outline-none focus:ring-1 focus:ring-violet-500"
          />
        </div>
      </div>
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

        {/* Anchors tab */}
        <TabsContent value="anchors">
          <div className="space-y-4">
            <div className="rounded-lg border border-border bg-card p-6 space-y-3">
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
                  {anchors.map((anchor) => (
                    <SortableAnchorRow
                      key={anchor.id}
                      anchor={anchor}
                      readOnly={readOnly}
                      onUpdate={updateAnchor}
                      onRemove={setDeleteAnchorId}
                      t={t}
                      conceptSets={conceptSets}
                      locale={locale}
                    />
                  ))}
                </SortableContext>
              </DndContext>

              {!readOnly && (
                <button
                  onClick={addAnchor}
                  className="inline-flex items-center gap-1 rounded-md px-3 py-1.5 text-xs text-muted-foreground hover:text-foreground hover:bg-accent transition-colors"
                >
                  <Plus className="h-3 w-3" />
                  {t("sd.variables.addAnchor")}
                </button>
              )}
            </div>
          </div>
        </TabsContent>

        {/* Variables tab */}
        <TabsContent value="variables">
          <div className="space-y-6">
            <div className="flex justify-end">
              {!readOnly && (
                <button
                  onClick={() => { setEditingVar(null); setDialogKey((k) => k + 1); setDialogOpen(true); }}
                  className="inline-flex items-center gap-1.5 rounded-md bg-gray-900 dark:bg-gray-100 px-3 py-1.5 text-sm text-white dark:text-gray-900 hover:bg-gray-800 dark:hover:bg-gray-200 transition-colors"
                >
                  <Plus className="h-3.5 w-3.5" />
                  {t("sd.variables.addVariable")}
                </button>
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
