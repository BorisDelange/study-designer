/*
 * Adapted from Linkr (apps/web/src/components/ui/list-page-toolbar.tsx, InterHop):
 * same layout and behaviour. Study Designer's labels live in the app's context, so
 * the caller passes them in `labels` instead of the component reading i18next.
 * Options may carry a chip colour and a subheading (badges grouped by category).
 */
import { type ReactNode } from "react";
import { ArrowDown, ArrowUp, ArrowUpDown, Check, SlidersHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { SearchInput } from "@/components/ui/search-input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

export interface FilterOption {
  value: string;
  label: string;
  /** A coloured dot before the label (a status colour). */
  dotClass?: string;
  /** Colour classes: the label is drawn as a chip (a badge). */
  badgeClass?: string;
  /** A heading above a run of options (a badge category), printed when it changes. */
  subheading?: string;
}

export interface FilterGroup {
  key: string;
  label: string;
  options: FilterOption[];
  selected: string[];
  onChange: (next: string[]) => void;
}

export interface SortField {
  key: string;
  label: string;
}

export interface SortConfig {
  options: SortField[];
  /** The active sort, or null for the page's default order. */
  value: { key: string; dir: "asc" | "desc" } | null;
  onChange: (next: { key: string; dir: "asc" | "desc" } | null) => void;
}

interface ListPageToolbarProps {
  searchQuery: string;
  onSearchChange: (value: string) => void;
  searchPlaceholder?: string;
  filterGroups?: FilterGroup[];
  sort?: SortConfig;
  labels: { filters: string; sortBy: string; clear: string };
  children?: ReactNode;
  className?: string;
}

/**
 * A list page's toolbar, on its own row under the title: a Filters button (when
 * there is something to filter or sort) opening a popover, then the search.
 */
export function ListPageToolbar({
  searchQuery,
  onSearchChange,
  searchPlaceholder,
  filterGroups,
  sort,
  labels,
  children,
  className,
}: ListPageToolbarProps) {
  const groups = filterGroups?.filter((g) => g.options.length > 0) ?? [];
  const sortFields = sort?.options ?? [];
  const hasPopover = groups.length > 0 || sortFields.length > 0;
  const activeCount = groups.reduce((sum, g) => sum + g.selected.length, 0) + (sort?.value ? 1 : 0);

  const toggle = (group: FilterGroup, value: string) => {
    if (group.selected.includes(value)) group.onChange(group.selected.filter((v) => v !== value));
    else group.onChange([...group.selected, value]);
  };

  // One field at a time; a click cycles ascending → descending → off.
  const cycleSort = (key: string) => {
    if (!sort) return;
    if (sort.value?.key !== key) sort.onChange({ key, dir: "asc" });
    else if (sort.value.dir === "asc") sort.onChange({ key, dir: "desc" });
    else sort.onChange(null);
  };

  const clearAll = () => {
    groups.forEach((g) => g.selected.length && g.onChange([]));
    if (sort?.value) sort.onChange(null);
  };

  const clear =
    activeCount > 0 ? (
      <button type="button" onClick={clearAll} className="shrink-0 text-[11px] text-muted-foreground hover:text-foreground">
        {labels.clear}
      </button>
    ) : null;
  // Clear sits on the first section's header row, so it never adds a row.
  const sectionHeader = (label: string, first: boolean) => (
    <div className="mb-1 flex items-center justify-between gap-2">
      <p className="truncate text-[11px] font-medium text-muted-foreground">{label}</p>
      {first && clear}
    </div>
  );

  return (
    <div className={cn("mt-4 flex items-center gap-2", className)}>
      {hasPopover && (
        <Popover>
          <TooltipProvider delayDuration={300}>
            <Tooltip>
              <TooltipTrigger asChild>
                <PopoverTrigger asChild>
                  <Button
                    variant={activeCount > 0 ? "default" : "outline"}
                    size="sm"
                    aria-label={labels.filters}
                    className="h-9 shrink-0 gap-1.5 px-2.5"
                  >
                    <SlidersHorizontal size={16} />
                    {activeCount > 0 && (
                      <Badge variant="secondary" className="text-[9px] leading-none">
                        {activeCount}
                      </Badge>
                    )}
                  </Button>
                </PopoverTrigger>
              </TooltipTrigger>
              <TooltipContent>{labels.filters}</TooltipContent>
            </Tooltip>
          </TooltipProvider>
          <PopoverContent align="start" className="w-64 p-3">
            <div className="max-h-80 space-y-3 overflow-y-auto">
              {sortFields.length > 0 && (
                <div>
                  {sectionHeader(labels.sortBy, true)}
                  <div className="space-y-0.5">
                    {sortFields.map((field) => {
                      const active = sort?.value?.key === field.key;
                      const dir = active ? sort!.value!.dir : null;
                      return (
                        <button
                          key={field.key}
                          type="button"
                          aria-pressed={active}
                          onClick={() => cycleSort(field.key)}
                          className={cn(
                            "flex w-full items-center gap-2 rounded px-1.5 py-1 text-left text-xs transition-colors",
                            active ? "bg-accent/60" : "hover:bg-accent/30",
                          )}
                        >
                          <span className="flex size-3.5 shrink-0 items-center justify-center">
                            {dir === "asc" ? (
                              <ArrowUp size={13} className="text-primary" strokeWidth={2.5} />
                            ) : dir === "desc" ? (
                              <ArrowDown size={13} className="text-primary" strokeWidth={2.5} />
                            ) : (
                              <ArrowUpDown size={13} className="text-muted-foreground/40" strokeWidth={2} />
                            )}
                          </span>
                          <span className="truncate">{field.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
              {groups.map((group, gi) => (
                <div key={group.key}>
                  {sectionHeader(group.label, sortFields.length === 0 && gi === 0)}
                  <div className="space-y-0.5">
                    {group.options.map((opt, oi) => {
                      const checked = group.selected.includes(opt.value);
                      const heading = opt.subheading && opt.subheading !== group.options[oi - 1]?.subheading ? opt.subheading : null;
                      return (
                        <div key={opt.value}>
                          {heading && (
                            <p className={cn("truncate px-1.5 text-[10px] font-medium text-muted-foreground/70", oi > 0 && "mt-1.5")}>{heading}</p>
                          )}
                          <button
                            type="button"
                            role="menuitemcheckbox"
                            aria-checked={checked}
                            onClick={() => toggle(group, opt.value)}
                            className={cn(
                              "flex w-full items-center gap-2 rounded px-1.5 py-1 text-left text-xs transition-colors",
                              checked ? "bg-accent/60" : "hover:bg-accent/30",
                            )}
                          >
                            <span
                              className={cn(
                                "flex size-3.5 shrink-0 items-center justify-center rounded-sm border",
                                checked ? "border-primary bg-primary text-primary-foreground" : "border-muted-foreground/30",
                              )}
                            >
                              {checked && <Check size={10} strokeWidth={3} />}
                            </span>
                            {opt.dotClass && <span className={cn("size-1.5 shrink-0 rounded-full", opt.dotClass)} />}
                            {opt.badgeClass !== undefined ? (
                              <span className={cn("truncate rounded-full px-2 py-0.5 text-[10px] font-medium", opt.badgeClass)}>{opt.label}</span>
                            ) : (
                              <span className="truncate">{opt.label}</span>
                            )}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </PopoverContent>
        </Popover>
      )}

      <SearchInput
        value={searchQuery}
        onChange={onSearchChange}
        placeholder={searchPlaceholder}
        clearLabel={labels.clear}
        className="flex-1"
      />

      {children}
    </div>
  );
}
