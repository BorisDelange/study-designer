import { useState, useEffect, useCallback, useRef, useMemo } from "react";
import { useStudyDesigner } from "../context/StudyDesignerContext";
import DictionarySelector from "./DictionarySelector";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import rehypeRaw from "rehype-raw";
import {
  fetchResolvedConcepts,
  getConceptSetName,
  getConceptSetCategory,
  getConceptSetSubcategory,
  getConceptSetOrganization,
} from "@/lib/study-designer/concept-sets";
import { fileStem, resolvedBaseUrl, type DataDictionary } from "@/lib/study-designer/vocabularies/dictionary-content";
import { listDictionaryConceptSets } from "@/lib/study-designer/vocabularies/vocab-db";
import type { ConceptSet, ConceptSetItem } from "@/lib/study-designer/types";
import {
  X,
  Loader2,
  ArrowLeft,
  Plus,
  Check,
  ListChecks,
  ChevronUp,
  ChevronDown,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { FILTER_INPUT_CLASS } from "@/components/ui/data-table";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";

type DetailTab = "details" | "concepts" | "description";

interface ConceptSetPickerProps {
  open: boolean;
  onClose: () => void;
  onSelect: (set: ConceptSet) => void;
  locale: string;
  alreadyAddedIds?: Set<string>;
  mode?: "add-multiple" | "pick-one";
}

type SortField = "name" | "category" | "subcategory" | "count";
type SortDir = "asc" | "desc";

/** Search score: tries substring first (best), then word-based, then fuzzy. Returns null if no match. Lower = better. */
function searchScore(target: string, query: string): number | null {
  const t = target.toLowerCase().trim();
  const q = query.toLowerCase().trim();
  if (q.length === 0) return 0;

  // 1. Exact substring match — best score (can be negative = very good)
  const subIdx = t.indexOf(q);
  if (subIdx !== -1) {
    const bonus = subIdx === 0 ? -2 : " _-/(".includes(t[subIdx - 1]) ? -1 : 0;
    return bonus + (t.length - q.length) * 0.05;
  }

  // 2. Word-based match: all query words appear in target
  const queryWords = q.split(/\s+/).filter(Boolean);
  if (queryWords.length > 1) {
    const allWordsMatch = queryWords.every((w) => t.includes(w));
    if (allWordsMatch) return 5 + (t.length - q.length) * 0.05;
  }

  // 3. Fuzzy: all query chars must appear in order (skip spaces)
  let score = 0;
  let ti = 0;
  let prevMatchIdx = -1;

  for (let qi = 0; qi < q.length; qi++) {
    const ch = q[qi];
    if (ch === " ") continue;
    const found = t.indexOf(ch, ti);
    if (found === -1) return null; // no match

    const gap = found - (prevMatchIdx + 1);
    score += gap;

    if (found === 0 || " _-/".includes(t[found - 1])) {
      score -= 1;
    }

    prevMatchIdx = found;
    ti = found + 1;
  }

  score += 10 + (t.length - q.length) * 0.1;
  return score;
}

const REVIEW_STATUS_STYLES: Record<string, string> = {
  draft: "border-gray-300 dark:border-gray-600 bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-400",
  pending_review: "border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-400",
  approved: "border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400",
  needs_revision: "border-red-300 dark:border-red-700 bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-400",
  deprecated: "border-gray-400 dark:border-gray-600 bg-gray-200 dark:bg-gray-800 text-gray-500 dark:text-gray-500",
};

function ReviewStatusBadge({ status, t }: { status: string; t: (key: string) => string }) {
  const style = REVIEW_STATUS_STYLES[status] ?? "border-gray-300 bg-gray-100 text-gray-600";
  const key = `sd.conceptSets.reviewStatus.${status}` as any;
  const label = t(key);
  // One line, cut when the column is too narrow; the whole status on hover.
  return (
    <TooltipProvider delayDuration={300}>
    <Tooltip>
      <TooltipTrigger asChild>
        <span className={`inline-flex max-w-full items-center whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-semibold ${style}`}>
          <span className="truncate">{label}</span>
        </span>
      </TooltipTrigger>
      <TooltipContent side="top">{label}</TooltipContent>
    </Tooltip>
    </TooltipProvider>
  );
}

function MultiSelectDropdown({
  options,
  selected,
  onChange,
  open,
  setOpen,
  placeholder,
  countLabel = (n) => `${n} selected`,
}: {
  options: string[];
  selected: string[];
  onChange: (v: string[]) => void;
  open: boolean;
  setOpen: (v: boolean) => void;
  placeholder: string;
  /** "3 sélectionnés", when more than one option is picked. */
  countLabel?: (count: number) => string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [search, setSearch] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    function handleClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [open, setOpen]);

  useEffect(() => {
    if (open) {
      setSearch("");
      setTimeout(() => searchRef.current?.focus(), 0);
    }
  }, [open]);

  function toggle(val: string) {
    if (selected.includes(val)) {
      onChange(selected.filter((v) => v !== val));
    } else {
      onChange([...selected, val]);
    }
  }

  const filteredOptions = search
    ? options.filter((o) => o.toLowerCase().includes(search.toLowerCase()))
    : options;

  return (
    <div ref={ref} className="relative">
      <div className="flex items-center">
        <button
          type="button"
          onClick={() => setOpen(!open)}
          className={cn(FILTER_INPUT_CLASS, "truncate pr-5 text-left")}
        >
          {selected.length === 0 ? (
            <span className="text-muted-foreground">{placeholder}</span>
          ) : (
            <span className="text-foreground">{selected.length === 1 ? selected[0] : countLabel(selected.length)}</span>
          )}
        </button>
        {selected.length > 0 && (
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); onChange([]); }}
            className="absolute right-1 p-0.5 text-muted-foreground hover:text-foreground"
          >
            <X className="h-3 w-3" />
          </button>
        )}
      </div>
      {open && (
        <div className="absolute z-50 mt-0.5 w-64 rounded-md border border-border bg-card shadow-lg">
          <div className="px-2 py-1.5 border-b border-border">
            <input
              ref={searchRef}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={placeholder}
              className={FILTER_INPUT_CLASS}
            />
          </div>
          <div className="max-h-44 overflow-y-auto">
          {filteredOptions.length === 0 && (
            <div className="px-2 py-1.5 text-xs text-muted-foreground italic">—</div>
          )}
          {filteredOptions.map((opt) => (
            <label
              key={opt}
              className="flex items-center gap-2 px-2 py-1 text-xs hover:bg-accent cursor-pointer"
            >
              <input
                type="checkbox"
                checked={selected.includes(opt)}
                onChange={() => toggle(opt)}
                className="h-3 w-3 rounded border-border accent-violet-600"
              />
              <span className="truncate text-foreground">{opt}</span>
            </label>
          ))}
          </div>
        </div>
      )}
    </div>
  );
}

