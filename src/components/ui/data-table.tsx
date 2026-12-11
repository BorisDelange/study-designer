/*
 * Written for Study Designer after Linkr's DataTable
 * (apps/web/src/components/ui/data-table.tsx): same look (muted header row,
 * sort arrows, dashed filter fields under the headers, compact rows, a footer
 * with the row count and the column menu), not a copy. Reduced to what these
 * tables need: no TanStack, no resizing, reordering, paging or server mode.
 * Column visibility is held by the caller, so it can be kept between visits
 * (`useColumnVisibility`). Labels come in as props.
 */
import { useMemo, useState, type ReactNode } from "react"
import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react"
import { ColumnVisibilityMenu, type ColumnVisibilityMenuLabels } from "@/components/ui/column-visibility-menu"
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip"
import { TruncatedText } from "@/components/ui/truncated-text"
import {
  filterRows,
  nextSorting,
  sortRows,
  type CellValue,
  type ColumnVisibility,
  type TableSorting,
} from "@/lib/data-table"
import { cn } from "@/lib/utils"

export interface DataTableColumn<T> {
  id: string
  /** Plain-text name, shown in the header and the column menu. Empty for a control column (row actions): never hidden, never sorted. */
  header: string
  /** What the column holds, in a tooltip on its header (a header that is an identifier). */
  headerHint?: ReactNode
  /** Value used for sorting, filtering, and the default cell. */
  accessor?: (row: T) => CellValue
  /** Custom cell; defaults to the accessor's value, truncated with a tooltip. */
  cell?: (row: T) => ReactNode
  /** Default true for a column with a header and an accessor. */
  sortable?: boolean
  /** A text filter under the header. */
  filter?: boolean
  align?: "left" | "center" | "right"
  /** Fixed width in px. Columns without one share what is left. */
  width?: number
  cellClassName?: string
}

export interface DataTableLabels extends ColumnVisibilityMenuLabels {
  /** "results", after the "shown / total" count. */
  results: string
  /** The table holds rows, but none passes the filters. */
  noResults: string
  /** Placeholder of a filter field. */
  filterPlaceholder: string
}

interface DataTableProps<T> {
  data: T[]
  columns: DataTableColumn<T>[]
  rowKey: (row: T) => string | number
  columnVisibility: ColumnVisibility
  onColumnVisibilityChange: (next: ColumnVisibility) => void
  /** Shown when `data` is empty. */
  emptyMessage: string
  labels: DataTableLabels
  rowClassName?: (row: T) => string | undefined
  /**
   * A click on a row opens it. A mouse convenience only: give the row a
   * button too (its name), for the keyboard. A button in the row stops the
   * click from reaching the row.
   */
  onRowClick?: (row: T) => void
  /** Below the rows, inside the frame (an "Add" button). */
  footerAction?: ReactNode
}

/** A column with no width still needs room when the table scrolls sideways. */
const FLEX_COLUMN_MIN_WIDTH = 220

