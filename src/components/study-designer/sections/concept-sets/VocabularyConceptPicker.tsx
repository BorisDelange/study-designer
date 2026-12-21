import { ArrowRight, Library } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { useConceptSearch } from "@/hooks/use-concept-search";
import type { AthenaConcept } from "@/lib/study-designer/vocabularies/athena";
import ConceptSearchPanel from "../../vocabularies/ConceptSearchPanel";
import { localeBase } from "@/lib/study-designer/routes";

/** The Vocabularies page, on the tab that imports OHDSI vocabularies. */
export function vocabulariesHref(locale: string): string {
  return `${localeBase(locale)}/vocabularies?section=ohdsi&tab=manage`;
}

interface VocabularyConceptPickerProps {
  picked: AthenaConcept | null;
  onPick: (concept: AthenaConcept) => void;
  /** Concept ids already in the set: shown, not offered. */
  inSet: Set<number>;
  locale: string;
  t: (key: string) => string;
}

/**
 * Pick a concept among the OHDSI vocabularies imported on the Vocabularies page.
 * With none imported, says so and links there, in the same tab: a second tab would hold
 * its own copy of the protocols, out of step with this one. The Back button returns here.
 */
export default function VocabularyConceptPicker({ picked, onPick, inSet, locale, t }: VocabularyConceptPickerProps) {
  const search = useConceptSearch();

  if (search.vocabularies === null) return null;

  if (search.vocabularies.length === 0 && search.error == null) {
    return (
      <EmptyState
        icon={Library}
        title={t("sd.conceptSets.search.noVocabTitle")}
        description={t("sd.conceptSets.search.noVocabDesc")}
        className="py-8"
        action={
          <Button asChild variant="outline">
            <a href={vocabulariesHref(locale)} className="no-underline">
              {t("sd.conceptSets.search.openVocabularies")}
              <ArrowRight size={14} />
            </a>
          </Button>
        }
      />
    );
  }

  return (
    <ConceptSearchPanel
      search={search}
      t={t}
      onPick={onPick}
      pickedId={picked?.conceptId ?? null}
      unavailableIds={inSet}
      unavailableLabel={t("sd.conceptSets.search.alreadyInSet")}
      resultsClassName="max-h-[min(40vh,22rem)]"
      autoFocus
    />
  );
}
