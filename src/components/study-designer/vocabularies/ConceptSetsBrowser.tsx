import { useEffect, useMemo, useState } from "react";
import { BookMarked } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { useColumnVisibility } from "@/hooks/use-column-visibility";
import { tableLabels } from "../ui/table-labels";
import {
  compareConceptSets,
  type DataDictionary,
  type StoredConceptSet,
} from "@/lib/study-designer/vocabularies/dictionary-content";
import { listDictionaries, listDictionaryConceptSets } from "@/lib/study-designer/vocabularies/vocabulary-store";
import { errorText, useVocabLabels } from "./labels";
import ConceptSetDetailDialog from "./ConceptSetDetailDialog";
import { conceptSetColumns } from "./concept-set-columns";

interface ConceptSetsBrowserProps {
  onManage: () => void;
  /** Opens the list on one dictionary's sets (its card on the Manage tab). */
  dictionary?: string;
}

/** Every concept set of the installed dictionaries, searchable, with a detail view. */
export default function ConceptSetsBrowser({ onManage, dictionary }: ConceptSetsBrowserProps) {
  const { t, locale } = useVocabLabels();
  const [sets, setSets] = useState<StoredConceptSet[] | null>(null);
  const [dictionaries, setDictionaries] = useState<DataDictionary[]>([]);
  const [error, setError] = useState<string | null>(null);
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
  // Searching is the columns' filters; sort, pages and shown columns are the table's, as in Linkr.
  const [visibility, setVisibility] = useColumnVisibility("linkr-sd-dictionary-set-columns", {
    category: true,
    subcategory: true,
    name: true,
    items: true,
    dictionary: true,
    version: true,
    status: true,
  });

  const columns = useMemo<DataTableColumn<StoredConceptSet>[]>(
    () => conceptSetColumns<StoredConceptSet>({ t, locale, set: (s) => s.set, dictionary: (s) => dictionaryNames.get(s.dictionaryId) ?? "", onOpen: setDetail }),
    [t, locale, dictionaryNames],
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

  return (
    <div className="space-y-3">
      <DataTable
        data={sets}
        columns={columns}
        rowKey={(s) => s.id}
        columnVisibility={visibility}
        onColumnVisibilityChange={setVisibility}
        onRowClick={setDetail}
        emptyMessage={t("sd.dictionaries.noMatch")}
        labels={tableLabels(t)}
        pageSize={25}
        initialFilters={dictionary ? { dictionary } : undefined}
      />

      <ConceptSetDetailDialog
        stored={detail}
        dictionaryName={detail ? dictionaryNames.get(detail.dictionaryId) ?? "" : ""}
        onClose={() => setDetail(null)}
      />
    </div>
  );
}
