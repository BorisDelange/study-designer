/*
 * Written for Study Designer after the behaviour of Linkr's searchable selects: a trigger
 * like a select's, a popover with a search field on top and the options under it, picked with
 * the pointer or the arrows and Enter. Not a copy.
 */
import { useMemo, useRef, useState, type ReactNode } from "react"
import { Check, ChevronDown, Search } from "lucide-react"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { filterRows } from "@/lib/data-table"
import { cn } from "@/lib/utils"

export interface SearchSelectOption {
  value: string
  label: string
  /** Shown after the label, dimmed (an amount); searched too. */
  hint?: string
}

interface SearchSelectProps {
  value: string
  options: SearchSelectOption[]
  onChange: (value: string) => void
  /** In the trigger while nothing is picked, and its name for screen readers. */
  placeholder: string
  /** The search field's placeholder. */
  searchLabel: string
  /** No option matches the search. */
  noMatch: string
  disabled?: boolean
  id?: string
  className?: string
  /** Draws an option in the list; its label and hint by default. */
  renderOption?: (option: SearchSelectOption) => ReactNode
}

/** One value among many, found by typing a few letters. */
export function SearchSelect({ value, options, onChange, placeholder, searchLabel, noMatch, disabled, id, className, renderOption }: SearchSelectProps) {
  const [open, setOpen] = useState(false)
  const [search, setSearch] = useState("")
  const [active, setActive] = useState(0)
  const list = useRef<HTMLUListElement>(null)
  const shown = useMemo(() => (search ? filterRows(options, (o) => `${o.label} ${o.hint ?? ""}`, search) : options), [options, search])
  const picked = options.find((o) => o.value === value)

  const close = () => {
    setOpen(false)
    setSearch("")
  }
  const pick = (o: SearchSelectOption) => {
    onChange(o.value)
    close()
  }
  const moveTo = (i: number) => {
    setActive(i)
    list.current?.querySelectorAll("[role=option]")[i]?.scrollIntoView({ block: "nearest" })
  }

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        if (next) {
          setOpen(true)
          setActive(Math.max(0, options.findIndex((o) => o.value === value)))
        } else close()
      }}
    >
      <PopoverTrigger asChild>
        <button
          type="button"
          id={id}
          disabled={disabled}
          aria-label={placeholder}
          className={cn(
            "flex h-9 w-full min-w-0 items-center gap-2 rounded-md border border-input bg-transparent px-3 text-left text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-input/30",
            className,
          )}
        >
          <span className={cn("min-w-0 flex-1 truncate", !picked && "text-muted-foreground")}>{picked ? picked.label : placeholder}</span>
          <ChevronDown size={16} className="shrink-0 opacity-50" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-[var(--radix-popover-trigger-width)] min-w-64 p-0">
        <div className="flex items-center gap-1.5 border-b px-2 py-1.5">
          <Search size={13} className="shrink-0 text-muted-foreground" />
          <input
            autoFocus
            value={search}
            onChange={(e) => {
              setSearch(e.target.value)
              setActive(0)
            }}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") {
                e.preventDefault()
                moveTo(Math.min(active + 1, shown.length - 1))
              } else if (e.key === "ArrowUp") {
                e.preventDefault()
                moveTo(Math.max(active - 1, 0))
              } else if (e.key === "Enter") {
                e.preventDefault()
                if (shown[active]) pick(shown[active])
              }
            }}
            placeholder={searchLabel}
            aria-label={`${searchLabel} ${placeholder}`}
            className="h-7 min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
          />
        </div>
        <ul ref={list} className="max-h-64 overflow-y-auto py-1" role="listbox" aria-label={placeholder}>
          {shown.length === 0 && <li className="px-3 py-2 text-xs text-muted-foreground">{noMatch}</li>}
          {shown.map((o, i) => (
            <li
              key={o.value}
              role="option"
              aria-selected={o.value === value}
              onMouseEnter={() => setActive(i)}
              onClick={() => pick(o)}
              className={cn("flex cursor-pointer items-center gap-2 px-2 py-1.5 text-sm", i === active && "bg-accent")}
            >
              <Check size={14} className={cn("shrink-0", o.value === value ? "opacity-100" : "opacity-0")} />
              {renderOption ? (
                renderOption(o)
              ) : (
                <>
                  <span className="min-w-0 flex-1 truncate">{o.label}</span>
                  {o.hint && <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{o.hint}</span>}
                </>
              )}
            </li>
          ))}
        </ul>
      </PopoverContent>
    </Popover>
  )
}
