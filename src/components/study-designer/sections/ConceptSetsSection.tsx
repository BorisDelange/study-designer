import { useCallback, useMemo, useState } from "react";
import { ArrowLeft, Check, Download, Info, ListChecks, Plus, Ruler, SquareX, Trash2 } from "lucide-react";
import { useStudyDesigner } from "../context/StudyDesignerContext";
import { SectionHeader } from "../ui/SectionHeader";
import ConceptSetPicker from "../variables/ConceptSetPicker";
import { useConfirmDelete } from "../ui/useConfirmDelete";
import ConfirmDialog from "../ui/ConfirmDialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import ConceptItemsTable from "./concept-sets/ConceptItemsTable";
import ConceptItemDialog from "./concept-sets/ConceptItemDialog";
import ConceptSetSettings from "./concept-sets/ConceptSetSettings";
import ConceptSetsTable from "./concept-sets/ConceptSetsTable";
import { Button } from "@/components/ui/button";
import {
  createConceptSet,
  getConceptSetName,
  isBlankConceptSet,
  setConceptSetLabel,
  type ConceptSetLabelField,
  type ConceptSetLanguage,
} from "@/lib/study-designer/concept-sets";
import { createEmptyConceptItem, removeConceptItem, saveConceptItem } from "@/lib/study-designer/concept-set-items";
import { nextCustomConceptId } from "@/lib/study-designer/custom-concepts";
import type { ConceptSet, ConceptSetItem } from "@/lib/study-designer/types";

