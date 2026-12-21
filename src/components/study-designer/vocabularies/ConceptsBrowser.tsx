import { Library } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { useConceptSearch } from "@/hooks/use-concept-search";
import ConceptSearchPanel from "./ConceptSearchPanel";
import { useVocabLabels } from "./labels";

interface ConceptsBrowserProps {
  onManage: () => void;
}

/** Search the imported OHDSI concepts by name, code or id, filtered by vocabulary, domain and standard status. */
export default function ConceptsBrowser({ onManage }: ConceptsBrowserProps) {
  const { t } = useVocabLabels();
  const search = useConceptSearch();

  if (search.vocabularies === null) return null;

  if (search.vocabularies.length === 0 && search.error == null) {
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

  return <ConceptSearchPanel search={search} t={t} autoFocus />;
}
