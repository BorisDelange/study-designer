import { BookMarked, PenLine } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import type { DataTableColumn } from "@/components/ui/data-table";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { getConceptSetCategory, getConceptSetName, getConceptSetSubcategory } from "@/lib/study-designer/concept-sets";
import type { ConceptSet } from "@/lib/study-designer/types";
import ReviewStatusBadge, { reviewStatusLabel } from "./ReviewStatusBadge";

/**
 * Where a set comes from, as a badge: the data dictionary's name (cut when too long, in
 * full on hover), or "Manual" for a set written in the protocol.
 */
export function DictionaryBadge({ name, t }: { name: string; t: (key: string) => string }) {
  const manual = !name;
  const label = manual ? t("sd.conceptSets.manual") : name;
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Badge
          variant={manual ? "outline" : "secondary"}
          data-testid="concept-set-source"
          className={
            manual
              ? "max-w-full gap-1 text-muted-foreground"
              : "max-w-full gap-1 border-transparent bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
          }
        >
          {manual ? <PenLine size={11} className="shrink-0" /> : <BookMarked size={11} className="shrink-0" />}
          <span className="min-w-0 truncate">{label}</span>
        </Badge>
      </TooltipTrigger>
      <TooltipContent side="top">{manual ? t("sd.conceptSets.manualHint") : t("sd.conceptSets.dictionaryHint").replace("{name}", name)}</TooltipContent>
    </Tooltip>
  );
}

interface ConceptSetColumnsOptions<R> {
  t: (key: string) => string;
  locale: string;
  set: (row: R) => ConceptSet;
  /** The row's dictionary name; "" for a set written by hand. */
  dictionary: (row: R) => string;
  /** The name opens the set; without it (rows being picked), the name is plain text. */
  onOpen?: (row: R) => void;
}

/**
 * The columns a concept set shows wherever sets are listed, the protocol's Concept sets page
 * and the installed dictionaries' list, so both read the same (as Linkr's
 * `concept-set-columns.tsx`): category, subcategory, name, items, dictionary, version, status.
 * Category, subcategory, dictionary and status are filtered from a dropdown of their values.
 */
export function conceptSetColumns<R>({ t, locale, set, dictionary, onOpen }: ConceptSetColumnsOptions<R>): DataTableColumn<R>[] {
  const statusText = (r: R) => {
    const status = set(r).metadata?.reviewStatus;
    return status ? reviewStatusLabel(status, t) : "";
  };
  return [
    { id: "category", header: t("sd.conceptSets.category"), accessor: (r) => getConceptSetCategory(set(r), locale), filter: "select", width: 140, cellClassName: "text-muted-foreground" },
    { id: "subcategory", header: t("sd.conceptSets.subcategory"), accessor: (r) => getConceptSetSubcategory(set(r), locale), filter: "select", width: 140, cellClassName: "text-muted-foreground" },
    {
      id: "name",
      header: t("sd.conceptSets.name"),
      accessor: (r) => getConceptSetName(set(r), locale),
      filter: true,
      cell: (r) =>
        onOpen ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpen(r);
            }}
            className="block max-w-full truncate text-left font-medium text-foreground"
          >
            {getConceptSetName(set(r), locale) || <span className="text-muted-foreground">{t("sd.conceptSets.untitled")}</span>}
          </button>
        ) : (
          <span className="block max-w-full truncate font-medium text-foreground">{getConceptSetName(set(r), locale)}</span>
        ),
    },
    { id: "items", header: t("sd.dictionaries.colItems"), accessor: (r) => set(r).expression.items.length, align: "right", width: 96, cellClassName: "tabular-nums" },
    {
      id: "dictionary",
      header: t("sd.dictionaries.colDictionary"),
      accessor: (r) => dictionary(r) || t("sd.conceptSets.manual"),
      filter: "select",
      width: 140,
      cell: (r) => <DictionaryBadge name={dictionary(r)} t={t} />,
    },
    { id: "version", header: t("sd.conceptSets.detail.version"), accessor: (r) => set(r).metadata?.version ?? "", filter: true, width: 90, cellClassName: "font-mono text-muted-foreground" },
    {
      id: "status",
      header: t("sd.dictionaries.colStatus"),
      accessor: statusText,
      filter: "select",
      // "Approuvé par un expert" whole, with room around it.
      width: 170,
      align: "center",
      cell: (r) => {
        const status = set(r).metadata?.reviewStatus;
        return status ? <ReviewStatusBadge status={status} label={reviewStatusLabel(status, t)} /> : null;
      },
    },
  ];
}
