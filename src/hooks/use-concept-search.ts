import { useEffect, useMemo, useRef, useState } from "react";
import type { AthenaConcept, LibraryVocabulary, StandardFilter } from "@/lib/study-designer/vocabularies/athena";
import { listVocabularies, searchConcepts, type ConceptSearchResult } from "@/lib/study-designer/vocabularies/vocabulary-store";

/** The search fields of the concepts table, each run on Enter. */
export type ConceptSearchField = "id" | "name" | "code";

export interface ConceptSearch {
  /** The imported vocabularies; null while they load. */
  vocabularies: LibraryVocabulary[] | null;
  /** What each search field holds, as run (Enter). */
  terms: Record<ConceptSearchField, string>;
  setTerm: (field: ConceptSearchField, value: string) => void;
  vocabularyIds: string[];
  /** Choosing vocabularies drops the domains none of them has. */
  setVocabularyIds: (ids: string[]) => void;
  domainIds: string[];
  setDomainIds: (ids: string[]) => void;
  standards: StandardFilter[];
  setStandards: (values: StandardFilter[]) => void;
  /** The domains of the chosen vocabularies, or of all of them. */
  domains: string[];
  result: ConceptSearchResult | null;
  searching: boolean;
  /** The last search's error, or the listing's (then `vocabularies` is empty). */
  error: unknown;
  limit: number;
}

/** The concepts a search found, narrowed by the other fields: an id, a code, words of the name. */
function narrow(concepts: AthenaConcept[], terms: Record<ConceptSearchField, string>, used: ConceptSearchField | null): AthenaConcept[] {
  const words = terms.name.toLowerCase().split(/\s+/).filter(Boolean);
  return concepts.filter(
    (c) =>
      (used === "id" || !terms.id.trim() || String(c.conceptId) === terms.id.trim()) &&
      (used === "code" || !terms.code.trim() || c.conceptCode.toLowerCase().includes(terms.code.trim().toLowerCase())) &&
      (used === "name" || words.every((w) => c.conceptName.toLowerCase().includes(w))),
  );
}

/**
 * A search of the OHDSI concepts imported in this browser, as Linkr's concept tables search:
 * the id, the name and the code each from their column's field, run on Enter, the vocabulary,
 * domain and standard status from their column's dropdown. An older search that answers late is
 * dropped.
 */
export function useConceptSearch(limit = 100): ConceptSearch {
  const [vocabularies, setVocabularies] = useState<LibraryVocabulary[] | null>(null);
  const [terms, setTerms] = useState<Record<ConceptSearchField, string>>({ id: "", name: "", code: "" });
  const [vocabularyIds, setVocabularyIdsState] = useState<string[]>([]);
  const [domainIds, setDomainIds] = useState<string[]>([]);
  const [standards, setStandards] = useState<StandardFilter[]>([]);
  const [result, setResult] = useState<ConceptSearchResult | null>(null);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const searchId = useRef(0);

  useEffect(() => {
    // A store that cannot be read is an error to show, not a library with nothing imported.
    listVocabularies()
      .then(setVocabularies)
      .catch((err) => {
        setError(err);
        setVocabularies([]);
      });
  }, []);

  const domainsOf = (ids: string[]) => {
    const source = (vocabularies ?? []).filter((v) => ids.length === 0 || ids.includes(v.vocabularyId));
    return [...new Set(source.flatMap((v) => v.domains))].sort();
  };
  const domains = useMemo(() => domainsOf(vocabularyIds), [vocabularies, vocabularyIds]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!vocabularies || vocabularies.length === 0) return;
    const id = ++searchId.current;
    // The index reads one field: the id, else the code, else the name; the others narrow its result.
    const used: ConceptSearchField | null = terms.id.trim() ? "id" : terms.code.trim() ? "code" : terms.name.trim() ? "name" : null;
    setSearching(true);
    setError(null);
    searchConcepts(used ? terms[used] : "", { vocabularyId: vocabularyIds, domainId: domainIds, standard: standards }, limit)
      .then((r) => {
        if (id === searchId.current) setResult({ ...r, concepts: narrow(r.concepts, terms, used) });
      })
      .catch((err) => {
        if (id === searchId.current) setError(err);
      })
      .finally(() => {
        if (id === searchId.current) setSearching(false);
      });
  }, [terms, vocabularyIds, domainIds, standards, vocabularies, limit]);

  const setVocabularyIds = (ids: string[]) => {
    setVocabularyIdsState(ids);
    const left = domainsOf(ids);
    setDomainIds((d) => d.filter((x) => left.includes(x)));
  };

  return {
    vocabularies,
    terms,
    setTerm: (field, value) => setTerms((t) => (t[field] === value ? t : { ...t, [field]: value })),
    vocabularyIds,
    setVocabularyIds,
    domainIds,
    setDomainIds,
    standards,
    setStandards,
    domains,
    result,
    searching,
    error,
    limit,
  };
}
