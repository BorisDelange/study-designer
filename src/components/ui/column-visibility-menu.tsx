/*
 * Written for Study Designer after Linkr's ColumnVisibilityMenu
 * (apps/web/src/components/ui/column-visibility-menu.tsx): same look and
 * behaviour (gear trigger, "All / None", one checkbox per column), not a copy.
 * Labels come in as props, and there is no search box: these tables have a
 * dozen columns at most.
 */
import { Settings2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"

export interface ColumnVisibilityItem {
  id: string
  label: string
  visible: boolean
}

export interface ColumnVisibilityMenuLabels {
  /** Menu title and the trigger's name. */
  columns: string
  all: string
  none: string
}

interface ColumnVisibilityMenuProps {
  items: ColumnVisibilityItem[]
  onToggle: (id: string, visible: boolean) => void
  onSetAll: (visible: boolean) => void
  labels: ColumnVisibilityMenuLabels
  align?: "start" | "center" | "end"
}

export function ColumnVisibilityMenu({ items, onToggle, onSetAll, labels, align = "start" }: ColumnVisibilityMenuProps) {
  return (
    <DropdownMenu>
      <Tooltip>
        <TooltipTrigger asChild>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon-xs" aria-label={labels.columns} data-testid="column-visibility">
              <Settings2 size={12} />
            </Button>
          </DropdownMenuTrigger>
        </TooltipTrigger>
        <TooltipContent side="top">{labels.columns}</TooltipContent>
      </Tooltip>
      <DropdownMenuContent align={align} className="w-60" onCloseAutoFocus={(e) => e.preventDefault()}>
        <DropdownMenuLabel className="flex items-center justify-between gap-2 text-xs">
          <span>{labels.columns}</span>
          <span className="flex items-center gap-1 font-normal">
            <button type="button" onClick={() => onSetAll(true)} className="text-muted-foreground hover:text-foreground">
              {labels.all}
            </button>
            <span className="text-muted-foreground">/</span>
            <button type="button" onClick={() => onSetAll(false)} className="text-muted-foreground hover:text-foreground">
              {labels.none}
            </button>
          </span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        {items.map((col) => (
          <DropdownMenuCheckboxItem
            key={col.id}
            checked={col.visible}
            onCheckedChange={(checked) => onToggle(col.id, !!checked)}
            // Stay open: several columns are usually toggled in a row.
            onSelect={(e) => e.preventDefault()}
            className="text-xs"
          >
            <span className="truncate">{col.label}</span>
          </DropdownMenuCheckboxItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
