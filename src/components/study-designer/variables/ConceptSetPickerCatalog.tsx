import { useMemo, useState } from "react";
import { Check, Loader2, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { getConceptSetName } from "@/lib/study-designer/concept-sets";
import type { ColumnVisibility } from "@/lib/data-table";
import type { ConceptSet } from "@/lib/study-designer/types";
import { tableLabels } from "../ui/table-labels";
import { conceptSetColumns } from "../vocabularies/concept-set-columns";
import { reviewStatusLabel } from "../vocabularies/ReviewStatusBadge";

/** The columns the picker shows, in this order; the dictionary and the version are the dictionary's own. */
const PICKER_COLUMNS = ["category", "subcategory", "name", "status", "items"];

interface ConceptSetPickerCatalogProps {
  catalog: ConceptSet[];
  locale: string;
  t: (key: string) => string;
  /** The sets picked to add several at once; null where one set is picked (a variable's). */
  selected: ReadonlySet<string> | null;
  onSelectedChange: (next: Set<string>) => void;
  addedIds: ReadonlySet<string>;
  addingIds: ReadonlySet<string>;
  onAdd: (set: ConceptSet) => void;
  onOpen: (set: ConceptSet) => void;
}

/**
 * A dictionary's concept sets, to add to the protocol: the columns every list of sets shows
 * (`conceptSetColumns`), then the add action. Deprecated sets are filtered out when the table
 * opens; their status is ticked in the Status filter to show them.
 */
export default function ConceptSetPickerCatalog({
  catalog,
  locale,
  t,
  selected,
  onSelectedChange,
  addedIds,
  addingIds,
  onAdd,
  onOpen,
}: ConceptSetPickerCatalogProps) {
  const [visibility, setVisibility] = useState<ColumnVisibility>(() => Object.fromEntries(PICKER_COLUMNS.map((id) => [id, true])));

  /** A row's action: Add, the spinner while it is added, then the Added chip. */
  const actionOf = (set: ConceptSet) =>
    addedIds.has(set.id) ? (
      <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-medium text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400">
        <Check className="h-2.5 w-2.5" />
        {t("sd.conceptSets.added")}
      </span>
    ) : addingIds.has(set.id) ? (
      <Loader2 className="inline h-3 w-3 animate-spin text-muted-foreground" />
    ) : (
      <Button
        variant="ghost"
        size="xs"
        className="gap-0.5 text-[11px]"
        // Not stopped: the table ignores a click on a button, and a stopped click would
        // leave an open column filter open (`isControlClick`, ui/data-table).
        onClick={() => onAdd(set)}
      >
        <Plus className="h-3 w-3" />
        {t("sd.conceptSets.add")}
      </Button>
    );

  const columns = useMemo<DataTableColumn<ConceptSet>[]>(() => {
    const shared = conceptSetColumns<ConceptSet>({ t, locale, set: (s) => s, dictionary: () => "", onOpen });
    const ordered = PICKER_COLUMNS.flatMap((id) => shared.filter((c) => c.id === id));
    return [
      ...ordered,
      {
        id: "actions",
        header: "",
        width: 110,
        align: "center",
        // One height whatever it shows: a row does not move as its set is added.
        cell: (set) => <span className="inline-flex h-6 items-center justify-center">{actionOf(set)}</span>,
      },
    ];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [t, locale, onOpen, onAdd, addedIds, addingIds]);

  // Every status the sets carry but Deprecated, when one is: the table opens without them.
  const initialFilters = useMemo(() => {
    const deprecated = reviewStatusLabel("deprecated", t);
    const statuses = [...new Set(catalog.map((s) => (s.metadata?.reviewStatus ? reviewStatusLabel(s.metadata.reviewStatus, t) : "")))];
    return statuses.includes(deprecated) ? { status: statuses.filter((s) => s !== deprecated) } : undefined;
    // Read once, when the table opens on a dictionary.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <DataTable
      data={catalog}
      columns={columns}
      rowKey={(s) => s.id}
      columnVisibility={visibility}
      onColumnVisibilityChange={setVisibility}
      onRowClick={onOpen}
      emptyMessage={t("sd.noResults")}
      labels={tableLabels(t)}
      initialFilters={initialFilters}
      fill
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
