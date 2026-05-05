import { useState } from "react";
import { useStudyDesigner } from "../context/StudyDesignerContext";
import ConceptSetPicker from "../variables/ConceptSetPicker";
import ConfirmDialog from "../ui/ConfirmDialog";
import { fetchConceptSetFromUrl, getConceptSetName } from "@/lib/study-designer/concept-sets";
import type { ConceptSet, ConceptSetItem } from "@/lib/study-designer/types";
import UcumUnitPicker from "../ui/UcumUnitPicker";
import {
  Plus,
  Trash2,
  Download,
  Link,
  Loader2,
  Ban,
  Check,
  ArrowLeft,
  Search,
} from "lucide-react";

export default function ConceptSetsSection({ locale }: { locale: string }) {
  const { activeProject, dispatch, state, t } = useStudyDesigner();
  if (!activeProject) return null;

  const readOnly = !state.editMode;
  const conceptSets = activeProject.conceptSets;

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

  function toggleConceptExcluded(setId: string, conceptIdx: number) {
    updateConceptSets(
      conceptSets.map((s) => {
        if (s.id !== setId) return s;
        const items = s.expression.items.map((item, i) =>
          i === conceptIdx ? { ...item, isExcluded: !item.isExcluded } : item,
        );
        return { ...s, expression: { items } };
      }),
    );
  }

  function removeConceptFromSet(setId: string, conceptIdx: number) {
    updateConceptSets(
      conceptSets.map((s) => {
        if (s.id !== setId) return s;
        const items = s.expression.items.filter((_, i) => i !== conceptIdx);
        return { ...s, expression: { items } };
      }),
    );
  }

  function addConceptToSet(setId: string) {
    updateConceptSets(
      conceptSets.map((s) => {
        if (s.id !== setId) return s;
        const newItem: ConceptSetItem = {
          concept: {
            conceptId: "",
            conceptName: "",
            domainId: "",
            vocabularyId: "",
            conceptCode: "",
          },
          isExcluded: false,
        };
        return { ...s, expression: { items: [...s.expression.items, newItem] } };
      }),
    );
  }

  function updateConceptInSet(
    setId: string,
    conceptIdx: number,
    field: string,
    value: string,
  ) {
    updateConceptSets(
      conceptSets.map((s) => {
        if (s.id !== setId) return s;
        const items = s.expression.items.map((item, i) => {
          if (i !== conceptIdx) return item;
          return {
            ...item,
            concept: { ...item.concept, [field]: value },
          };
        });
        return { ...s, expression: { items } };
      }),
    );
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
            <button
              onClick={() => setPickerOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-md bg-gray-900 dark:bg-gray-100 text-white dark:text-gray-900 px-3 py-1.5 text-xs font-medium hover:opacity-90 transition-opacity"
            >
              <Download className="h-3 w-3" />
              {t("sd.conceptSets.addFromCatalog")}
            </button>
            <button
              onClick={() => { setShowUrlForm(!showUrlForm); setShowManualForm(false); }}
              className="inline-flex items-center gap-1.5 rounded-md border border-border px-3 py-1.5 text-xs text-muted-foreground hover:text-foreground hover:bg-accent transition-colors"
            >
              <Link className="h-3 w-3" />
              {t("sd.conceptSets.addFromUrl")}
            </button>
            <button
              onClick={() => { setShowManualForm(!showManualForm); setShowUrlForm(false); }}
              className="inline-flex items-center gap-1.5 rounded-md border border-border px-3 py-1.5 text-xs text-muted-foreground hover:text-foreground hover:bg-accent transition-colors"
            >
              <Plus className="h-3 w-3" />
              {t("sd.conceptSets.addManual")}
            </button>
          </div>

          {showUrlForm && (
            <div className="flex items-center gap-2 rounded-md border border-border p-3">
              <input
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                placeholder={t("sd.conceptSets.urlPlaceholder")}
                className="flex-1 rounded-md border border-border bg-background px-3 py-1.5 text-sm focus:border-violet-500 focus:outline-none focus:ring-1 focus:ring-violet-500"
                onKeyDown={(e) => e.key === "Enter" && handleUrlImport()}
              />
              <button
                onClick={handleUrlImport}
                disabled={urlLoading || !urlInput.trim()}
                className="inline-flex items-center gap-1 rounded-md bg-gray-900 dark:bg-gray-100 text-white dark:text-gray-900 px-3 py-1.5 text-xs font-medium hover:opacity-90 transition-opacity disabled:opacity-50"
              >
                {urlLoading ? <Loader2 className="h-3 w-3 animate-spin" /> : <Download className="h-3 w-3" />}
                {t("sd.conceptSets.urlImport")}
              </button>
              {urlError && <span className="text-xs text-destructive">{urlError}</span>}
            </div>
          )}

          {showManualForm && (
            <div className="flex items-center gap-2 rounded-md border border-border p-3">
              <input
                value={manualName}
                onChange={(e) => setManualName(e.target.value)}
                placeholder={t("sd.conceptSets.namePlaceholder")}
                className="flex-1 rounded-md border border-border bg-background px-3 py-1.5 text-sm focus:border-violet-500 focus:outline-none focus:ring-1 focus:ring-violet-500"
                onKeyDown={(e) => e.key === "Enter" && handleManualCreate()}
              />
              <button
                onClick={handleManualCreate}
                disabled={!manualName.trim()}
                className="inline-flex items-center gap-1 rounded-md bg-gray-900 dark:bg-gray-100 text-white dark:text-gray-900 px-3 py-1.5 text-xs font-medium hover:opacity-90 transition-opacity disabled:opacity-50"
              >
                <Plus className="h-3 w-3" />
                {t("sd.conceptSets.create")}
              </button>
            </div>
          )}
        </div>
      )}

      {/* Detail view: concept list for a specific set */}
      {detailSet ? (
        <div className="space-y-4">
          {/* Back + set name */}
          <div className="flex items-center gap-3">
            <button
              onClick={() => setDetailSetId(null)}
              className="rounded p-1 text-muted-foreground hover:text-foreground transition-colors"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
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
                <label className="block text-xs font-medium text-muted-foreground">{t("sd.conceptSets.retainedValueMin")}</label>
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
                <label className="block text-xs font-medium text-muted-foreground">{t("sd.conceptSets.retainedValueMax")}</label>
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

          {/* Concepts datatable */}
          <div className="rounded-lg border border-border bg-card overflow-hidden">
            {detailSet.expression.items.length === 0 && (
              <p className="px-6 py-8 text-sm text-muted-foreground italic text-center">
                {t("sd.conceptSets.empty")}
              </p>
            )}
            {detailSet.expression.items.length > 0 && (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-border bg-muted/30">
                      <th className="px-3 py-2 text-left font-medium text-muted-foreground">{t("sd.conceptSets.conceptName")}</th>
                      <th className="px-3 py-2 text-left font-medium text-muted-foreground w-28">{t("sd.conceptSets.vocabularyId")}</th>
                      <th className="px-3 py-2 text-left font-medium text-muted-foreground w-24">{t("sd.conceptSets.conceptCode")}</th>
                      <th className="px-3 py-2 text-left font-medium text-muted-foreground w-28">{t("sd.conceptSets.conceptId")}</th>
                      <th className="px-3 py-2 text-left font-medium text-muted-foreground w-28">{t("sd.conceptSets.domainId")}</th>
                      <th className="px-3 py-2 text-center font-medium text-muted-foreground w-16">{t("sd.conceptSets.included")}</th>
                      {!readOnly && <th className="w-8" />}
                    </tr>
                  </thead>
                  <tbody>
                    {detailSet.expression.items.map((item, idx) => (
                      <tr key={idx} className="border-b border-border last:border-b-0 hover:bg-muted/20">
                        <td className="px-3 py-1.5">
                          {!readOnly ? (
                            <input
                              value={item.concept.conceptName}
                              onChange={(e) => updateConceptInSet(detailSet.id, idx, "conceptName", e.target.value)}
                              className="w-full bg-transparent border border-border rounded px-1.5 py-0.5 text-xs focus:outline-none focus:border-violet-500"
                            />
                          ) : (
                            <span>{item.concept.conceptName}</span>
                          )}
                        </td>
                        <td className="px-3 py-1.5">
                          {!readOnly ? (
                            <input
                              value={item.concept.vocabularyId}
                              onChange={(e) => updateConceptInSet(detailSet.id, idx, "vocabularyId", e.target.value)}
                              className="w-full bg-transparent border border-border rounded px-1.5 py-0.5 text-xs focus:outline-none focus:border-violet-500"
                            />
                          ) : (
                            <span>{item.concept.vocabularyId}</span>
                          )}
                        </td>
                        <td className="px-3 py-1.5">
                          {!readOnly ? (
                            <input
                              value={item.concept.conceptCode || ""}
                              onChange={(e) => updateConceptInSet(detailSet.id, idx, "conceptCode", e.target.value)}
                              className="w-full bg-transparent border border-border rounded px-1.5 py-0.5 text-xs focus:outline-none focus:border-violet-500"
                            />
                          ) : (
                            <span>{item.concept.conceptCode}</span>
                          )}
                        </td>
                        <td className="px-3 py-1.5">
                          {!readOnly ? (
                            <input
                              type="text"
                              value={item.concept.conceptId || ""}
                              onChange={(e) => updateConceptInSet(detailSet.id, idx, "conceptId", e.target.value)}
                              className="w-full bg-transparent border border-border rounded px-1.5 py-0.5 text-xs focus:outline-none focus:border-violet-500"
                            />
                          ) : (
                            <span>{item.concept.conceptId}</span>
                          )}
                        </td>
                        <td className="px-3 py-1.5">
                          {!readOnly ? (
                            <input
                              value={item.concept.domainId}
                              onChange={(e) => updateConceptInSet(detailSet.id, idx, "domainId", e.target.value)}
                              className="w-full bg-transparent border border-border rounded px-1.5 py-0.5 text-xs focus:outline-none focus:border-violet-500"
                            />
                          ) : (
                            <span>{item.concept.domainId}</span>
                          )}
                        </td>
                        <td className="px-3 py-1.5 text-center">
                          {!readOnly ? (
                            <button
                              onClick={() => toggleConceptExcluded(detailSet.id, idx)}
                              className={`rounded p-0.5 transition-colors ${
                                item.isExcluded
                                  ? "text-destructive hover:text-destructive/80"
                                  : "text-emerald-600 hover:text-emerald-500"
                              }`}
                              title={item.isExcluded ? t("sd.conceptSets.excluded") : t("sd.conceptSets.included")}
                            >
                              {item.isExcluded ? <Ban className="h-3.5 w-3.5" /> : <Check className="h-3.5 w-3.5" />}
                            </button>
                          ) : (
                            <span>
                              {item.isExcluded
                                ? <Ban className="h-3.5 w-3.5 text-destructive inline" />
                                : <Check className="h-3.5 w-3.5 text-emerald-600 inline" />}
                            </span>
                          )}
                        </td>
                        {!readOnly && (
                          <td className="px-1 py-1.5">
                            <button
                              onClick={() => removeConceptFromSet(detailSet.id, idx)}
                              className="rounded p-0.5 text-muted-foreground hover:text-destructive transition-colors"
                              title={t("sd.conceptSets.removeConcept")}
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {!readOnly && (
              <div className="px-3 py-2 border-t border-border">
                <button
                  onClick={() => addConceptToSet(detailSet.id)}
                  className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-muted-foreground hover:text-foreground hover:bg-accent transition-colors"
                >
                  <Plus className="h-3 w-3" />
                  {t("sd.conceptSets.addConcept")}
                </button>
              </div>
            )}
          </div>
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
                            <button
                              onClick={(e) => { e.stopPropagation(); removeConceptSet(cs.id); }}
                              className="rounded p-1 text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors"
                              title={t("sd.conceptSets.removeSet")}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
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
    </div>
  );
}
