/*
 * Written for Study Designer after Linkr's DataTable
 * (apps/web/src/components/ui/data-table.tsx): same look (muted header row,
 * sort arrows, dashed filter fields under the headers, compact rows, a footer
 * with the row count and the column menu), not a copy. Reduced to what these
 * tables need: no TanStack, no column resizing or reordering, no server mode. Rows
 * are moved by a handle when the caller keeps their order.
 * Column visibility is held by the caller, so it can be kept between visits
 * (`useColumnVisibility`). Labels come in as props.
 */
import { useEffect, useMemo, useState, type MouseEvent as ReactMouseEvent, type ReactNode } from "react"
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight, GripVertical } from "lucide-react"
import { DndContext, closestCenter, KeyboardSensor, PointerSensor, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core"
import { restrictToVerticalAxis } from "@dnd-kit/modifiers"
import { SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable"
import { CSS } from "@dnd-kit/utilities"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { ColumnVisibilityMenu, type ColumnVisibilityMenuLabels } from "@/components/ui/column-visibility-menu"
import { MultiSelectFilter, type MultiSelectFilterLabels } from "@/components/ui/multi-select-filter"
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip"
import { TruncatedText } from "@/components/ui/truncated-text"
import {
  clampPage,
  filterRows,
  pageCountOf,
  pageRows,
  nextSorting,
  sortRows,
  type CellValue,
  type ColumnVisibility,
  type TableSorting,
} from "@/lib/data-table"
import { cn } from "@/lib/utils"

/** A column's filter field, Linkr's (`table-primitives.tsx`): small, dashed, its focus in `--primary`. */
export const FILTER_INPUT_CLASS =
  "h-6 w-full rounded border border-dashed border-border bg-transparent px-1.5 text-[10px] outline-none placeholder:text-muted-foreground focus:border-primary";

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
  /**
   * A filter under the header: `true` a text field, `"select"` a dropdown of the values the
   * column holds (several picked, a search field inside), as Linkr's for a category or a status.
   */
  filter?: boolean | "select"
  /** Draws a value in a select filter's list (a status as its badge). */
  selectOptionRender?: (option: { value: string; label: string }) => ReactNode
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
  /** The page buttons, needed with `pageSize`. */
  previousPage?: string
  nextPage?: string
  /** The page field's name, for screen readers. */
  page?: string
  /** A select filter's popover, needed with `filter: "select"`. */
  select?: MultiSelectFilterLabels
  /** An empty value in a select filter's list. */
  empty?: string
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
  /**
   * Rows per page, as Linkr's tables: previous / page / next at the right of the
   * footer. Without it every row shows.
   */
  pageSize?: number
  /** Filters set when the table opens, by column id (a page that opens it on one dictionary). */
  initialFilters?: Record<string, string | string[]>
  /**
   * Take the height left in a flex column (a picker's dialog) and scroll the rows inside it,
   * the header and its filters staying at the top and the count at the bottom. Without it the
   * table is as tall as its rows and the page scrolls.
   */
  fill?: boolean
  /**
   * Rows picked for an action on several at once, as Linkr's tables in their edit mode: a
   * checkbox starts each row, and the header's checks or unchecks every row the filters
   * show. A click on a row then picks it instead of opening it.
   */
  selection?: {
    selected: ReadonlySet<string | number>
    onChange: (next: Set<string | number>) => void
    /** The header checkbox's name. */
    allLabel: string
    /** A row checkbox's name. */
    rowLabel: (row: T) => string
  }
  /**
   * Rows moved by a handle that starts each row (the order is the caller's, kept in `data`).
   * The handles rest while a sort or a filter is on: the order shown is not the one kept.
   */
  reorder?: {
    onMove: (key: string | number, overKey: string | number) => void
    /** A handle's name ("Move {row}"). */
    handleLabel: (row: T) => string
    /** Why the handles rest, on them while a sort or a filter is on. */
    pausedHint: string
  }
}

/** The handle column of a table whose rows move. */
const HANDLE_COLUMN_WIDTH = 28

/** The checkbox column of a table whose rows are being picked. */
const SELECT_COLUMN_WIDTH = 36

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
  pageSize,
  initialFilters,
  fill = false,
  selection,
  reorder,
}: DataTableProps<T>) {
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }))
  const [sorting, setSorting] = useState<TableSorting>(null)
  // A text filter's words, or a select filter's values; a single value given for a select column picks it.
  const [filters, setFilters] = useState<Record<string, string | string[]>>(() =>
    Object.fromEntries(Object.entries(initialFilters ?? {}).map(([id, v]) => [id, columns.find((c) => c.id === id)?.filter === "select" && typeof v === "string" ? [v] : v])),
  )
  const [page, setPage] = useState(0)

  const hideable = columns.filter((c) => c.header !== "")
  const visible = columns.filter((c) => c.header === "" || columnVisibility[c.id] !== false)
  const hasFilterRow = visible.some((c) => c.filter)

  // A select filter's values: those the column holds, sorted, the empty one last.
  const selectOptions = useMemo(() => {
    const out: Record<string, { value: string; label: string }[]> = {}
    for (const c of columns) {
      if (c.filter !== "select" || !c.accessor) continue
      const values = [...new Set(data.map((r) => String(c.accessor!(r) ?? "")))]
      values.sort((a, b) => (a === "" ? 1 : b === "" ? -1 : a.localeCompare(b, undefined, { numeric: true })))
      out[c.id] = values.map((v) => ({ value: v, label: v || (labels.empty ?? "—") }))
    }
    return out
  }, [columns, data, labels.empty])

  const shown = useMemo(() => {
    let rows = data
    for (const c of columns) {
      const q = filters[c.id]
      if (!q || !q.length || !c.filter || !c.accessor) continue
      // A hidden column's filter would narrow the rows with no field to show why.
      if (columnVisibility[c.id] === false) continue
      const acc = c.accessor
      if (Array.isArray(q)) {
        const picked = new Set(q)
        rows = rows.filter((r) => picked.has(String(acc(r) ?? "")))
      } else rows = filterRows(rows, (r) => String(acc(r) ?? ""), q)
    }
    if (sorting) {
      const col = columns.find((c) => c.id === sorting.columnId)
      rows = sortRows(rows, col?.accessor, sorting.desc)
    }
    return rows
  }, [data, columns, filters, sorting, columnVisibility])

  // A new sort or filter starts again from the first page; a page past the end is brought back.
  useEffect(() => setPage(0), [sorting, filters])
  const pageCount = pageCountOf(shown.length, pageSize)
  const safePage = clampPage(page, shown.length, pageSize)
  const pageOfRows = useMemo(() => pageRows(shown, safePage, pageSize), [shown, safePage, pageSize])

  const handles = !!reorder && !selection
  const filtered = Object.entries(filters).some(([id, q]) => q.length > 0 && columnVisibility[id] !== false)
  const movable = handles && !sorting && !filtered
  const minWidth = visible.reduce((sum, c) => sum + (c.width ?? FLEX_COLUMN_MIN_WIDTH), 0) + (selection ? SELECT_COLUMN_WIDTH : 0) + (handles ? HANDLE_COLUMN_WIDTH : 0)
  const colSpan = visible.length + (selection ? 1 : 0) + (handles ? 1 : 0)
  const onDragEnd = (e: DragEndEvent) => {
    if (reorder && e.over && e.active.id !== e.over.id) reorder.onMove(e.active.id, e.over.id)
  }

  const pickedShown = selection ? shown.filter((r) => selection.selected.has(rowKey(r))).length : 0
  const toggleRow = (row: T) => {
    if (!selection) return
    const next = new Set(selection.selected)
    const key = rowKey(row)
    if (next.has(key)) next.delete(key)
    else next.add(key)
    selection.onChange(next)
  }
  const toggleShown = () => {
    if (!selection) return
    const next = new Set(selection.selected)
    const all = pickedShown === shown.length
    for (const r of shown) {
      if (all) next.delete(rowKey(r))
      else next.add(rowKey(r))
    }
    selection.onChange(next)
  }
  const alignClass = (c: DataTableColumn<T>) =>
    c.align === "center" ? "text-center" : c.align === "right" ? "text-right" : "text-left"

  const setAll = (value: boolean) =>
    onColumnVisibilityChange({ ...columnVisibility, ...Object.fromEntries(hideable.map((c) => [c.id, value])) })

  return (
    <TooltipProvider delayDuration={300}>
      <div className={cn("overflow-hidden rounded-lg border border-border bg-card", fill && "flex min-h-0 flex-1 flex-col")} data-slot="data-table">
        {/* pb-3: room for the horizontal scrollbar, which would otherwise sit over the last row. */}
        <div className={cn("overflow-x-auto pb-3", fill && "min-h-0 flex-1 overflow-y-auto")}>
          <table className="w-full table-fixed text-xs" style={{ minWidth }}>
            <colgroup>
              {handles && <col style={{ width: HANDLE_COLUMN_WIDTH }} />}
              {selection && <col style={{ width: SELECT_COLUMN_WIDTH }} />}
              {visible.map((c) => (
                <col key={c.id} style={c.width ? { width: c.width } : undefined} />
              ))}
            </colgroup>
            {/* Filled, the header stays over the rows as they scroll: opaque, the tint on its rows. */}
            <thead className={cn(fill ? "sticky top-0 z-10 bg-card [&>tr]:bg-muted/50" : "bg-muted/50")}>
              <tr className="border-b border-border">
                {handles && <th scope="col" aria-hidden />}
                {selection && (
                  <th scope="col" className="h-9 px-2 align-middle">
                    <Checkbox
                      checked={pickedShown > 0 && pickedShown === shown.length ? true : pickedShown > 0 ? "indeterminate" : false}
                      disabled={shown.length === 0}
                      onCheckedChange={toggleShown}
                      aria-label={selection.allLabel}
                      className="align-middle"
                    />
                  </th>
                )}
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
                  {handles && <th />}
                  {selection && <th />}
                  {visible.map((c) => (
                    <th key={c.id} className="px-1 py-1 font-normal">
                      {c.filter === "select" && labels.select ? (
                        <MultiSelectFilter
                          value={Array.isArray(filters[c.id]) ? (filters[c.id] as string[]) : []}
                          options={selectOptions[c.id] ?? []}
                          placeholder={`${labels.filterPlaceholder} ${c.header}`}
                          onChange={(v) => setFilters((f) => ({ ...f, [c.id]: v }))}
                          labels={labels.select}
                          renderOption={c.selectOptionRender}
                          triggerClass={FILTER_INPUT_CLASS}
                        />
                      ) : c.filter ? (
                        <input
                          value={typeof filters[c.id] === "string" ? (filters[c.id] as string) : ""}
                          onChange={(e) => setFilters((f) => ({ ...f, [c.id]: e.target.value }))}
                          placeholder={labels.filterPlaceholder}
                          aria-label={`${labels.filterPlaceholder} ${c.header}`}
                          className={FILTER_INPUT_CLASS}
                        />
                      ) : null}
                    </th>
                  ))}
                </tr>
              )}
            </thead>
            <DndContext sensors={sensors} collisionDetection={closestCenter} modifiers={[restrictToVerticalAxis]} onDragEnd={onDragEnd}>
              <SortableContext items={pageOfRows.map(rowKey)} strategy={verticalListSortingStrategy} disabled={!movable}>
                <tbody>
                  {shown.length === 0 ? (
                    <tr>
                      <td colSpan={colSpan} className="h-16 px-2 text-center text-xs text-muted-foreground">
                        {data.length === 0 ? emptyMessage : labels.noResults}
                      </td>
                    </tr>
                  ) : (
                    pageOfRows.map((row) => (
                      <TableRow
                        key={rowKey(row)}
                        id={rowKey(row)}
                        sortable={handles}
                        handle={reorder ? { label: reorder.handleLabel(row), paused: !movable, pausedHint: reorder.pausedHint } : undefined}
                        onClick={selection ? () => toggleRow(row) : onRowClick ? () => onRowClick(row) : undefined}
                        className={cn(
                          "border-b border-border transition-colors last:border-b-0 hover:bg-muted/50",
                          (selection || onRowClick) && "cursor-pointer",
                          selection?.selected.has(rowKey(row)) && "bg-primary/5",
                          rowClassName?.(row),
                        )}
                      >
                        {selection && (
                          <td className="px-2 py-1 align-middle" onClick={(e) => e.stopPropagation()}>
                            <Checkbox
                              checked={selection.selected.has(rowKey(row))}
                              onCheckedChange={() => toggleRow(row)}
                              aria-label={selection.rowLabel(row)}
                              className="align-middle"
                            />
                          </td>
                        )}
                        {visible.map((c) => (
                          <td key={c.id} className={cn("overflow-hidden px-2 py-1 align-middle whitespace-nowrap", alignClass(c), c.cellClassName)}>
                            {c.cell ? c.cell(row) : <TruncatedText text={String(c.accessor?.(row) ?? "")} className="text-xs" />}
                          </td>
                        ))}
                      </TableRow>
                    ))
                  )}
                </tbody>
              </SortableContext>
            </DndContext>
          </table>
        </div>

        {footerAction && <div className="shrink-0 border-t border-border px-3 py-2">{footerAction}</div>}

        <div className="flex shrink-0 items-center gap-1 border-t border-border px-3 py-1">
          <span className="text-[10px] text-muted-foreground" data-testid="data-table-count">
            {shown.length} / {data.length} {labels.results}
          </span>
          <ColumnVisibilityMenu
            items={hideable.map((c) => ({ id: c.id, label: c.header, visible: columnVisibility[c.id] !== false }))}
            onToggle={(id, value) => onColumnVisibilityChange({ ...columnVisibility, [id]: value })}
            onSetAll={setAll}
            labels={labels}
          />
          {pageSize && pageCount > 1 && (
            <div className="ml-auto flex items-center gap-1" data-testid="data-table-pagination">
              <Button
                variant="ghost"
                size="icon-xs"
                onClick={() => setPage(safePage - 1)}
                disabled={safePage === 0}
                aria-label={labels.previousPage}
              >
                <ChevronLeft />
              </Button>
              <PageField page={safePage} pageCount={pageCount} onChange={setPage} label={labels.page} />
              <Button
                variant="ghost"
                size="icon-xs"
                onClick={() => setPage(safePage + 1)}
                disabled={safePage >= pageCount - 1}
                aria-label={labels.nextPage}
              >
                <ChevronRight />
              </Button>
            </div>
          )}
        </div>
      </div>
    </TooltipProvider>
  )
}

