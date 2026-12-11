import { useEffect, useMemo, useRef, useState } from "react";
import { Library, Loader2, Search } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { SearchInput } from "@/components/ui/search-input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { LibraryVocabulary, StandardFilter } from "@/lib/study-designer/vocabularies/athena";
import { listVocabularies, searchConcepts, type ConceptSearchResult } from "@/lib/study-designer/vocabularies/vocab-db";
import { errorText, useVocabLabels } from "./labels";

const ALL = "all";
const LIMIT = 100;
const STANDARD_OPTIONS = [
  { value: ALL, label: "sd.concepts.standardAll" },
  { value: "S", label: "sd.concepts.standardS" },
  { value: "C", label: "sd.concepts.standardC" },
  { value: "N", label: "sd.concepts.standardN" },
] as const;

interface ConceptsBrowserProps {
  onManage: () => void;
}

/** Search the imported OHDSI concepts by name, code or id, filtered by vocabulary, domain and standard status. */
export default function ConceptsBrowser({ onManage }: ConceptsBrowserProps) {
  const { t } = useVocabLabels();
  const [vocabularies, setVocabularies] = useState<LibraryVocabulary[] | null>(null);
  const [query, setQuery] = useState("");
  const [vocabularyId, setVocabularyId] = useState(ALL);
  const [domainId, setDomainId] = useState(ALL);
  const [standard, setStandard] = useState<string>(ALL);
  const [result, setResult] = useState<ConceptSearchResult | null>(null);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const searchId = useRef(0);

  useEffect(() => {
    listVocabularies().then(setVocabularies).catch(() => setVocabularies([]));
  }, []);

  const domains = useMemo(() => {
    const source = (vocabularies ?? []).filter((v) => vocabularyId === ALL || v.vocabularyId === vocabularyId);
    return [...new Set(source.flatMap((v) => v.domains))].sort();
  }, [vocabularies, vocabularyId]);

  useEffect(() => {
    if (!vocabularies || vocabularies.length === 0) return;
    const id = ++searchId.current;
    const timer = setTimeout(() => {
      setSearching(true);
      setError(null);
      searchConcepts(query, {
        vocabularyId: vocabularyId === ALL ? undefined : vocabularyId,
        domainId: domainId === ALL ? undefined : domainId,
        standard: standard === ALL ? "" : (standard as StandardFilter),
      }, LIMIT)
        .then((r) => { if (id === searchId.current) setResult(r); })
        .catch((err) => { if (id === searchId.current) setError(errorText(t, err)); })
        .finally(() => { if (id === searchId.current) setSearching(false); });
    }, 250);
    return () => clearTimeout(timer);
  }, [query, vocabularyId, domainId, standard, vocabularies, t]);

  if (vocabularies === null) return null;

  if (vocabularies.length === 0) {
    return (
      <Card>
        <EmptyState
          icon={Library}
          title={t("sd.vocabLibrary.emptyTitle")}
          description={t("sd.vocabLibrary.emptyDesc")}
          action={<Button variant="outline" onClick={onManage}>{t("sd.concepts.goToLibrary")}</Button>}
        />
      </Card>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <SearchInput
          value={query}
          onChange={setQuery}
          placeholder={t("sd.concepts.search")}
          clearLabel={t("sd.common.clear")}
          className="min-w-60 flex-1"
          autoFocus
        />
        <Select value={vocabularyId} onValueChange={(v) => { setVocabularyId(v); setDomainId(ALL); }}>
          <SelectTrigger className="w-52" aria-label={t("sd.conceptSets.vocabularyId")}><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>{t("sd.concepts.allVocabularies")}</SelectItem>
            {vocabularies.map((v) => <SelectItem key={v.vocabularyId} value={v.vocabularyId}>{v.vocabularyId}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={domainId} onValueChange={setDomainId}>
          <SelectTrigger className="w-48" aria-label={t("sd.conceptSets.domainId")}><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>{t("sd.concepts.allDomains")}</SelectItem>
            {domains.map((d) => <SelectItem key={d} value={d}>{d}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={standard} onValueChange={setStandard}>
          <SelectTrigger className="w-44" aria-label={t("sd.concepts.colStandard")}><SelectValue /></SelectTrigger>
          <SelectContent>
            {STANDARD_OPTIONS.map((o) => <SelectItem key={o.value} value={o.value}>{t(o.label)}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>

      <div className="flex h-4 items-center gap-2 text-xs text-muted-foreground">
        {searching && <><Loader2 size={12} className="animate-spin" />{t("sd.concepts.searching")}</>}
        {!searching && result?.more && t("sd.concepts.more", { count: LIMIT })}
      </div>

      {error && <p className="text-xs text-destructive">{error}</p>}

      {result && result.concepts.length === 0 && !searching ? (
        <EmptyState icon={Search} title={t("sd.concepts.none")} variant="filtered" />
      ) : result && (
        <div className="overflow-x-auto rounded-lg border">
          <table className="w-full text-xs">
            <thead className="bg-muted/50 text-left text-muted-foreground">
              <tr>
                <th className="px-3 py-2 font-medium">{t("sd.concepts.colId")}</th>
                <th className="px-3 py-2 font-medium">{t("sd.conceptSets.conceptName")}</th>
                <th className="px-3 py-2 font-medium">{t("sd.conceptSets.conceptCode")}</th>
                <th className="px-3 py-2 font-medium">{t("sd.conceptSets.vocabularyId")}</th>
                <th className="px-3 py-2 font-medium">{t("sd.conceptSets.domainId")}</th>
                <th className="px-3 py-2 font-medium">{t("sd.concepts.colClass")}</th>
                <th className="px-3 py-2 text-center font-medium">{t("sd.concepts.colStandard")}</th>
              </tr>
            </thead>
            <tbody>
              {result.concepts.map((c) => (
                <tr key={c.conceptId} className="border-t">
                  <td className="px-3 py-1.5 font-mono tabular-nums">{c.conceptId}</td>
                  <td className="px-3 py-1.5">
                    <span className={c.invalidReason ? "text-muted-foreground line-through" : "text-foreground"}>{c.conceptName}</span>
                    {c.invalidReason && <Badge variant="outline" className="ml-2">{t("sd.concepts.invalid")}</Badge>}
                  </td>
                  <td className="px-3 py-1.5 font-mono">{c.conceptCode}</td>
                  <td className="px-3 py-1.5">{c.vocabularyId}</td>
                  <td className="px-3 py-1.5 text-muted-foreground">{c.domainId}</td>
                  <td className="px-3 py-1.5 text-muted-foreground">{c.conceptClassId}</td>
                  <td className="px-3 py-1.5 text-center">
                    {c.standardConcept === "S" && <Badge variant="secondary">{t("sd.concepts.standardS")}</Badge>}
                    {c.standardConcept === "C" && <Badge variant="outline">{t("sd.concepts.standardC")}</Badge>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
