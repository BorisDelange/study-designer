import { useMemo } from "react";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { TruncatedText } from "@/components/ui/truncated-text";
import { useColumnVisibility } from "@/hooks/use-column-visibility";
import {
  CONCEPT_SET_COLUMNS_STORAGE_KEY,
  DEFAULT_CONCEPT_SET_COLUMNS,
  formatRetainedRange,
  getConceptSetCategory,
  getConceptSetName,
  getConceptSetOrganization,
  getConceptSetSubcategory,
  type ConceptSetColumnId,
} from "@/lib/study-designer/concept-sets";
import type { ConceptSet } from "@/lib/study-designer/types";
import ReviewStatusBadge, { reviewStatusLabel } from "../../vocabularies/ReviewStatusBadge";

interface ConceptSetsTableProps {
  sets: ConceptSet[];
  locale: string;
  readOnly: boolean;
  onOpen: (set: ConceptSet) => void;
  onDelete: (set: ConceptSet) => void;
  t: (key: string) => string;
}

/** The protocol's concept sets: sortable, filterable, columns shown or hidden. A row opens its set. */
export default function ConceptSetsTable({ sets, locale, readOnly, onOpen, onDelete, t }: ConceptSetsTableProps) {
  const [visibility, setVisibility] = useColumnVisibility(CONCEPT_SET_COLUMNS_STORAGE_KEY, DEFAULT_CONCEPT_SET_COLUMNS);

  const columns = useMemo<DataTableColumn<ConceptSet>[]>(() => {
    const text = (id: ConceptSetColumnId, header: string, get: (s: ConceptSet) => string, width?: number): DataTableColumn<ConceptSet> => ({
      id,
      header,
      accessor: get,
      filter: true,
      width,
      cell: (s) => <TruncatedText text={get(s)} className="text-xs text-muted-foreground" />,
    });

    const cols: DataTableColumn<ConceptSet>[] = [
      text("category", t("sd.conceptSets.category"), (s) => getConceptSetCategory(s, locale), 150),
      text("subcategory", t("sd.conceptSets.subcategory"), (s) => getConceptSetSubcategory(s, locale), 150),
      {
        id: "name",
        header: t("sd.conceptSets.name"),
        accessor: (s) => getConceptSetName(s, locale),
        filter: true,
        cell: (s) => (
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); onOpen(s); }}
            className="block max-w-full truncate text-left font-medium text-foreground hover:underline"
          >
            {getConceptSetName(s, locale)}
          </button>
        ),
      },
      {
        id: "conceptCount",
        header: t("sd.conceptSets.conceptCount"),
        accessor: (s) => s.expression.items.length,
        align: "right",
        width: 112,
        cell: (s) => <span className="tabular-nums">{s.expression.items.length}</span>,
      },
      {
        id: "retainedUnit",
        header: t("sd.conceptSets.column.unit"),
        accessor: (s) => s.retainedUnit ?? "",
        filter: true,
        width: 110,
        cell: (s) => <TruncatedText text={s.retainedUnit ?? ""} className="font-mono text-xs" />,
      },
      {
        id: "retainedRange",
        header: t("sd.conceptSets.column.range"),
        // Sorted by the lower bound, or the upper one when there is none.
        accessor: (s) => s.retainedValueMin ?? s.retainedValueMax ?? null,
        width: 130,
        cell: (s) => <span className="tabular-nums">{formatRetainedRange(s.retainedValueMin, s.retainedValueMax)}</span>,
      },
      text("version", t("sd.conceptSets.detail.version"), (s) => s.metadata?.version ?? "", 90),
      {
        id: "reviewStatus",
        header: t("sd.conceptSets.detail.reviewStatus"),
        accessor: (s) => s.metadata?.reviewStatus ?? "",
        align: "center",
        width: 140,
        cell: (s) => {
          const status = s.metadata?.reviewStatus;
          return status ? <ReviewStatusBadge status={status} label={reviewStatusLabel(status, t)} /> : null;
        },
      },
      text("organization", t("sd.conceptSets.detail.organization"), (s) => getConceptSetOrganization(s), 140),
    ];

    if (!readOnly) {
      cols.push({
        id: "_actions",
        header: "",
        width: 44,
        align: "right",
        cell: (s) => (
          <Button
            variant="ghost"
            size="icon-xs"
            onClick={(e) => { e.stopPropagation(); onDelete(s); }}
            aria-label={t("sd.conceptSets.removeSet")}
            className="text-muted-foreground hover:text-destructive"
          >
            <Trash2 />
          </Button>
        ),
      });
    }
    return cols;
  }, [locale, readOnly, onOpen, onDelete, t]);

  return (
    <DataTable
      data={sets}
      columns={columns}
      rowKey={(s) => s.id}
      columnVisibility={visibility}
      onColumnVisibilityChange={setVisibility}
      onRowClick={onOpen}
      emptyMessage={t(readOnly ? "sd.conceptSets.emptyTableRead" : "sd.conceptSets.emptyTable")}
      labels={{
        columns: t("sd.table.columns"),
        all: t("sd.table.showAll"),
        none: t("sd.table.showNone"),
        results: t("sd.table.results"),
        noResults: t("sd.noResults"),
        filterPlaceholder: t("sd.table.filter"),
      }}
    />
  );
}
