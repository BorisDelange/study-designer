import { useMemo } from "react";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { TruncatedText } from "@/components/ui/truncated-text";
import { useColumnVisibility } from "@/hooks/use-column-visibility";
import {
  CONCEPT_SET_COLUMNS_STORAGE_KEY,
  DEFAULT_CONCEPT_SET_COLUMNS,
  conceptSetDictionary,
  formatRetainedRange,
  getConceptSetName,
  getConceptSetOrganization,
} from "@/lib/study-designer/concept-sets";
import type { ConceptSet } from "@/lib/study-designer/types";
import { tableLabels } from "../../ui/table-labels";
import { conceptSetColumns } from "../../vocabularies/concept-set-columns";

interface ConceptSetsTableProps {
  sets: ConceptSet[];
  locale: string;
  readOnly: boolean;
  onOpen: (set: ConceptSet) => void;
  onDelete: (set: ConceptSet) => void;
  /** The sets picked for an action on several at once; null when the rows are not being picked. */
  selected: ReadonlySet<string> | null;
  onSelectedChange: (next: Set<string>) => void;
  t: (key: string) => string;
}

/**
 * The protocol's concept sets: sortable, filterable, columns shown or hidden, the same
 * columns as the installed dictionaries' list, then the unit and values retained. A row
 * opens its set; while rows are picked, a click picks it.
 */
export default function ConceptSetsTable({ sets, locale, readOnly, onOpen, onDelete, selected, onSelectedChange, t }: ConceptSetsTableProps) {
  const [visibility, setVisibility] = useColumnVisibility(CONCEPT_SET_COLUMNS_STORAGE_KEY, DEFAULT_CONCEPT_SET_COLUMNS);
  const picking = selected !== null;

  const columns = useMemo<DataTableColumn<ConceptSet>[]>(() => {
    const cols: DataTableColumn<ConceptSet>[] = [
      ...conceptSetColumns<ConceptSet>({ t, locale, set: (s) => s, dictionary: conceptSetDictionary, onOpen: picking ? undefined : onOpen }),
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
      {
        id: "organization",
        header: t("sd.conceptSets.detail.organization"),
        accessor: (s) => getConceptSetOrganization(s),
        filter: true,
        width: 140,
        cellClassName: "text-muted-foreground",
      },
    ];

    if (!readOnly && !picking) {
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
  }, [locale, readOnly, picking, onOpen, onDelete, t]);

  return (
    <DataTable
      data={sets}
      columns={columns}
      rowKey={(s) => s.id}
      columnVisibility={visibility}
      onColumnVisibilityChange={setVisibility}
      onRowClick={onOpen}
      emptyMessage={t(readOnly ? "sd.conceptSets.emptyTableRead" : "sd.conceptSets.emptyTable")}
      labels={tableLabels(t)}
      pageSize={25}
      selection={
        selected
          ? {
              selected,
              onChange: (next) => onSelectedChange(new Set([...next].map(String))),
              allLabel: t("sd.conceptSets.selectAll"),
              rowLabel: (s) => t("sd.conceptSets.selectSet").replace("{name}", getConceptSetName(s, locale)),
            }
          : undefined
      }
    />
  );
}
