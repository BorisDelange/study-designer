import { useCallback, useEffect, useState } from "react";
import { useStudyDesigner } from "../context/StudyDesignerContext";
import DictionarySelector from "./DictionarySelector";
import ConceptSetPickerCatalog from "./ConceptSetPickerCatalog";
import ConceptSetPickerDetail, { type PickerDetailTab } from "./ConceptSetPickerDetail";
import ReviewStatusBadge, { reviewStatusLabel } from "../vocabularies/ReviewStatusBadge";
import { fetchResolvedConcepts, getConceptSetName } from "@/lib/study-designer/concept-sets";
import { fileStem, resolvedBaseUrl, type DataDictionary } from "@/lib/study-designer/vocabularies/dictionary-content";
import { listDictionaryConceptSets } from "@/lib/study-designer/vocabularies/vocabulary-store";
import type { ConceptSet, ConceptSetItem } from "@/lib/study-designer/types";
import { AlertTriangle, ArrowLeft, Check, ListChecks, Loader2, Plus, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DialogShell } from "@/components/ui/dialog-shell";

interface ConceptSetPickerProps {
  open: boolean;
  onClose: () => void;
  onSelect: (set: ConceptSet) => void;
  locale: string;
  alreadyAddedIds?: Set<string>;
  mode?: "add-multiple" | "pick-one";
}

/**
 * Adds concept sets of an installed data dictionary to the protocol: the dictionaries, then
 * one dictionary's sets (`ConceptSetPickerCatalog`), then a set's detail (`ConceptSetPickerDetail`).
 */
