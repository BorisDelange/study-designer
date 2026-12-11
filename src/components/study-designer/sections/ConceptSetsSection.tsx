import { useCallback, useMemo, useState } from "react";
import { ArrowLeft, Download, Plus } from "lucide-react";
import { useStudyDesigner } from "../context/StudyDesignerContext";
import { SectionHeader } from "../ui/SectionHeader";
import ConceptSetPicker from "../variables/ConceptSetPicker";
import { useConfirmDelete } from "../ui/useConfirmDelete";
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

  const openSet = useCallback((set: ConceptSet) => setDetailSetId(set.id), []);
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
    setDetailSetId(newSet.id);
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
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="outline" onClick={handleManualCreate}>
            <Plus size={14} />
            {t("sd.conceptSets.addManual")}
          </Button>
          <Button onClick={() => setPickerOpen(true)}>
            <Download size={14} />
            {t("sd.conceptSets.addFromCatalog")}
          </Button>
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

          <ConceptSetSettings
            key={detailSet.id}
            set={detailSet}
            sets={conceptSets}
            locale={locale}
            readOnly={readOnly}
            focusName={detailSet.id === newSetId}
            onLabel={(lang, field, value) => setLabel(detailSet.id, lang, field, value)}
            onChange={(changes) => updateSet(detailSet.id, (s) => ({ ...s, ...changes }))}
            t={t}
          />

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
            t={t}
          />
        </div>
      ) : (
        <ConceptSetsTable
          sets={conceptSets}
          locale={locale}
          readOnly={readOnly}
          onOpen={openSet}
          onDelete={deleteSet}
          t={t}
        />
      )}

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
