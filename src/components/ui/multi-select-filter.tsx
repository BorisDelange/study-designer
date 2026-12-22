/*
 * Written for Study Designer after the behaviour of Linkr's column select filter
 * (apps/web/src/components/ui/multi-select-filter.tsx): a dashed trigger under the
 * header, a popover with a search field, All / None, and a checkbox per value. Not a copy.
 */
import { useMemo, useState } from "react"
import { ChevronDown, Search, X } from "lucide-react"
import { Checkbox } from "@/components/ui/checkbox"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { filterRows } from "@/lib/data-table"
import { cn } from "@/lib/utils"

export interface MultiSelectFilterLabels {
  /** The search field's placeholder. */
  search: string
  all: string
  none: string
  /** "{n} selected". */
  selected: string
  /** No value matches the search. */
  noMatch: string
}

interface MultiSelectFilterProps {
  /** The values picked; none means no filter. */
  value: string[]
  options: { value: string; label: string }[]
  /** The column's name, in the trigger while nothing is picked and for screen readers. */
  placeholder: string
  onChange: (next: string[]) => void
  labels: MultiSelectFilterLabels
  /** Shown while nothing is picked; an ellipsis by default (a table's column filter). */
  emptyLabel?: string
  /** Draws an option (a status as its badge); its label by default. */
  renderOption?: (option: { value: string; label: string }) => React.ReactNode
  triggerClass: string
}

/** A column filter that picks among the values the column holds. */
export function MultiSelectFilter({ value, options, placeholder, onChange, labels, renderOption, triggerClass, emptyLabel }: MultiSelectFilterProps) {
  const [open, setOpen] = useState(false)
  const [search, setSearch] = useState("")
  const shown = useMemo(() => (search ? filterRows(options, (o) => o.label, search) : options), [options, search])
  const picked = new Set(value)
  const toggle = (v: string) => onChange(picked.has(v) ? value.filter((x) => x !== v) : [...value, v])
  const label = value.length === 0 ? "" : value.length === 1 ? (options.find((o) => o.value === value[0])?.label ?? value[0]) : labels.selected.replace("{n}", String(value.length))

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        if (!next) setSearch("")
      }}
    >
      <div className="relative">
        <PopoverTrigger asChild>
          <button type="button" aria-label={placeholder} className={cn(triggerClass, "flex items-center gap-1 pr-5 text-left")}>
            <span className={cn("min-w-0 flex-1 truncate", value.length === 0 ? "text-muted-foreground" : "text-foreground")}>{label || emptyLabel || "…"}</span>
            {value.length === 0 && <ChevronDown size={10} className="absolute right-1 shrink-0 text-muted-foreground" />}
          </button>
        </PopoverTrigger>
        {value.length > 0 && (
          <button type="button" aria-label={labels.none} onClick={() => onChange([])} className="absolute top-1/2 right-1 -translate-y-1/2 rounded p-0.5 text-muted-foreground hover:text-foreground">
            <X size={10} />
          </button>
        )}
      </div>
      <PopoverContent align="start" className="w-60 p-0" onOpenAutoFocus={(e) => e.preventDefault()}>
        <div className="flex items-center gap-1.5 border-b px-2 py-1.5">
          <Search size={12} className="shrink-0 text-muted-foreground" />
          <input
            autoFocus
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={labels.search}
            aria-label={`${labels.search} ${placeholder}`}
            className="h-6 min-w-0 flex-1 bg-transparent text-xs outline-none placeholder:text-muted-foreground"
          />
        </div>
        <div className="flex items-center gap-1 border-b px-2 py-1">
          <button type="button" className="rounded px-1.5 py-0.5 text-[11px] text-muted-foreground hover:bg-accent hover:text-foreground" onClick={() => onChange([...new Set([...value, ...shown.map((o) => o.value)])])}>
            {labels.all}
          </button>
          <button type="button" className="rounded px-1.5 py-0.5 text-[11px] text-muted-foreground hover:bg-accent hover:text-foreground" onClick={() => onChange(search ? value.filter((v) => !shown.some((o) => o.value === v)) : [])}>
            {labels.none}
          </button>
        </div>
        <ul className="max-h-60 overflow-y-auto py-1" role="listbox" aria-multiselectable aria-label={placeholder}>
          {shown.length === 0 && <li className="px-3 py-2 text-xs text-muted-foreground">{labels.noMatch}</li>}
          {shown.map((o) => (
            <li key={o.value} role="option" aria-selected={picked.has(o.value)}>
              <label className="flex cursor-pointer items-center gap-2 px-2 py-1 text-xs hover:bg-accent">
                <Checkbox checked={picked.has(o.value)} onCheckedChange={() => toggle(o.value)} className="size-3.5" />
                <span className="min-w-0 flex-1 truncate">{renderOption ? renderOption(o) : o.label}</span>
              </label>
            </li>
          ))}
        </ul>
      </PopoverContent>
    </Popover>
  )
}
