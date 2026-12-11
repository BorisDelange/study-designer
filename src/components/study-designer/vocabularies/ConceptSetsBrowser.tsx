import { useEffect, useMemo, useState } from "react";
import { BookMarked } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { useColumnVisibility } from "@/hooks/use-column-visibility";
import { tableLabels } from "../ui/table-labels";
import { getConceptSetCategory, getConceptSetName, getConceptSetSubcategory } from "@/lib/study-designer/concept-sets";
import {
  NO_STATUS,
  compareConceptSets,
  type DataDictionary,
  type StoredConceptSet,
} from "@/lib/study-designer/vocabularies/dictionary-content";
import { listDictionaries, listDictionaryConceptSets } from "@/lib/study-designer/vocabularies/vocab-db";
import { errorText, useVocabLabels } from "./labels";
import ConceptSetDetailDialog from "./ConceptSetDetailDialog";
import ReviewStatusBadge, { reviewStatusLabel } from "./ReviewStatusBadge";

interface ConceptSetsBrowserProps {
  onManage: () => void;
}

/** Every concept set of the installed dictionaries, searchable, with a detail view. */
export default function ConceptSetsBrowser({ onManage }: ConceptSetsBrowserProps) {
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

  const statusLabel = (s: string) => (s === NO_STATUS ? t("sd.dictionaries.noStatus") : reviewStatusLabel(s, t));

  const columns = useMemo<DataTableColumn<StoredConceptSet>[]>(() => [
    { id: "category", header: t("sd.conceptSets.category"), accessor: (s) => getConceptSetCategory(s.set, locale), filter: true, width: 150, cellClassName: "text-muted-foreground" },
    { id: "subcategory", header: t("sd.conceptSets.subcategory"), accessor: (s) => getConceptSetSubcategory(s.set, locale), filter: true, width: 150, cellClassName: "text-muted-foreground" },
    {
      id: "name",
      header: t("sd.conceptSets.name"),
      accessor: (s) => getConceptSetName(s.set, locale),
      filter: true,
      cell: (s) => (
        <button type="button" className="block max-w-full truncate text-left font-medium text-foreground hover:underline" onClick={(e) => { e.stopPropagation(); setDetail(s); }}>
          {getConceptSetName(s.set, locale)}
        </button>
      ),
    },
    { id: "items", header: t("sd.dictionaries.colItems"), accessor: (s) => s.set.expression.items.length, align: "right", width: 96, cellClassName: "tabular-nums" },
    { id: "dictionary", header: t("sd.dictionaries.colDictionary"), accessor: (s) => dictionaryNames.get(s.dictionaryId) ?? "", filter: true, width: 140, cellClassName: "text-muted-foreground" },
    { id: "version", header: t("sd.conceptSets.detail.version"), accessor: (s) => s.set.metadata?.version ?? "", filter: true, width: 80, cellClassName: "font-mono text-muted-foreground" },
    {
      id: "status",
      header: t("sd.dictionaries.colStatus"),
      accessor: (s) => statusLabel(s.set.metadata?.reviewStatus ?? NO_STATUS),
      filter: true,
      width: 110,
      align: "center",
      cell: (s) => s.set.metadata?.reviewStatus ? <ReviewStatusBadge status={s.set.metadata.reviewStatus} label={statusLabel(s.set.metadata.reviewStatus)} /> : null,
    },
  // eslint-disable-next-line react-hooks/exhaustive-deps
  ], [t, locale, dictionaryNames]);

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
      />

      <ConceptSetDetailDialog
        stored={detail}
        dictionaryName={detail ? dictionaryNames.get(detail.dictionaryId) ?? "" : ""}
        onClose={() => setDetail(null)}
      />
    </div>
  );
}