export default function ConceptSetPicker({
  open,
  onClose,
  onSelect,
  locale,
  alreadyAddedIds,
  mode = "add-multiple",
}: ConceptSetPickerProps) {
  const { t } = useStudyDesigner();

  // View state
  const [view, setView] = useState<"dictionaries" | "catalog">("dictionaries");
  const [activeDictionary, setActiveDictionary] = useState<DataDictionary | null>(null);
  // Set id → the name of its resolved-concepts file (`concept_sets_resolved/<name>.json`).
  const [resolvedKeys, setResolvedKeys] = useState<Map<string, string>>(new Map());

  // Catalog data
  const [catalog, setCatalog] = useState<ConceptSet[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  // Column filters
  const [filterCategories, setFilterCategories] = useState<string[]>([]);
  const [filterSubcategories, setFilterSubcategories] = useState<string[]>([]);
  const [filterName, setFilterName] = useState("");
  // null: the default, every status but Deprecated; else the statuses picked (none picked: all).
  const [filterStatuses, setFilterStatuses] = useState<string[] | null>(null);
  const [catDropdownOpen, setCatDropdownOpen] = useState(false);
  const [subcatDropdownOpen, setSubcatDropdownOpen] = useState(false);
  const [statusDropdownOpen, setStatusDropdownOpen] = useState(false);

  // Sort
  const [sortField, setSortField] = useState<SortField>("name");
  const [sortDir, setSortDir] = useState<SortDir>("asc");

  // Multi-select
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const lastClickedIdx = useRef<number | null>(null);

  // Detail view
  const [infoSet, setInfoSet] = useState<ConceptSet | null>(null);
  const [detailTab, setDetailTab] = useState<DetailTab>("details");
  const [resolvedConcepts, setResolvedConcepts] = useState<ConceptSetItem[]>([]);
  const [resolvedLoading, setResolvedLoading] = useState(false);
  const [resolvedError, setResolvedError] = useState("");

  // Reset on close/open
  useEffect(() => {
    if (!open) {
      setView("dictionaries");
      setActiveDictionary(null);
      setCatalog([]);
      setError("");
      setFilterCategories([]);      setFilterStatuses(null);
      setFilterSubcategories([]);
      setFilterName("");
      setSelectMode(false);
      setSelectedIds(new Set());
      setInfoSet(null);
      setDetailTab("details");
      setResolvedConcepts([]);
      lastClickedIdx.current = null;
    }
  }, [open]);

  // Load the dictionary's concept sets from this browser's store
  async function handleSelectDictionary(dictionary: DataDictionary) {
    setActiveDictionary(dictionary);
    setView("catalog");
    setLoading(true);
    setError("");
    try {
      const stored = await listDictionaryConceptSets(dictionary.id);
      setCatalog(stored.map((s) => s.set));
      setResolvedKeys(new Map(stored.map((s) => [s.set.id, fileStem(s.sourcePath)])));
    } catch (e: any) {
      setError(e.message || "Failed to load catalog");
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

  function handleBackToDictionaries() {
    setView("dictionaries");
    setActiveDictionary(null);
    setCatalog([]);
    setFilterCategories([]);    setFilterStatuses(null);
    setFilterSubcategories([]);
    setFilterName("");
    setSelectMode(false);
    setSelectedIds(new Set());
    setInfoSet(null);
    setDetailTab("details");
    lastClickedIdx.current = null;
  }

  // Extract unique categories and subcategories
  const uniqueCategories = useMemo(() => {
    const cats = new Set<string>();
    catalog.forEach((s) => {
      const cat = getConceptSetCategory(s, locale);
      if (cat) cats.add(cat);
    });
    return [...cats].sort((a, b) => a.localeCompare(b, locale));
  }, [catalog, locale]);

  // A set's review status, "none" when it has none, and its label in the filter and the column.
  const statusOf = (set: ConceptSet) => set.metadata?.reviewStatus || "none";
  const statusLabelOf = (status: string) =>
    status === "none" ? t("sd.dictionaries.noStatus") : t(`sd.conceptSets.reviewStatus.${status}` as any);
  const uniqueStatusLabels = useMemo(
    () => [...new Set(catalog.map(statusOf))].map(statusLabelOf).sort((a, b) => a.localeCompare(b, locale)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [catalog, locale, t],
  );
  const shownStatusLabels = filterStatuses ?? uniqueStatusLabels.filter((l) => l !== statusLabelOf("deprecated"));

  const uniqueSubcategories = useMemo(() => {
    const subcats = new Set<string>();
    catalog.forEach((s) => {
      const subcat = getConceptSetSubcategory(s, locale);
      if (subcat) subcats.add(subcat);
    });
    return [...subcats].sort((a, b) => a.localeCompare(b, locale));
  }, [catalog, locale]);

  // Filtering (substring + fuzzy on name, searches localized name, original name, category, subcategory)
  const fuzzyScores = useMemo(() => {
    const trimmed = filterName.trim();
    if (!trimmed) return new Map<string, number>();
    const scores = new Map<string, number>();
    for (const s of catalog) {
      const candidates = [
        getConceptSetName(s, locale),
        s.name,
        getConceptSetCategory(s, locale),
        getConceptSetSubcategory(s, locale),
      ];
      let best: number | null = null;
      for (const c of candidates) {
        if (!c) continue;
        const sc = searchScore(c, trimmed);
        if (sc !== null && (best === null || sc < best)) best = sc;
      }
      if (best !== null) scores.set(s.id, best);
    }
    return scores;
  }, [catalog, filterName, locale]);

  const filtered = catalog.filter((s) => {
    const cat = getConceptSetCategory(s, locale);
    const subcat = getConceptSetSubcategory(s, locale);
    const nameMatch = !filterName.trim() || fuzzyScores.has(s.id);
    const statusMatch = filterStatuses === null
      ? statusOf(s) !== "deprecated"
      : filterStatuses.length === 0 || filterStatuses.includes(statusLabelOf(statusOf(s)));
    return (
      nameMatch &&
      statusMatch &&
      (filterCategories.length === 0 || filterCategories.includes(cat)) &&
      (filterSubcategories.length === 0 || filterSubcategories.includes(subcat))
    );
  });

  // Sorting — when fuzzy-filtering by name, sort by relevance first
  const sorted = [...filtered].sort((a, b) => {
    // If there's a fuzzy query active, sort by fuzzy score (best match first)
    if (filterName.trim()) {
      const sa = fuzzyScores.get(a.id) ?? Infinity;
      const sb = fuzzyScores.get(b.id) ?? Infinity;
      if (sa !== sb) return sa - sb;
    }

    let va = "";
    let vb = "";
    switch (sortField) {
      case "name":
        va = getConceptSetName(a, locale);
        vb = getConceptSetName(b, locale);
        break;
      case "category":
        va = getConceptSetCategory(a, locale);
        vb = getConceptSetCategory(b, locale);
        break;
      case "subcategory":
        va = getConceptSetSubcategory(a, locale);
        vb = getConceptSetSubcategory(b, locale);
        break;
      case "count":
        return sortDir === "asc"
          ? a.expression.items.length - b.expression.items.length
          : b.expression.items.length - a.expression.items.length;
    }
    const cmp = va.localeCompare(vb, locale);
    return sortDir === "asc" ? cmp : -cmp;
  });

  function handleSort(field: SortField) {
    if (sortField === field) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortField(field);
      setSortDir("asc");
    }
  }

  const SortIcon = ({ field }: { field: SortField }) => {
    if (sortField !== field) return null;
    return sortDir === "asc" ? (
      <ChevronUp className="h-3 w-3 inline ml-0.5" />
    ) : (
      <ChevronDown className="h-3 w-3 inline ml-0.5" />
    );
  };

  // The set keeps the name of the dictionary it comes from: the Concept sets page shows it.
  const fromDictionary = (set: ConceptSet): ConceptSet => (activeDictionary ? { ...set, dictionary: activeDictionary.name } : set);

  // Add single set — fetch resolved concepts first
  const [addingIds, setAddingIds] = useState<Set<string>>(new Set());

  async function handleAdd(set: ConceptSet) {
    setAddingIds((prev) => new Set(prev).add(set.id));
    try {
      const resolved = await conceptsOf(set);
      const enrichedSet: ConceptSet = {
        ...set,
        expression: { items: resolved },
      };
      onSelect(fromDictionary(enrichedSet));
      if (mode === "pick-one") {
        onClose();
      }
    } catch {
      // Fallback: add with catalog items if resolved fetch fails
      onSelect(fromDictionary(set));
    } finally {
      setAddingIds((prev) => {
        const next = new Set(prev);
        next.delete(set.id);
        return next;
      });
    }
  }

  // Multi-select row click — simple toggle, Shift for range
  const handleRowClick = useCallback(
    (setId: string, idx: number, e: React.MouseEvent) => {
      if (!selectMode) return;
      setSelectedIds((prev) => {
        const next = new Set(prev);
        if (e.shiftKey && lastClickedIdx.current !== null) {
          const start = Math.min(lastClickedIdx.current, idx);
          const end = Math.max(lastClickedIdx.current, idx);
          for (let i = start; i <= end; i++) {
            next.add(sorted[i].id);
          }
        } else {
          // Toggle: add if not present, remove if present
          if (next.has(setId)) next.delete(setId);
          else next.add(setId);
        }
        lastClickedIdx.current = idx;
        return next;
      });
    },
    [selectMode, sorted],
  );

  // Add all selected — fetch resolved concepts for each
  async function handleAddSelected() {
    for (const id of selectedIds) {
      const set = catalog.find((s) => s.id === id);
      if (set && !alreadyAddedIds?.has(set.id)) {
        try {
          const resolved = await conceptsOf(set);
          onSelect(fromDictionary({ ...set, expression: { items: resolved } }));
        } catch {
          onSelect(fromDictionary(set));
        }
      }
    }
    setSelectedIds(new Set());
    setSelectMode(false);
  }

  // Detail view
  async function handleShowInfo(set: ConceptSet) {
    setInfoSet(set);
    setDetailTab("details");
    setResolvedConcepts([]);
    setResolvedError("");
    setResolvedLoading(true);
    try {
      const items = await conceptsOf(set);
      setResolvedConcepts(items);
    } catch (e: any) {
      setResolvedError(e.message || "Failed to load");
    } finally {
      setResolvedLoading(false);
    }
  }

  if (!open) return null;

  const addedIds = alreadyAddedIds ?? new Set<string>();

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />
      <div className="relative w-full max-w-6xl mx-4 h-[85vh] flex flex-col rounded-lg border border-border bg-card shadow-xl">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-border shrink-0">
          <div className="flex items-center gap-2">
            {(view === "catalog" && !infoSet) && (
              <button
                onClick={handleBackToDictionaries}
                className="rounded p-1 text-muted-foreground hover:text-foreground transition-colors"
                title={t("sd.dictionary.backToDictionaries")}
              >
                <ArrowLeft className="h-4 w-4" />
              </button>
            )}
            {(view === "catalog" && infoSet) && (
              <button
                onClick={() => setInfoSet(null)}
                className="rounded p-1 text-muted-foreground hover:text-foreground transition-colors"
                title={t("sd.conceptSets.detail.backToList")}
              >
                <ArrowLeft className="h-4 w-4" />
              </button>
            )}
            <h3 className="text-sm font-semibold text-foreground">
              {view === "dictionaries"
                ? t("sd.conceptSets.addFromCatalog")
                : infoSet
                  ? getConceptSetName(infoSet, locale)
                  : activeDictionary?.name}
            </h3>
            {infoSet && infoSet.metadata?.reviewStatus && (
              <ReviewStatusBadge status={infoSet.metadata.reviewStatus} t={t} />
            )}
            {infoSet && infoSet.metadata?.version && (
              <span className="inline-flex items-center rounded-full border border-border bg-muted px-2.5 py-0.5 text-[11px] font-semibold text-muted-foreground">
                v{infoSet.metadata.version}
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            {view === "catalog" && !infoSet && (
              <>
                <button
                  onClick={() => {
                    setSelectMode(!selectMode);
                    setSelectedIds(new Set());
                  }}
                  className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                    selectMode
                      ? "bg-accent text-foreground"
                      : "text-muted-foreground hover:text-foreground hover:bg-accent"
                  }`}
                >
                  <ListChecks className="h-3.5 w-3.5" />
                  {t("sd.conceptSets.selectMode")}
                </button>
                {selectMode && selectedIds.size > 0 && (
                  <button
                    onClick={handleAddSelected}
                    className="inline-flex items-center gap-1 rounded-md bg-gray-900 dark:bg-gray-100 text-white dark:text-gray-900 px-2.5 py-1 text-xs font-medium hover:opacity-90 transition-opacity"
                  >
                    <Plus className="h-3 w-3" />
                    {t("sd.conceptSets.addSelected")} ({selectedIds.size})
                  </button>
                )}
              </>
            )}
            {infoSet && !addedIds.has(infoSet.id) && (
              <button
                onClick={() => handleAdd(infoSet)}
                disabled={addingIds.has(infoSet.id)}
                className="inline-flex items-center gap-1 rounded-md bg-gray-900 dark:bg-gray-100 text-white dark:text-gray-900 px-2.5 py-1 text-xs font-medium hover:opacity-90 transition-opacity disabled:opacity-50"
              >
                {addingIds.has(infoSet.id) ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  <Plus className="h-3 w-3" />
                )}
                {t("sd.conceptSets.add")}
              </button>
            )}
            {infoSet && addedIds.has(infoSet.id) && (
              <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-100 dark:bg-emerald-900/30 px-2.5 py-1 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                <Check className="h-3 w-3" />
                {t("sd.conceptSets.added")}
              </span>
            )}
            <button
              onClick={onClose}
              className="rounded p-1 text-muted-foreground hover:text-foreground"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-hidden flex flex-col">
          {view === "dictionaries" && (
            <div className="p-6">
              <DictionarySelector
                onSelectDictionary={handleSelectDictionary}
                t={t}
                locale={locale}
              />
            </div>
          )}

          {view === "catalog" && !infoSet && (
            <>
              {loading && (
                <div className="flex items-center justify-center py-12">
                  <Loader2 className="h-5 w-5 text-muted-foreground animate-spin" />
                  <span className="ml-2 text-sm text-muted-foreground">
                    {t("sd.loading")}
                  </span>
                </div>
              )}
              {error && (
                <div className="p-4 text-sm text-destructive">{error}</div>
              )}
              {!loading && !error && (
                <div className="flex-1 overflow-auto">
                  <table className="w-full text-xs table-fixed">
                    <thead className="sticky top-0 bg-card z-10">
                      <tr className="border-b border-border">
                        {selectMode && <th className="w-8 px-2 py-1.5" />}
                        <th className="w-[18%] px-3 py-1.5 text-left">
                          <button
                            onClick={() => handleSort("category")}
                            className="font-medium text-muted-foreground hover:text-foreground"
                          >
                            {t("sd.conceptSets.category")}
                            <SortIcon field="category" />
                          </button>
                        </th>
                        <th className="w-[18%] px-3 py-1.5 text-left">
                          <button
                            onClick={() => handleSort("subcategory")}
                            className="font-medium text-muted-foreground hover:text-foreground"
                          >
                            {t("sd.conceptSets.subcategory")}
                            <SortIcon field="subcategory" />
                          </button>
                        </th>
                        <th className="px-3 py-1.5 text-left">
                          <button
                            onClick={() => handleSort("name")}
                            className="font-medium text-muted-foreground hover:text-foreground"
                          >
                            {t("sd.conceptSets.name")}
                            <SortIcon field="name" />
                          </button>
                        </th>
                        <th className="w-44 px-3 py-1.5 text-left font-medium text-muted-foreground">
                          {t("sd.dictionaries.colStatus")}
                        </th>
                        <th className="w-24 px-3 py-1.5 text-right whitespace-nowrap">
                          <button
                            onClick={() => handleSort("count")}
                            className="font-medium text-muted-foreground hover:text-foreground"
                          >
                            {t("sd.conceptSets.conceptCount")}
                            <SortIcon field="count" />
                          </button>
                        </th>
                        <th className="w-24 px-3 py-1.5 text-center">
                          Actions
                        </th>
                      </tr>
                      {/* Column filters */}
                      <tr className="border-b border-border bg-muted/30">
                        {selectMode && <td className="px-2 py-1" />}
                        <td className="px-3 py-1">
                          <MultiSelectDropdown
                            options={uniqueCategories}
                            selected={filterCategories}
                            onChange={setFilterCategories}
                            open={catDropdownOpen}
                            setOpen={(v) => { setCatDropdownOpen(v); if (v) { setSubcatDropdownOpen(false); setStatusDropdownOpen(false); } }}
                            placeholder={t("sd.conceptSets.filterPlaceholder")}
                            countLabel={(n) => t("sd.conceptSets.filterSelected").replace("{count}", String(n))}
                          />
                        </td>
                        <td className="px-3 py-1">
                          <MultiSelectDropdown
                            options={uniqueSubcategories}
                            selected={filterSubcategories}
                            onChange={setFilterSubcategories}
                            open={subcatDropdownOpen}
                            setOpen={(v) => { setSubcatDropdownOpen(v); if (v) { setCatDropdownOpen(false); setStatusDropdownOpen(false); } }}
                            placeholder={t("sd.conceptSets.filterPlaceholder")}
                            countLabel={(n) => t("sd.conceptSets.filterSelected").replace("{count}", String(n))}
                          />
                        </td>
                        <td className="px-3 py-1">
                          <input
                            value={filterName}
                            onChange={(e) => setFilterName(e.target.value)}
                            placeholder={t("sd.conceptSets.filterPlaceholder")}
                            className={FILTER_INPUT_CLASS}
                          />
                        </td>
                        <td className="px-3 py-1" data-testid="status-filter">
                          <MultiSelectDropdown
                            options={uniqueStatusLabels}
                            selected={shownStatusLabels}
                            onChange={setFilterStatuses}
                            open={statusDropdownOpen}
                            setOpen={(v) => { setStatusDropdownOpen(v); if (v) { setCatDropdownOpen(false); setSubcatDropdownOpen(false); } }}
                            placeholder={t("sd.conceptSets.filterPlaceholder")}
                            countLabel={(n) => t("sd.conceptSets.filterSelected").replace("{count}", String(n))}
                          />
                        </td>
                        <td className="px-3 py-1" />
                        <td className="px-3 py-1" />
                      </tr>
                    </thead>
                    <tbody>
                      {sorted.length === 0 && (
                        <tr>
                          <td
                            colSpan={selectMode ? 7 : 6}
                            className="px-4 py-6 text-center text-sm text-muted-foreground italic"
                          >
                            {t("sd.noResults")}
                          </td>
                        </tr>
                      )}
                      {sorted.map((set, idx) => {
                        const isAdded = addedIds.has(set.id);
                        const isSelected = selectedIds.has(set.id);
                        return (
                          <tr
                            key={set.id}
                            onClick={(e) => {
                              if (selectMode) {
                                handleRowClick(set.id, idx, e);
                              } else {
                                handleShowInfo(set);
                              }
                            }}
                            className={`border-b border-border last:border-b-0 transition-colors cursor-pointer ${
                              isSelected
                                ? "bg-violet-50 dark:bg-violet-950/40"
                                : "hover:bg-muted/20"
                            }`}
                          >
                            {selectMode && (
                              <td className="px-2 py-1.5 text-center">
                                <input
                                  type="checkbox"
                                  checked={isSelected}
                                  onChange={() => {}}
                                  className="h-3.5 w-3.5 rounded border-border accent-violet-600"
                                />
                              </td>
                            )}
                            <td className="px-3 py-1.5 text-muted-foreground truncate">
                              {getConceptSetCategory(set, locale)}
                            </td>
                            <td className="px-3 py-1.5 text-muted-foreground truncate">
                              {getConceptSetSubcategory(set, locale)}
                            </td>
                            <td className="px-3 py-1.5 font-medium text-foreground truncate">
                              {getConceptSetName(set, locale)}
                            </td>
                            <td className="max-w-0 px-3 py-1.5">
                              {set.metadata?.reviewStatus && <ReviewStatusBadge status={set.metadata.reviewStatus} t={t} />}
                            </td>
                            <td className="px-3 py-1.5 text-right text-muted-foreground">
                              {set.expression.items.length}
                            </td>
                            <td className="px-3 py-1.5">
                              <div className="flex items-center justify-center gap-1">
                                {isAdded ? (
                                  <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-100 dark:bg-emerald-900/30 px-2 py-0.5 text-[10px] font-medium text-emerald-700 dark:text-emerald-400">
                                    <Check className="h-2.5 w-2.5" />
                                    {t("sd.conceptSets.added")}
                                  </span>
                                ) : addingIds.has(set.id) ? (
                                  <span className="inline-flex items-center gap-0.5 rounded-md px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                                    <Loader2 className="h-3 w-3 animate-spin" />
                                  </span>
                                ) : (
                                  <button
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleAdd(set);
                                    }}
                                    className="inline-flex items-center gap-0.5 rounded-md px-2 py-0.5 text-[10px] font-medium text-muted-foreground hover:text-foreground hover:bg-accent transition-colors"
                                  >
                                    <Plus className="h-3 w-3" />
                                    {t("sd.conceptSets.add")}
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}

          {/* Detail view — replaces catalog list */}
          {view === "catalog" && infoSet && (() => {
            const trans = infoSet.metadata?.translations;
            const localized = trans ? (locale === "fr" ? trans.fr : trans.en) : null;
            const longDesc = (localized as any)?.longDescription
              || (infoSet.metadata as any)?.longDescription
              || null;
            const desc = infoSet.metadata?.description || (infoSet as any).description || null;

            const tabs: { id: DetailTab; label: string; count?: number }[] = [
              { id: "details", label: t("sd.conceptSets.detail.tabDetails") },
              { id: "concepts", label: t("sd.conceptSets.detail.tabConcepts"), count: resolvedConcepts.length || undefined },
            ];
            if (longDesc) {
              tabs.push({ id: "description", label: t("sd.conceptSets.detail.tabDescription") });
            }

            return (
              <div className="flex-1 flex flex-col overflow-hidden">
                {/* Tabs */}
                <div className="shrink-0 border-b border-border px-6 flex gap-0">
                  {tabs.map((tab) => (
                    <button
                      key={tab.id}
                      onClick={() => setDetailTab(tab.id)}
                      className={`relative px-4 py-2.5 text-xs font-medium transition-colors ${
                        detailTab === tab.id
                          ? "text-foreground"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {tab.label}
                      {tab.count != null && (
                        <span className="ml-1.5 rounded-full bg-muted px-1.5 py-0.5 text-[10px] font-medium">{tab.count}</span>
                      )}
                      {detailTab === tab.id && (
                        <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-primary rounded-t" />
                      )}
                    </button>
                  ))}
                </div>

                {/* Tab: Details */}
                {detailTab === "details" && (
                  <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
                    {/* Metadata grid */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {getConceptSetCategory(infoSet, locale) && (
                        <div className="flex items-center gap-2 rounded bg-muted/50 px-3 py-2 border-l-[3px] border-violet-500">
                          <span className="text-xs font-semibold text-violet-600 dark:text-violet-400 min-w-[100px] shrink-0">{t("sd.conceptSets.category")}</span>
                          <span className="text-xs text-foreground">{getConceptSetCategory(infoSet, locale)}</span>
                        </div>
                      )}
                      {getConceptSetSubcategory(infoSet, locale) && (
                        <div className="flex items-center gap-2 rounded bg-muted/50 px-3 py-2 border-l-[3px] border-violet-500">
                          <span className="text-xs font-semibold text-violet-600 dark:text-violet-400 min-w-[100px] shrink-0">{t("sd.conceptSets.subcategory")}</span>
                          <span className="text-xs text-foreground">{getConceptSetSubcategory(infoSet, locale)}</span>
                        </div>
                      )}
                      {infoSet.metadata?.createdByDetails && (
                        <div className="flex items-start gap-2 rounded bg-muted/50 px-3 py-2 border-l-[3px] border-violet-500">
                          <span className="text-xs font-semibold text-violet-600 dark:text-violet-400 min-w-[100px] shrink-0">{t("sd.conceptSets.detail.author")}</span>
                          <div className="text-xs">
                            <span className="text-foreground font-medium">
                              {[infoSet.metadata.createdByDetails.firstName, infoSet.metadata.createdByDetails.lastName].filter(Boolean).join(" ")}
                            </span>
                            {infoSet.metadata.createdByDetails.orcid && (
                              <span className="ml-1.5 text-muted-foreground font-mono text-[10px]">({infoSet.metadata.createdByDetails.orcid})</span>
                            )}
                            {infoSet.metadata.createdByDetails.affiliation && (
                              <p className="text-muted-foreground mt-0.5">{infoSet.metadata.createdByDetails.affiliation}</p>
                            )}
                          </div>
                        </div>
                      )}
                      {!infoSet.metadata?.createdByDetails && (infoSet as any).createdBy && (
                        <div className="flex items-center gap-2 rounded bg-muted/50 px-3 py-2 border-l-[3px] border-violet-500">
                          <span className="text-xs font-semibold text-violet-600 dark:text-violet-400 min-w-[100px] shrink-0">{t("sd.conceptSets.detail.author")}</span>
                          <span className="text-xs text-foreground">{(infoSet as any).createdBy}</span>
                        </div>
                      )}
                      {getConceptSetOrganization(infoSet) && (
                        <div className="flex items-center gap-2 rounded bg-muted/50 px-3 py-2 border-l-[3px] border-violet-500">
                          <span className="text-xs font-semibold text-violet-600 dark:text-violet-400 min-w-[100px] shrink-0">{t("sd.conceptSets.detail.organization")}</span>
                          <span className="text-xs text-foreground">{getConceptSetOrganization(infoSet)}</span>
                        </div>
                      )}
                      {(infoSet as any).createdDate && (
                        <div className="flex items-center gap-2 rounded bg-muted/50 px-3 py-2 border-l-[3px] border-violet-500">
                          <span className="text-xs font-semibold text-violet-600 dark:text-violet-400 min-w-[100px] shrink-0">{t("sd.conceptSets.detail.createdDate")}</span>
                          <span className="text-xs text-foreground">{(infoSet as any).createdDate}</span>
                        </div>
                      )}
                      {(infoSet as any).modifiedDate && (
                        <div className="flex items-center gap-2 rounded bg-muted/50 px-3 py-2 border-l-[3px] border-violet-500">
                          <span className="text-xs font-semibold text-violet-600 dark:text-violet-400 min-w-[100px] shrink-0">{t("sd.conceptSets.detail.modifiedDate")}</span>
                          <span className="text-xs text-foreground">{(infoSet as any).modifiedDate}</span>
                        </div>
                      )}
                    </div>

                    {desc && (
                      <div>
                        <h4 className="text-xs font-semibold text-muted-foreground mb-1">{t("sd.conceptSets.detail.description")}</h4>
                        <p className="text-xs text-foreground">{desc}</p>
                      </div>
                    )}

                    {infoSet.metadata?.tags && infoSet.metadata.tags.length > 0 && (
                      <div>
                        <h4 className="text-xs font-semibold text-muted-foreground mb-1">{t("sd.conceptSets.detail.tags")}</h4>
                        <div className="flex flex-wrap gap-1">
                          {infoSet.metadata.tags.map((tag) => (
                            <span key={tag} className="rounded-full bg-muted px-2.5 py-0.5 text-[10px] font-medium text-muted-foreground">{tag}</span>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Tab: Concepts */}
                {detailTab === "concepts" && (
                  <div className="flex-1 min-h-0 flex flex-col px-6 py-5">
                    {resolvedLoading && (
                      <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        {t("sd.conceptSets.detail.loadingConcepts")}
                      </div>
                    )}
                    {resolvedError && (
                      <p className="text-xs text-destructive">{t("sd.conceptSets.detail.errorLoading")}</p>
                    )}
                    {!resolvedLoading && !resolvedError && resolvedConcepts.length > 0 && (
                      <div className="flex-1 min-h-0 rounded-md border border-border overflow-hidden flex flex-col">
                        <div className="flex-1 min-h-0 overflow-y-auto">
                          <table className="w-full text-xs">
                            <thead className="sticky top-0 bg-card">
                              <tr className="border-b border-border">
                                <th className="px-3 py-1.5 text-left font-medium text-muted-foreground w-24">ID</th>
                                <th className="px-3 py-1.5 text-left font-medium text-muted-foreground">Name</th>
                                <th className="px-3 py-1.5 text-left font-medium text-muted-foreground w-28">Vocabulary</th>
                                <th className="px-3 py-1.5 text-left font-medium text-muted-foreground w-28">Domain</th>
                                <th className="px-3 py-1.5 text-left font-medium text-muted-foreground w-24">Code</th>
                              </tr>
                            </thead>
                            <tbody>
                              {resolvedConcepts.map((item, i) => (
                                <tr key={i} className="border-t border-border/50 hover:bg-muted/20">
                                  <td className="px-3 py-1 text-muted-foreground font-mono text-[11px]">{item.concept.conceptId}</td>
                                  <td className="px-3 py-1 text-foreground">{item.concept.conceptName}</td>
                                  <td className="px-3 py-1 text-muted-foreground">{item.concept.vocabularyId}</td>
                                  <td className="px-3 py-1 text-muted-foreground">{item.concept.domainId}</td>
                                  <td className="px-3 py-1 text-muted-foreground font-mono text-[11px]">{item.concept.conceptCode}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}
                    {!resolvedLoading && !resolvedError && resolvedConcepts.length === 0 && (
                      <p className="text-xs text-muted-foreground italic">—</p>
                    )}
                  </div>
                )}

                {/* Tab: Description (markdown) */}
                {detailTab === "description" && longDesc && (
                  <div className="flex-1 overflow-y-auto px-6 pt-2 pb-5">
                    <div className="prose prose-xs dark:prose-invert max-w-none text-xs [&>*:first-child]:!mt-0 [&_h1]:text-base [&_h1]:!mt-6 [&_h2]:text-sm [&_h2]:!mt-6 [&_h3]:text-xs [&_h3]:!mt-4 [&_h4]:text-xs [&_h4]:!mt-4 [&_p]:text-xs [&_li]:text-xs [&_a]:text-violet-600 dark:[&_a]:text-violet-400 [&_table]:text-xs">
                      <ReactMarkdown remarkPlugins={[remarkGfm]} rehypePlugins={[rehypeRaw]}>{longDesc}</ReactMarkdown>
                    </div>
                  </div>
                )}
              </div>
            );
          })()}
        </div>
      </div>
    </div>
  );
}
