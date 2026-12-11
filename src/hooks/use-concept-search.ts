import { useEffect, useMemo, useRef, useState } from "react";
import type { LibraryVocabulary, StandardFilter } from "@/lib/study-designer/vocabularies/athena";
import { listVocabularies, searchConcepts, type ConceptSearchResult } from "@/lib/study-designer/vocabularies/vocab-db";

/** A filter's value for "no filter" (Radix Select has no empty value). */
export const ALL = "all";

export interface ConceptSearch {
  /** The imported vocabularies; null while they load. */
  vocabularies: LibraryVocabulary[] | null;
  query: string;
  setQuery: (query: string) => void;
  vocabularyId: string;
  /** Choosing a vocabulary clears the domain, which may not be one of its domains. */
  setVocabularyId: (id: string) => void;
  domainId: string;
  setDomainId: (id: string) => void;
  standard: string;
  setStandard: (value: string) => void;
  /** The domains of the chosen vocabulary, or of all of them. */
  domains: string[];
  result: ConceptSearchResult | null;
  searching: boolean;
  error: unknown;
  limit: number;
}

/**
 * A search of the OHDSI concepts imported in this browser, by name, code or id,
 * with the vocabulary, domain and standard filters. Typing waits a moment before
 * searching; an older search that answers late is dropped.
 */
export function useConceptSearch(limit = 100): ConceptSearch {
  const [vocabularies, setVocabularies] = useState<LibraryVocabulary[] | null>(null);
  const [query, setQuery] = useState("");
  const [vocabularyId, setVocabularyIdState] = useState(ALL);
  const [domainId, setDomainId] = useState(ALL);
  const [standard, setStandard] = useState<string>(ALL);
  const [result, setResult] = useState<ConceptSearchResult | null>(null);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState<unknown>(null);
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
      }, limit)
        .then((r) => { if (id === searchId.current) setResult(r); })
        .catch((err) => { if (id === searchId.current) setError(err); })
        .finally(() => { if (id === searchId.current) setSearching(false); });
    }, 250);
    return () => clearTimeout(timer);
  }, [query, vocabularyId, domainId, standard, vocabularies, limit]);

  const setVocabularyId = (id: string) => {
    setVocabularyIdState(id);
    setDomainId(ALL);
  };

  return {
    vocabularies, query, setQuery, vocabularyId, setVocabularyId, domainId, setDomainId,
    standard, setStandard, domains, result, searching, error, limit,
  };
}