export default function ConceptSetPicker({
  open,
  onClose,
  onSelect,
  locale,
  alreadyAddedIds,
  mode = "add-multiple",
}: ConceptSetPickerProps) {
  const { t } = useStudyDesigner();

  const [activeDictionary, setActiveDictionary] = useState<DataDictionary | null>(null);
  // Set id → the name of its resolved-concepts file (`concept_sets_resolved/<name>.json`).
  const [resolvedKeys, setResolvedKeys] = useState<Map<string, string>>(new Map());
  const [catalog, setCatalog] = useState<ConceptSet[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [addingIds, setAddingIds] = useState<Set<string>>(new Set());
  // Sets added with their expression's items because their resolved list could not be loaded.
  const [unresolved, setUnresolved] = useState<string[]>([]);

  const [infoSet, setInfoSet] = useState<ConceptSet | null>(null);
  const [detailTab, setDetailTab] = useState<PickerDetailTab>("details");
  const [resolvedConcepts, setResolvedConcepts] = useState<ConceptSetItem[]>([]);
  const [resolvedLoading, setResolvedLoading] = useState(false);
  const [resolvedError, setResolvedError] = useState(false);

  function backToDictionaries() {
    setActiveDictionary(null);
    setCatalog([]);
    setError("");
    setSelectMode(false);
    setSelectedIds(new Set());
    setInfoSet(null);
    setDetailTab("details");
    setResolvedConcepts([]);
  }

  useEffect(() => {
    if (!open) {
      backToDictionaries();
      setUnresolved([]);
    }
  }, [open]);

  async function handleSelectDictionary(dictionary: DataDictionary) {
    setActiveDictionary(dictionary);
    setLoading(true);
    setError("");
    try {
      const stored = await listDictionaryConceptSets(dictionary.id);
      setCatalog(stored.map((s) => s.set));
      setResolvedKeys(new Map(stored.map((s) => [s.set.id, fileStem(s.sourcePath)])));
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : t("sd.conceptSets.detail.errorLoading"));
    } finally {
      setLoading(false);
    }
  }

  /**
   * The concepts a set brings to the protocol: its resolved list when the
   * dictionary's repository publishes one (INDICATE's `concept_sets_resolved/`,
   * fetched when the user adds or opens the set), else its expression's items.
   */
  async function conceptsOf(set: ConceptSet): Promise<ConceptSetItem[]> {
    const base = activeDictionary ? resolvedBaseUrl(activeDictionary) : null;
    if (!base) return set.expression.items;
    return fetchResolvedConcepts(resolvedKeys.get(set.id) ?? set.id, base);
  }

  // The set keeps the name of the dictionary it comes from: the Concept sets page shows it.
  const fromDictionary = (set: ConceptSet): ConceptSet => (activeDictionary ? { ...set, dictionary: activeDictionary.name } : set);

  /** Adds a set with its resolved concepts; when they cannot be loaded, with its expression's items, and says so. */
  async function addSet(set: ConceptSet): Promise<boolean> {
    try {
      const resolved = await conceptsOf(set);
      onSelect(fromDictionary({ ...set, expression: { items: resolved } }));
      return true;
    } catch {
      onSelect(fromDictionary(set));
      setUnresolved((prev) => [...prev, getConceptSetName(set, locale)]);
      return false;
    }
  }

  const handleAdd = useCallback(
    async (set: ConceptSet) => {
      setAddingIds((prev) => new Set(prev).add(set.id));
      const resolved = await addSet(set);
      setAddingIds((prev) => {
        const next = new Set(prev);
        next.delete(set.id);
        return next;
      });
      // A set added without its resolved list keeps the picker open, so its notice is read.
      if (mode === "pick-one" && resolved) onClose();
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [activeDictionary, resolvedKeys, mode, onClose, onSelect, locale],
  );

  async function handleAddSelected() {
    for (const id of selectedIds) {
      const set = catalog.find((s) => s.id === id);
      if (set && !alreadyAddedIds?.has(set.id)) await addSet(set);
    }
    setSelectedIds(new Set());
    setSelectMode(false);
  }

  const handleShowInfo = useCallback(
    async (set: ConceptSet) => {
      setInfoSet(set);
      setDetailTab("details");
      setResolvedConcepts([]);
      setResolvedError(false);
      setResolvedLoading(true);
      try {
        setResolvedConcepts(await conceptsOf(set));
      } catch {
        setResolvedError(true);
      } finally {
        setResolvedLoading(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [activeDictionary, resolvedKeys],
  );

  const addedIds = alreadyAddedIds ?? new Set<string>();
  const title = !activeDictionary
    ? t("sd.conceptSets.addFromCatalog")
    : infoSet
      ? getConceptSetName(infoSet, locale)
      : activeDictionary.name;

  return (
    <DialogShell
      open={open}
      onOpenChange={(next) => { if (!next) onClose(); }}
      kind="workbench"
      className="sm:max-w-6xl"
      contentClassName="flex flex-col gap-3"
      title={title}
    >
      {activeDictionary && (
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <Button
            variant="ghost"
            size="sm"
            className="gap-1"
            onClick={() => (infoSet ? setInfoSet(null) : backToDictionaries())}
          >
            <ArrowLeft size={14} />
            {infoSet ? t("sd.conceptSets.detail.backToList") : t("sd.dictionary.backToDictionaries")}
          </Button>
          {infoSet?.metadata?.reviewStatus && (
            <ReviewStatusBadge status={infoSet.metadata.reviewStatus} label={reviewStatusLabel(infoSet.metadata.reviewStatus, t)} />
          )}
          {infoSet?.metadata?.version && <Badge variant="outline">v{infoSet.metadata.version}</Badge>}
          <div className="ml-auto flex items-center gap-2">
            {!infoSet && !loading && !error && (
              <>
                <Button
                  variant={selectMode ? "secondary" : "ghost"}
                  size="sm"
                  className="gap-1"
                  aria-pressed={selectMode}
                  onClick={() => {
                    setSelectMode(!selectMode);
                    setSelectedIds(new Set());
                  }}
                >
                  <ListChecks size={14} />
                  {t("sd.conceptSets.selectMode")}
                </Button>
                {selectMode && selectedIds.size > 0 && (
                  <Button size="sm" className="gap-1" onClick={handleAddSelected}>
                    <Plus size={14} />
                    {t("sd.conceptSets.addSelected")} ({selectedIds.size})
                  </Button>
                )}
              </>
            )}
            {infoSet && !addedIds.has(infoSet.id) && (
              <Button size="sm" className="gap-1" onClick={() => handleAdd(infoSet)} disabled={addingIds.has(infoSet.id)}>
                {addingIds.has(infoSet.id) ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />}
                {t("sd.conceptSets.add")}
              </Button>
            )}
            {infoSet && addedIds.has(infoSet.id) && (
              <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-medium text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400">
                <Check className="h-3 w-3" />
                {t("sd.conceptSets.added")}
              </span>
            )}
          </div>
        </div>
      )}

      {unresolved.length > 0 && (
        <div role="status" className="flex shrink-0 items-start gap-2 rounded-md border border-warning/40 bg-warning/5 p-3 text-sm">
          <AlertTriangle size={16} className="mt-0.5 shrink-0 text-warning" />
          <p className="min-w-0 flex-1">{t("sd.conceptSets.detail.resolvedFailed").replace("{name}", unresolved.join(", "))}</p>
          <Button variant="ghost" size="icon-xs" aria-label={t("sd.dialog.close")} onClick={() => setUnresolved([])}>
            <X />
          </Button>
        </div>
      )}

      {!activeDictionary && (
        <div className="p-2">
          <DictionarySelector onSelectDictionary={handleSelectDictionary} t={t} locale={locale} />
        </div>
      )}

      {activeDictionary && !infoSet && (
        <>
          {loading && (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
              <span className="ml-2 text-sm text-muted-foreground">{t("sd.loading")}</span>
            </div>
          )}
          {error && <div className="p-4 text-sm text-destructive">{error}</div>}
          {!loading && !error && (
            <ConceptSetPickerCatalog
              key={activeDictionary.id}
              catalog={catalog}
              locale={locale}
              t={t}
              selected={selectMode ? selectedIds : null}
              onSelectedChange={setSelectedIds}
              addedIds={addedIds}
              addingIds={addingIds}
              onAdd={handleAdd}
              onOpen={handleShowInfo}
            />
          )}
        </>
      )}

      {activeDictionary && infoSet && (
        <ConceptSetPickerDetail
          set={infoSet}
          locale={locale}
          t={t}
          tab={detailTab}
          onTabChange={setDetailTab}
          concepts={resolvedConcepts}
          loading={resolvedLoading}
          error={resolvedError}
        />
      )}
    </DialogShell>
  );
}
