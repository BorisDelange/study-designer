import { useMemo } from "react";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import {
  buildExampleRows,
  isIdentifierKind,
  type DataCollectionTableColumn,
  type ExampleRow,
} from "@/lib/study-designer/data-collection";
import type { ColumnVisibility } from "@/lib/data-table";

interface DataCollectionPreviewProps {
  columns: DataCollectionTableColumn[];
  t: (key: string) => string;
  /** The columns shown, held by the page so they survive a switch to the other tab. */
  visibility: ColumnVisibility;
  onVisibilityChange: (next: ColumnVisibility) => void;
}

/** A variable column's tooltip: its name, then its four dimensions. */
function ColumnDetails({ label, details }: { label: string; details: { label: string; value: string }[] }) {
  return (
    <div className="space-y-1 text-left" data-testid="data-collection-column-details">
      <p className="font-semibold">{label}</p>
      <table className="border-collapse">
        <tbody>
          {details.map((d) => (
            <tr key={d.label}>
              <td className="whitespace-nowrap py-px pr-3 align-top opacity-70">{d.label}</td>
              <td className="py-px">{d.value}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Wide enough for the header and its sort arrow, so identifiers are not cut. */
function columnWidth(name: string): number {
  return Math.min(260, Math.max(110, name.length * 7 + 36));
}

/**
 * The data collection table as the Excel export writes it, filled with made-up identifiers
 * so its shape (one row per unit stay, hospitalization or patient) can be read.
 */
export default function DataCollectionPreview({ columns, t, visibility, onVisibilityChange: setVisibility }: DataCollectionPreviewProps) {
  const rows = useMemo(() => buildExampleRows(columns), [columns]);

  const tableColumns = useMemo<DataTableColumn<ExampleRow>[]>(
    () =>
      columns.map((c) => ({
        id: c.key,
        header: c.name,
        headerHint: c.details ? <ColumnDetails label={c.label} details={c.details} /> : c.label !== c.name ? c.label : undefined,
        accessor: (r) => r.values[c.key],
        width: columnWidth(c.name),
        cellClassName: isIdentifierKind(c.kind) ? "font-mono text-muted-foreground" : undefined,
      })),
    [columns],
  );

  if (columns.length === 0) {
    return (
      <p className="rounded-lg border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">
        {t("sd.dataCollection.emptyTable")}
      </p>
    );
  }

  return (
    <DataTable
      data={rows}
      columns={tableColumns}
      rowKey={(r) => r.index}
      columnVisibility={visibility}
      onColumnVisibilityChange={setVisibility}
      emptyMessage={t("sd.dataCollection.emptyTable")}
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