/**
 * Whether a click on a row was meant for a control inside it (a button, a link, a field): the
 * row then does not open. Cells need not stop the click, which would keep an open popover (a
 * column filter) from closing: Radix takes a click whose propagation was stopped as handled.
 */
function isControlClick(e: ReactMouseEvent<HTMLElement>): boolean {
  const control = (e.target as Element).closest("button, a, input, select, textarea, label, [role=button], [role=checkbox]")
  return !!control && control !== e.currentTarget && e.currentTarget.contains(control)
}

/**
 * A row; in a table whose rows move, sortable, its handle first (resting, with why, while a
 * sort or a filter is on).
 */
function TableRow({ id, sortable, handle, onClick, className, children }: { id: string | number; sortable: boolean; handle?: { label: string; paused: boolean; pausedHint: string }; onClick?: () => void; className: string; children: ReactNode }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id, disabled: !sortable || handle?.paused })
  return (
    <tr
      ref={sortable ? setNodeRef : undefined}
      style={sortable ? { transform: CSS.Translate.toString(transform), transition } : undefined}
      onClick={onClick ? (e) => { if (!isControlClick(e)) onClick() } : undefined}
      className={cn(className, "group/row", isDragging && "relative z-10 bg-card shadow-md")}
    >
      {sortable && handle && (
        <td className="px-1 py-1 align-middle" onClick={(e) => e.stopPropagation()}>
          <button
            type="button"
            {...attributes}
            {...listeners}
            aria-label={handle.label}
            title={handle.paused ? handle.pausedHint : handle.label}
            aria-disabled={handle.paused || undefined}
            className={cn(
              "flex size-5 items-center justify-center rounded text-muted-foreground",
              handle.paused ? "cursor-not-allowed opacity-30" : "cursor-grab opacity-50 group-hover/row:opacity-100 hover:bg-accent hover:text-foreground focus-visible:opacity-100",
            )}
          >
            <GripVertical size={12} />
          </button>
        </td>
      )}
      {children}
    </tr>
  )
}

/**
 * The current page, typed to jump ("3 / 12"): the number is a field, applied on Enter or
 * when the field is left, a value out of range brought within the pages.
 */
function PageField({ page, pageCount, onChange, label }: { page: number; pageCount: number; onChange: (page: number) => void; label?: string }) {
  const [draft, setDraft] = useState<string | null>(null)
  const commit = () => {
    if (draft === null) return
    const n = Number.parseInt(draft, 10)
    if (Number.isFinite(n)) onChange(Math.min(Math.max(1, n), pageCount) - 1)
    setDraft(null)
  }
  return (
    <span className="flex items-center gap-1 text-[10px] text-muted-foreground tabular-nums">
      <input
        value={draft ?? String(page + 1)}
        onChange={(e) => setDraft(e.target.value.replace(/[^0-9]/g, ""))}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") commit()
          if (e.key === "Escape") setDraft(null)
        }}
        inputMode="numeric"
        aria-label={label}
        className="h-6 w-8 rounded border border-border bg-transparent px-1 text-center text-[10px] text-foreground outline-none focus:border-primary"
      />
      / {pageCount}
    </span>
  )
}
