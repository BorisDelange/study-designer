import { useEffect, useMemo, useState } from "react";
import { BookMarked, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { SearchInput } from "@/components/ui/search-input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { getConceptSetCategory, getConceptSetName, getConceptSetSubcategory } from "@/lib/study-designer/concept-sets";
import {
  NO_STATUS,
  compareConceptSets,
  filterConceptSets,
  type DataDictionary,
  type StoredConceptSet,
} from "@/lib/study-designer/vocabularies/dictionary-content";
import { listDictionaries, listDictionaryConceptSets } from "@/lib/study-designer/vocabularies/vocab-db";
import { errorText, useVocabLabels } from "./labels";
import ConceptSetDetailDialog from "./ConceptSetDetailDialog";
import ReviewStatusBadge, { REVIEW_STATUSES, reviewStatusLabel } from "./ReviewStatusBadge";

/** Radix Select has no empty value: "all" stands for no filter. */
const ALL = "all";

interface ConceptSetsBrowserProps {
  onManage: () => void;
}

/** Every concept set of the installed dictionaries, searchable, with a detail view. */
export default function ConceptSetsBrowser({ onManage }: ConceptSetsBrowserProps) {
  const { t, locale } = useVocabLabels();
  const [sets, setSets] = useState<StoredConceptSet[] | null>(null);
  const [dictionaries, setDictionaries] = useState<DataDictionary[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [dictionaryId, setDictionaryId] = useState(ALL);
  const [category, setCategory] = useState(ALL);
  const [status, setStatus] = useState(ALL);
  const [detail, setDetail] = useState<StoredConceptSet | null>(null);

  useEffect(() => {
    Promise.all([listDictionaryConceptSets(), listDictionaries()])
      .then(([s, d]) => {
        setSets(s.sort((a, b) => compareConceptSets(a, b, locale)));
        setDictionaries(d);
      })
      .catch((err) => {
        setError(errorText(t, err));
        setSets([]);
      });
  }, [locale, t]);

  const dictionaryNames = useMemo(() => new Map(dictionaries.map((d) => [d.id, d.name])), [dictionaries]);
  const categories = useMemo(
    () => [...new Set((sets ?? []).map((s) => getConceptSetCategory(s.set, locale)).filter(Boolean))].sort((a, b) => a.localeCompare(b, locale)),
    [sets, locale],
  );
  // The statuses the sets carry, known ones in workflow order, then any other, then "no status".
  const statuses = useMemo(() => {
    const present = new Set((sets ?? []).map((s) => s.set.metadata?.reviewStatus ?? NO_STATUS));
    const known = REVIEW_STATUSES.filter((s) => present.has(s));
    const other = [...present].filter((s) => s !== NO_STATUS && !REVIEW_STATUSES.includes(s)).sort();
    return [...known, ...other, ...(present.has(NO_STATUS) ? [NO_STATUS] : [])];
  }, [sets]);
  const filtered = useMemo(
    () => filterConceptSets(sets ?? [], {
      query,
      dictionaryId: dictionaryId === ALL ? undefined : dictionaryId,
      category: category === ALL ? undefined : category,
      status: status === ALL ? undefined : status,
    }, locale),
    [sets, query, dictionaryId, category, status, locale],
  );

  if (sets === null) return null;

  if (sets.length === 0) {
    return (
      <Card>
        <EmptyState
          icon={BookMarked}
          title={t("sd.dictionaries.noSetsTitle")}
          description={error ?? t("sd.dictionaries.noSetsDesc")}
          action={<Button variant="outline" onClick={onManage}>{t("sd.vocabularies.tabManageDictionaries")}</Button>}
        />
      </Card>
    );
  }

  const statusLabel = (s: string) => (s === NO_STATUS ? t("sd.dictionaries.noStatus") : reviewStatusLabel(s, t));

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <SearchInput
          value={query}
          onChange={setQuery}
          placeholder={t("sd.dictionaries.searchSets")}
          clearLabel={t("sd.common.clear")}
          className="min-w-60 flex-1"
        />
        {dictionaries.length > 1 && (
          <Select value={dictionaryId} onValueChange={setDictionaryId}>
            <SelectTrigger className="w-52" aria-label={t("sd.dictionaries.colDictionary")}><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>{t("sd.dictionaries.allDictionaries")}</SelectItem>
              {dictionaries.map((d) => <SelectItem key={d.id} value={d.id}>{d.name}</SelectItem>)}
            </SelectContent>
          </Select>
        )}
        <Select value={category} onValueChange={setCategory}>
          <SelectTrigger className="w-52" aria-label={t("sd.conceptSets.category")}><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>{t("sd.dictionaries.allCategories")}</SelectItem>
            {categories.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={status} onValueChange={setStatus}>
          <SelectTrigger className="w-52" aria-label={t("sd.dictionaries.colStatus")}><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>{t("sd.dictionaries.allStatuses")}</SelectItem>
            {statuses.map((s) => <SelectItem key={s} value={s}>{statusLabel(s)}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>

      <p className="text-xs text-muted-foreground">{t("sd.dictionaries.setsShown", { shown: filtered.length, total: sets.length })}</p>

      {filtered.length === 0 ? (
        <EmptyState icon={Search} title={t("sd.dictionaries.noMatch")} variant="filtered" />
      ) : (
        <div className="overflow-x-auto rounded-lg border">
          <table className="w-full text-xs">
            <thead className="bg-muted/50 text-left text-muted-foreground">
              <tr>
                <th className="px-3 py-2 font-medium">{t("sd.conceptSets.category")}</th>
                <th className="px-3 py-2 font-medium">{t("sd.conceptSets.subcategory")}</th>
                <th className="px-3 py-2 font-medium">{t("sd.conceptSets.name")}</th>
                <th className="px-3 py-2 text-right font-medium">{t("sd.dictionaries.colItems")}</th>
                {dictionaries.length > 1 && <th className="px-3 py-2 font-medium">{t("sd.dictionaries.colDictionary")}</th>}
                <th className="px-3 py-2 font-medium">{t("sd.conceptSets.detail.version")}</th>
                <th className="px-3 py-2 text-center font-medium">{t("sd.dictionaries.colStatus")}</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((s) => (
                <tr key={s.id} className="cursor-pointer border-t hover:bg-accent/50" onClick={() => setDetail(s)}>
                  <td className="px-3 py-1.5 text-muted-foreground">{getConceptSetCategory(s.set, locale)}</td>
                  <td className="px-3 py-1.5 text-muted-foreground">{getConceptSetSubcategory(s.set, locale)}</td>
                  <td className="px-3 py-1.5">
                    <button type="button" className="text-left font-medium text-foreground hover:underline" onClick={(e) => { e.stopPropagation(); setDetail(s); }}>
                      {getConceptSetName(s.set, locale)}
                    </button>
                  </td>
                  <td className="px-3 py-1.5 text-right tabular-nums">{s.set.expression.items.length}</td>
                  {dictionaries.length > 1 && <td className="px-3 py-1.5 text-muted-foreground">{dictionaryNames.get(s.dictionaryId)}</td>}
                  <td className="px-3 py-1.5 font-mono text-muted-foreground">{s.set.metadata?.version}</td>
                  <td className="px-3 py-1.5 text-center">
                    {s.set.metadata?.reviewStatus && (
                      <ReviewStatusBadge status={s.set.metadata.reviewStatus} label={statusLabel(s.set.metadata.reviewStatus)} />
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <ConceptSetDetailDialog
        stored={detail}
        dictionaryName={detail ? dictionaryNames.get(detail.dictionaryId) ?? "" : ""}
        onClose={() => setDetail(null)}
      />
    </div>
  );
}
