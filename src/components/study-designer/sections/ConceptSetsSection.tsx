import { useState } from "react";
import { useStudyDesigner } from "../context/StudyDesignerContext";
import ConceptSetPicker from "../variables/ConceptSetPicker";
import ConfirmDialog from "../ui/ConfirmDialog";
import { useConfirmDelete } from "../ui/useConfirmDelete";
import ConceptItemsTable from "./concept-sets/ConceptItemsTable";
import ConceptItemDialog from "./concept-sets/ConceptItemDialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { fetchConceptSetFromUrl, getConceptSetName } from "@/lib/study-designer/concept-sets";
import { createEmptyConceptItem, removeConceptItem, saveConceptItem } from "@/lib/study-designer/concept-set-items";
import type { ConceptSet, ConceptSetItem } from "@/lib/study-designer/types";
import UcumUnitPicker from "../ui/UcumUnitPicker";
import {
  Plus,
  Trash2,
  Download,
  Link,
  Loader2,
  ArrowLeft,
  Search,
} from "lucide-react";

export default function ConceptSetsSection({ locale }: { locale: string }) {
  const { activeProject, dispatch, state, t } = useStudyDesigner();
  const { confirmDelete, dialog: confirmDialog } = useConfirmDelete(t);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [urlInput, setUrlInput] = useState("");
  const [urlLoading, setUrlLoading] = useState(false);
  const [urlError, setUrlError] = useState("");
  const [manualName, setManualName] = useState("");
  const [showUrlForm, setShowUrlForm] = useState(false);
  const [showManualForm, setShowManualForm] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);
  const [nameFilter, setNameFilter] = useState("");
  const [detailSetId, setDetailSetId] = useState<string | null>(null);
  // The concept in the dialog: `index` null while it is a new one.
  const [editingConcept, setEditingConcept] = useState<{ setId: string; index: number | null; item: ConceptSetItem } | null>(null);
  if (!activeProject) return null;

  const readOnly = !state.editMode;
  const conceptSets = activeProject.conceptSets;

  function updateConceptSets(newSets: ConceptSet[]) {
    dispatch({
      type: "UPDATE_SECTION",
      projectId: activeProject!.id,
      section: "conceptSets",
      data: newSets,
    });
  }

  function addConceptSet(set: ConceptSet) {
    if (conceptSets.some((s) => s.id === set.id)) return;
    updateConceptSets([...conceptSets, set]);
  }

  function removeConceptSet(id: string) {
    setDeleteTarget(id);
  }

  function confirmRemoveConceptSet() {
    if (deleteTarget !== null) {
      updateConceptSets(conceptSets.filter((s) => s.id !== deleteTarget));
      if (detailSetId === deleteTarget) setDetailSetId(null);
      setDeleteTarget(null);
    }
  }

  async function handleUrlImport() {
    if (!urlInput.trim()) return;
    setUrlLoading(true);
    setUrlError("");
    try {
      const set = await fetchConceptSetFromUrl(urlInput.trim());
      addConceptSet(set);
      setUrlInput("");
      setShowUrlForm(false);
    } catch (e: any) {
      setUrlError(e.message || "Import failed");
    } finally {
      setUrlLoading(false);
    }
  }

  function handleManualCreate() {
    if (!manualName.trim()) return;
    const newSet: ConceptSet = {
      id: String(Date.now()),
      name: manualName.trim(),
      expression: { items: [] },
    };
    addConceptSet(newSet);
    setManualName("");
    setShowManualForm(false);
    setDetailSetId(newSet.id);
  }

  function updateSetName(setId: string, name: string) {
    updateConceptSets(
      conceptSets.map((s) => (s.id === setId ? { ...s, name } : s)),
    );
  }

  const filteredSets = conceptSets.filter((cs) => {
    if (!nameFilter) return true;
    return getConceptSetName(cs, locale).toLowerCase().includes(nameFilter.toLowerCase());
  });

  const detailSet = detailSetId ? conceptSets.find((s) => s.id === detailSetId) : null;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-foreground">{t("sd.conceptSets.title")}</h2>
        <p className="text-sm text-muted-foreground mt-1">{t("sd.conceptSets.desc")}</p>
      </div>

      {/* Action buttons at TOP */}
      {!readOnly && (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2">
            <Button size="sm" className="gap-1 text-xs" onClick={() => setPickerOpen(true)}>
              <Download size={14} />
              {t("sd.conceptSets.addFromCatalog")}
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="gap-1 text-xs"
              aria-pressed={showUrlForm}
              onClick={() => { setShowUrlForm(!showUrlForm); setShowManualForm(false); }}
            >
              <Link size={14} />
              {t("sd.conceptSets.addFromUrl")}
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="gap-1 text-xs"
              aria-pressed={showManualForm}
              onClick={() => { setShowManualForm(!showManualForm); setShowUrlForm(false); }}
            >
              <Plus size={14} />
              {t("sd.conceptSets.addManual")}
            </Button>
          </div>

          {showUrlForm && (
            <div className="flex items-center gap-2 rounded-md border border-border p-3">
              <Input
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                placeholder={t("sd.conceptSets.urlPlaceholder")}
                aria-label={t("sd.conceptSets.addFromUrl")}
                className="flex-1"
                onKeyDown={(e) => e.key === "Enter" && handleUrlImport()}
              />
              <Button size="sm" className="gap-1 text-xs" onClick={handleUrlImport} disabled={urlLoading || !urlInput.trim()}>
                {urlLoading ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />}
                {t("sd.conceptSets.urlImport")}
              </Button>
              {urlError && <span className="text-xs text-destructive">{urlError}</span>}
            </div>
          )}

          {showManualForm && (
            <div className="flex items-center gap-2 rounded-md border border-border p-3">
              <Input
                value={manualName}
                onChange={(e) => setManualName(e.target.value)}
                placeholder={t("sd.conceptSets.namePlaceholder")}
                aria-label={t("sd.conceptSets.addManual")}
                className="flex-1"
                onKeyDown={(e) => e.key === "Enter" && handleManualCreate()}
              />
              <Button size="sm" className="gap-1 text-xs" onClick={handleManualCreate} disabled={!manualName.trim()}>
                <Plus size={14} />
                {t("sd.conceptSets.create")}
              </Button>
            </div>
          )}
        </div>
      )}

      {/* Detail view: concept list for a specific set */}
      {detailSet ? (
        <div className="space-y-4">
          {/* Back + set name */}
          <div className="flex items-center gap-3">
            <Button
              variant="ghost"
              size="icon-sm-tight"
              onClick={() => setDetailSetId(null)}
              aria-label={t("sd.conceptSets.detail.backToList")}
              className="text-muted-foreground hover:text-foreground"
            >
              <ArrowLeft />
            </Button>
            <div className="flex-1 min-w-0">
              {!readOnly ? (
                <input
                  value={detailSet.name}
                  onChange={(e) => updateSetName(detailSet.id, e.target.value)}
                  className="w-full bg-transparent text-lg font-semibold text-foreground border-none focus:outline-none"
                  placeholder={t("sd.conceptSets.namePlaceholder")}
                />
              ) : (
                <h3 className="text-lg font-semibold text-foreground truncate">
                  {getConceptSetName(detailSet, locale)}
                </h3>
              )}
            </div>
            <span className="shrink-0 text-xs text-muted-foreground">
              {detailSet.expression.items.length} {t("sd.conceptSets.concepts").toLowerCase()}
            </span>
          </div>

          {/* Retained unit + value interval */}
          <div className="rounded-lg border border-border bg-card p-4 space-y-3">
            <UcumUnitPicker
              value={detailSet.retainedUnit || ""}
              label={t("sd.conceptSets.retainedUnit")}
              onChange={(code, label) => {
                updateConceptSets(conceptSets.map((s) => s.id === detailSet.id ? { ...s, retainedUnit: code, retainedUnitLabel: label } : s));
              }}
              readOnly={readOnly}
              t={t}
            />
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="block text-sm font-medium text-foreground/80">{t("sd.conceptSets.retainedValueMin")}</label>
                <input
                  type="number"
                  value={detailSet.retainedValueMin ?? ""}
                  onChange={(e) => {
                    const val = e.target.value === "" ? undefined : parseFloat(e.target.value);
                    updateConceptSets(conceptSets.map((s) => s.id === detailSet.id ? { ...s, retainedValueMin: val } : s));
                  }}
                  readOnly={readOnly}
                  placeholder="—"
                  className="h-8 w-full rounded-md border border-border bg-background px-2 text-xs focus:border-violet-500 focus:outline-none focus:ring-1 focus:ring-violet-500"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-sm font-medium text-foreground/80">{t("sd.conceptSets.retainedValueMax")}</label>
                <input
                  type="number"
                  value={detailSet.retainedValueMax ?? ""}
                  onChange={(e) => {
                    const val = e.target.value === "" ? undefined : parseFloat(e.target.value);
                    updateConceptSets(conceptSets.map((s) => s.id === detailSet.id ? { ...s, retainedValueMax: val } : s));
                  }}
                  readOnly={readOnly}
                  placeholder="—"
                  className="h-8 w-full rounded-md border border-border bg-background px-2 text-xs focus:border-violet-500 focus:outline-none focus:ring-1 focus:ring-violet-500"
                />
              </div>
            </div>
          </div>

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
        /* List view: concept sets datatable */
        <div className="rounded-lg border border-border bg-card overflow-hidden">
          {/* Filter row */}
          {conceptSets.length > 0 && (
            <div className="px-3 py-2 border-b border-border bg-muted/30">
              <div className="relative max-w-xs">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                <input
                  value={nameFilter}
                  onChange={(e) => setNameFilter(e.target.value)}
                  placeholder={t("sd.conceptSets.filterPlaceholder")}
                  className="w-full rounded-md border border-border bg-background pl-8 pr-3 py-1 text-xs focus:border-violet-500 focus:outline-none focus:ring-1 focus:ring-violet-500"
                />
              </div>
            </div>
          )}

          {conceptSets.length === 0 ? (
            <p className="px-6 py-8 text-sm text-muted-foreground italic text-center">
              {t("sd.conceptSets.empty")}
            </p>
          ) : filteredSets.length === 0 ? (
            <p className="px-6 py-6 text-sm text-muted-foreground italic text-center">
              {t("sd.noResults")}
            </p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border bg-muted/20">
                  <th className="px-3 py-2 text-left text-xs font-medium text-muted-foreground">
                    {t("sd.conceptSets.name")}
                  </th>
                  <th className="px-3 py-2 text-right text-xs font-medium text-muted-foreground w-28">
                    {t("sd.conceptSets.conceptCount")}
                  </th>
                  <th className="px-3 py-2 text-center text-xs font-medium text-muted-foreground w-24">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody>
                {filteredSets.map((cs) => {
                  const name = getConceptSetName(cs, locale);
                  return (
                    <tr
                      key={cs.id}
                      onClick={() => setDetailSetId(cs.id)}
                      className="border-b border-border last:border-b-0 hover:bg-muted/20 transition-colors cursor-pointer"
                    >
                      <td className="px-3 py-2.5">
                        <span className="text-sm font-medium text-foreground">{name}</span>
                      </td>
                      <td className="px-3 py-2.5 text-right text-xs text-muted-foreground">
                        {cs.expression.items.length}
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="flex items-center justify-center gap-1">
                          {!readOnly && (
                            <Button
                              variant="ghost"
                              size="icon-sm-tight"
                              onClick={(e) => { e.stopPropagation(); removeConceptSet(cs.id); }}
                              className="text-muted-foreground hover:text-destructive"
                              title={t("sd.conceptSets.removeSet")}
                              aria-label={t("sd.conceptSets.removeSet")}
                            >
                              <Trash2 />
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      )}

      <ConceptSetPicker
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        onSelect={addConceptSet}
        locale={locale}
        alreadyAddedIds={new Set(conceptSets.map((s) => s.id))}
      />

      <ConfirmDialog
        open={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        onConfirm={confirmRemoveConceptSet}
        title={t("sd.conceptSets.removeSet")}
        message={t("sd.conceptSets.removeConfirm")}
        confirmLabel={t("sd.dialog.confirmDelete")}
        cancelLabel={t("sd.dialog.cancel")}
        variant="destructive"
      />
      <ConceptItemDialog
        open={editingConcept !== null}
        initial={editingConcept?.item ?? null}
        isNew={editingConcept?.index === null}
        onClose={() => setEditingConcept(null)}
        onSave={(item) => {
          if (!editingConcept) return;
          updateConceptSets(saveConceptItem(conceptSets, editingConcept.setId, editingConcept.index, item));
          setEditingConcept(null);
        }}
        t={t}
      />
      {confirmDialog}
    </div>
  );
}