export default function ConceptSetsSection({ locale }: { locale: string }) {
  const { activeProject, dispatch, state, t } = useStudyDesigner();
  const { confirmDelete, dialog: confirmDialog } = useConfirmDelete(t);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [detailSetId, setDetailSetId] = useState<string | null>(null);
  // The set just created, whose page opens with the cursor in its name.
  const [newSetId, setNewSetId] = useState<string | null>(null);
  // The concept in the dialog: `index` null while it is a new one.
  const [editingConcept, setEditingConcept] = useState<{ setId: string; index: number | null; item: ConceptSetItem } | null>(null);
  // The sets picked for an action on several at once, as Linkr's Edit mode: null while not picking.
  const [selected, setSelected] = useState<Set<string> | null>(null);
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);
  const [conceptsToDelete, setConceptsToDelete] = useState<{ setId: string; indexes: number[] } | null>(null);
  // A set's page shows its concepts, its labels, or the unit and values it retains.
  const [detailTab, setDetailTab] = useState<"concepts" | "labels" | "values">("concepts");

  const conceptSets = useMemo(() => activeProject?.conceptSets ?? [], [activeProject]);
  const readOnly = !state.editMode;
  const projectId = activeProject?.id;

  const updateConceptSets = useCallback(
    (newSets: ConceptSet[]) => {
      if (!projectId) return;
      dispatch({ type: "UPDATE_SECTION", projectId, section: "conceptSets", data: newSets });
    },
    [dispatch, projectId],
  );

  const openSet = useCallback((set: ConceptSet) => {
    setDetailTab("concepts");
    setDetailSetId(set.id);
  }, []);
  const deleteSet = useCallback(
    (set: ConceptSet) =>
      confirmDelete(getConceptSetName(set, locale), () => {
        updateConceptSets(conceptSets.filter((s) => s.id !== set.id));
        setDetailSetId((id) => (id === set.id ? null : id));
      }),
    [confirmDelete, conceptSets, locale, updateConceptSets],
  );

  if (!activeProject) return null;

  function addConceptSet(set: ConceptSet) {
    if (conceptSets.some((s) => s.id === set.id)) return;
    updateConceptSets([...conceptSets, set]);
  }

  // A new set opens on its page, where its name and labels are written.
  function handleManualCreate() {
    const newSet = createConceptSet(String(Date.now()));
    addConceptSet(newSet);
    setNewSetId(newSet.id);
    setDetailTab("labels");
    setDetailSetId(newSet.id);
  }

  function deleteSelected() {
    if (!selected) return;
    updateConceptSets(conceptSets.filter((s) => !selected.has(s.id)));
    setSelected(new Set());
    setConfirmBulkDelete(false);
  }

  // Back to the list. A set created then left with no name and no concept is dropped.
  function backToList() {
    const set = conceptSets.find((s) => s.id === detailSetId);
    if (set && set.id === newSetId && isBlankConceptSet(set)) updateConceptSets(conceptSets.filter((s) => s.id !== set.id));
    setNewSetId(null);
    setDetailSetId(null);
  }

  function updateSet(setId: string, change: (set: ConceptSet) => ConceptSet) {
    updateConceptSets(conceptSets.map((s) => (s.id === setId ? change(s) : s)));
  }

  const setLabel = (setId: string, lang: ConceptSetLanguage, field: ConceptSetLabelField, value: string) =>
    updateSet(setId, (s) => setConceptSetLabel(s, lang, field, value));

  const detailSet = detailSetId ? conceptSets.find((s) => s.id === detailSetId) : null;
  const editingSet = editingConcept ? conceptSets.find((s) => s.id === editingConcept.setId) : null;
  const otherItems = editingSet ? editingSet.expression.items.filter((_, i) => i !== editingConcept?.index) : [];

  return (
    <div className="space-y-6">
      <SectionHeader title={t("sd.conceptSets.title")} description={t("sd.conceptSets.desc")} />

      {/* Adding sets, at the top right. Sets from a URL are not added here: data
          dictionaries are installed on the Vocabularies page. */}
      {!readOnly && !detailSet && (
        <div className="flex flex-wrap items-center gap-2">
          {/* Picking several sets: unpick them all, delete them. */}
          {selected && (
            <>
              <Button variant="outline" size="sm-tight" onClick={() => setSelected(new Set())} disabled={selected.size === 0}>
                <SquareX size={12} />
                {t("sd.conceptSets.deselectAll")}
              </Button>
              <Button variant="destructive" size="sm-tight" onClick={() => setConfirmBulkDelete(true)} disabled={selected.size === 0}>
                <Trash2 size={12} />
                {t("sd.conceptSets.deleteSelected").replace("{count}", String(selected.size))}
              </Button>
            </>
          )}
          <div className="ml-auto flex flex-wrap gap-2">
            {conceptSets.length > 0 &&
              (selected ? (
                <Button variant="outline" onClick={() => setSelected(null)}>
                  <Check size={14} />
                  {t("sd.conceptSets.exitSelection")}
                </Button>
              ) : (
                <Button variant="outline" onClick={() => setSelected(new Set())}>
                  <ListChecks size={14} />
                  {t("sd.conceptSets.select")}
                </Button>
              ))}
            {!selected && (
              <>
                <Button variant="outline" onClick={handleManualCreate}>
                  <Plus size={14} />
                  {t("sd.conceptSets.addManual")}
                </Button>
                <Button onClick={() => setPickerOpen(true)}>
                  <Download size={14} />
                  {t("sd.conceptSets.addFromCatalog")}
                </Button>
              </>
            )}
          </div>
        </div>
      )}

      {detailSet ? (
        <div className="space-y-4">
          <div className="flex items-center gap-3">
            <Button
              variant="ghost"
              size="icon-sm-tight"
              onClick={backToList}
              aria-label={t("sd.conceptSets.detail.backToList")}
              className="text-muted-foreground hover:text-foreground"
            >
              <ArrowLeft />
            </Button>
            <h3 className="min-w-0 flex-1 truncate text-lg font-semibold text-foreground">
              {getConceptSetName(detailSet, locale) || (
                <span className="text-muted-foreground">{t("sd.conceptSets.untitled")}</span>
              )}
            </h3>
            <span className="shrink-0 text-xs text-muted-foreground">
              {detailSet.expression.items.length} {t("sd.conceptSets.concepts").toLowerCase()}
            </span>
          </div>

          <Tabs value={detailTab} onValueChange={(v) => setDetailTab(v as typeof detailTab)}>
            <TabsList>
              <TabsTrigger value="concepts" className="gap-1.5 px-3">
                <ListChecks size={14} />
                {t("sd.conceptSets.tab.concepts")}
              </TabsTrigger>
              <TabsTrigger value="labels" className="gap-1.5 px-3">
                <Info size={14} />
                {t("sd.conceptSets.tab.labels")}
              </TabsTrigger>
              <TabsTrigger value="values" className="gap-1.5 px-3">
                <Ruler size={14} />
                {t("sd.conceptSets.tab.values")}
              </TabsTrigger>
            </TabsList>

            <TabsContent value="concepts" className="pt-2">
              <ConceptItemsTable
                items={detailSet.expression.items}
                readOnly={readOnly}
                onAdd={() => setEditingConcept({ setId: detailSet.id, index: null, item: createEmptyConceptItem() })}
                onEdit={(index) => setEditingConcept({ setId: detailSet.id, index, item: detailSet.expression.items[index] })}
                onDelete={(index) =>
                  confirmDelete(detailSet.expression.items[index]?.concept.conceptName, () =>
                    updateConceptSets(removeConceptItem(conceptSets, detailSet.id, index)),
                  )
                }
                onDeleteMany={(indexes) => setConceptsToDelete({ setId: detailSet.id, indexes })}
                t={t}
              />
            </TabsContent>

            {(["labels", "values"] as const).map((part) => (
              <TabsContent key={part} value={part} className="pt-2">
                <ConceptSetSettings
                  key={detailSet.id}
                  part={part}
                  set={detailSet}
                  sets={conceptSets}
                  locale={locale}
                  readOnly={readOnly}
                  focusName={detailSet.id === newSetId}
                  onLabel={(lang, field, value) => setLabel(detailSet.id, lang, field, value)}
                  onChange={(changes) => updateSet(detailSet.id, (s) => ({ ...s, ...changes }))}
                  t={t}
                />
              </TabsContent>
            ))}
          </Tabs>
        </div>
      ) : (
        <ConceptSetsTable
          sets={conceptSets}
          locale={locale}
          readOnly={readOnly}
          onOpen={openSet}
          onDelete={deleteSet}
          selected={readOnly ? null : selected}
          onSelectedChange={setSelected}
          t={t}
        />
      )}

      <ConfirmDialog
        open={conceptsToDelete !== null}
        onClose={() => setConceptsToDelete(null)}
        onConfirm={() => {
          if (conceptsToDelete) {
            const drop = new Set(conceptsToDelete.indexes);
            updateSet(conceptsToDelete.setId, (s) => ({ ...s, expression: { items: s.expression.items.filter((_, i) => !drop.has(i)) } }));
          }
          setConceptsToDelete(null);
        }}
        title={t("sd.conceptSets.deleteConceptsTitle")}
        message={t("sd.conceptSets.deleteConceptsMessage").replace("{count}", String(conceptsToDelete?.indexes.length ?? 0))}
        confirmLabel={t("sd.confirm.delete")}
        cancelLabel={t("sd.dialog.cancel")}
        variant="destructive"
      />
      <ConfirmDialog
        open={confirmBulkDelete}
        onClose={() => setConfirmBulkDelete(false)}
        onConfirm={deleteSelected}
        title={t("sd.conceptSets.deleteSelectedTitle")}
        message={t("sd.conceptSets.deleteSelectedMessage").replace("{count}", String(selected?.size ?? 0))}
        confirmLabel={t("sd.confirm.delete")}
        cancelLabel={t("sd.dialog.cancel")}
        variant="destructive"
      />

      <ConceptSetPicker
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        onSelect={addConceptSet}
        locale={locale}
        alreadyAddedIds={new Set(conceptSets.map((s) => s.id))}
      />

      <ConceptItemDialog
        open={editingConcept !== null}
        initial={editingConcept?.item ?? null}
        isNew={editingConcept?.index === null}
        otherItems={otherItems}
        nextCustomId={nextCustomConceptId(conceptSets)}
        onClose={() => setEditingConcept(null)}
        onSave={(item) => {
          if (!editingConcept) return;
          updateConceptSets(saveConceptItem(conceptSets, editingConcept.setId, editingConcept.index, item));
          setEditingConcept(null);
        }}
        locale={locale}
        t={t}
      />
      {confirmDialog}
    </div>
  );
}