export function DataTable<T>({
  data,
  columns,
  rowKey,
  columnVisibility,
  onColumnVisibilityChange,
  emptyMessage,
  labels,
  rowClassName,
  onRowClick,
  footerAction,
}: DataTableProps<T>) {
  const [sorting, setSorting] = useState<TableSorting>(null)
  const [filters, setFilters] = useState<Record<string, string>>({})

  const hideable = columns.filter((c) => c.header !== "")
  const visible = columns.filter((c) => c.header === "" || columnVisibility[c.id] !== false)
  const hasFilterRow = visible.some((c) => c.filter)

  const shown = useMemo(() => {
    let rows = data
    for (const c of columns) {
      const q = filters[c.id]
      if (!q || !c.filter || !c.accessor) continue
      // A hidden column's filter would narrow the rows with no field to show why.
      if (columnVisibility[c.id] === false) continue
      const acc = c.accessor
      rows = filterRows(rows, (r) => String(acc(r) ?? ""), q)
    }
    if (sorting) {
      const col = columns.find((c) => c.id === sorting.columnId)
      rows = sortRows(rows, col?.accessor, sorting.desc)
    }
    return rows
  }, [data, columns, filters, sorting, columnVisibility])

  const minWidth = visible.reduce((sum, c) => sum + (c.width ?? FLEX_COLUMN_MIN_WIDTH), 0)
  const alignClass = (c: DataTableColumn<T>) =>
    c.align === "center" ? "text-center" : c.align === "right" ? "text-right" : "text-left"

  const setAll = (value: boolean) =>
    onColumnVisibilityChange({ ...columnVisibility, ...Object.fromEntries(hideable.map((c) => [c.id, value])) })

  return (
    <TooltipProvider delayDuration={300}>
      <div className="overflow-hidden rounded-lg border border-border bg-card" data-slot="data-table">
        <div className="overflow-x-auto">
          <table className="w-full table-fixed text-xs" style={{ minWidth }}>
            <colgroup>
              {visible.map((c) => (
                <col key={c.id} style={c.width ? { width: c.width } : undefined} />
              ))}
            </colgroup>
            <thead className="bg-muted/50">
              <tr className="border-b border-border">
                {visible.map((c) => {
                  const canSort = c.header !== "" && !!c.accessor && c.sortable !== false
                  const active = sorting?.columnId === c.id
                  const content = canSort ? (
                    <button
                      type="button"
                      onClick={() => setSorting((s) => nextSorting(s, c.id))}
                      className={cn(
                        "inline-flex max-w-full min-w-0 items-center gap-1 hover:text-foreground",
                        c.align === "center" && "justify-center",
                      )}
                    >
                      <span className="truncate">{c.header}</span>
                      {active ? (
                        sorting!.desc ? (
                          <ArrowDown size={10} className="shrink-0 text-primary" />
                        ) : (
                          <ArrowUp size={10} className="shrink-0 text-primary" />
                        )
                      ) : (
                        <ArrowUpDown size={10} className="shrink-0 text-muted-foreground/40" />
                      )}
                    </button>
                  ) : (
                    <span className="block truncate">{c.header}</span>
                  )
                  return (
                    <th
                      key={c.id}
                      scope="col"
                      aria-sort={active ? (sorting!.desc ? "descending" : "ascending") : undefined}
                      className={cn("h-9 overflow-hidden px-2 align-middle font-medium whitespace-nowrap text-foreground", alignClass(c))}
                    >
                      {c.headerHint ? (
                        <Tooltip>
                          <TooltipTrigger asChild>{content}</TooltipTrigger>
                          <TooltipContent side="top">{c.headerHint}</TooltipContent>
                        </Tooltip>
                      ) : (
                        content
                      )}
                    </th>
                  )
                })}
              </tr>
              {hasFilterRow && (
                <tr className="border-b border-border">
                  {visible.map((c) => (
                    <th key={c.id} className="px-1 py-1 font-normal">
                      {c.filter && (
                        <input
                          value={filters[c.id] ?? ""}
                          onChange={(e) => setFilters((f) => ({ ...f, [c.id]: e.target.value }))}
                          placeholder={labels.filterPlaceholder}
                          aria-label={`${labels.filterPlaceholder} ${c.header}`}
                          className="h-6 w-full rounded border border-dashed border-border bg-transparent px-1.5 text-[10px] outline-none placeholder:text-muted-foreground focus:border-primary"
                        />
                      )}
                    </th>
                  ))}
                </tr>
              )}
            </thead>
            <tbody>
              {shown.length === 0 ? (
                <tr>
                  <td colSpan={visible.length} className="h-16 px-2 text-center text-xs text-muted-foreground">
                    {data.length === 0 ? emptyMessage : labels.noResults}
                  </td>
                </tr>
              ) : (
                shown.map((row) => (
                  <tr
                    key={rowKey(row)}
                    onClick={onRowClick ? () => onRowClick(row) : undefined}
                    className={cn(
                      "border-b border-border transition-colors last:border-b-0 hover:bg-muted/50",
                      onRowClick && "cursor-pointer",
                      rowClassName?.(row),
                    )}
                  >
                    {visible.map((c) => (
                      <td key={c.id} className={cn("overflow-hidden px-2 py-1 align-middle whitespace-nowrap", alignClass(c), c.cellClassName)}>
                        {c.cell ? c.cell(row) : <TruncatedText text={String(c.accessor?.(row) ?? "")} className="text-xs" />}
                      </td>
                    ))}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {footerAction && <div className="border-t border-border px-3 py-2">{footerAction}</div>}

        <div className="flex items-center gap-1 border-t border-border px-3 py-1">
          <span className="text-[10px] text-muted-foreground" data-testid="data-table-count">
            {shown.length} / {data.length} {labels.results}
          </span>
          <ColumnVisibilityMenu
            items={hideable.map((c) => ({ id: c.id, label: c.header, visible: columnVisibility[c.id] !== false }))}
            onToggle={(id, value) => onColumnVisibilityChange({ ...columnVisibility, [id]: value })}
            onSetAll={setAll}
            labels={labels}
          />
        </div>
      </div>
    </TooltipProvider>
  )
}
