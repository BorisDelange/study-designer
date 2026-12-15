import { useMemo, useState } from "react";
import { Ban, Check, ListChecks, Pencil, Plus, SquareX, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { TruncatedText } from "@/components/ui/truncated-text";
import { useColumnVisibility } from "@/hooks/use-column-visibility";
import {
  CONCEPT_COLUMNS_STORAGE_KEY,
  DEFAULT_CONCEPT_COLUMNS,
  type ConceptColumnId,
} from "@/lib/study-designer/concept-set-items";
import { isCustomConceptId } from "@/lib/study-designer/custom-concepts";
import type { ConceptSetItem } from "@/lib/study-designer/types";
import { cn } from "@/lib/utils";

/** A concept with its place in the set: rows are sorted and filtered, actions act on `index`. */
interface ConceptRow {
  item: ConceptSetItem;
  index: number;
}

interface ConceptItemsTableProps {
  items: ConceptSetItem[];
  readOnly: boolean;
  onEdit: (index: number) => void;
  onDelete: (index: number) => void;
  /** Deletes the concepts picked at once (their indexes), after the page asks. */
  onDeleteMany: (indexes: number[]) => void;
  onAdd: () => void;
  t: (key: string) => string;
}

/** S / C / NS, as Linkr's concept tables show `standard_concept`. */
function StandardBadge({ value, t }: { value: string | undefined; t: (key: string) => string }) {
  const kind = value === "S" || value === "C" ? value : "none";
  const badge =
    kind === "S" ? (
      <Badge className="border-transparent bg-emerald-600 px-1 py-0.5 text-[9px] leading-none text-white">S</Badge>
    ) : kind === "C" ? (
      <Badge variant="secondary" className="px-1 py-0.5 text-[9px] leading-none">C</Badge>
    ) : (
      <Badge variant="outline" className="px-1 py-0.5 text-[9px] leading-none text-muted-foreground">NS</Badge>
    );
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span className="inline-flex" aria-label={t(`sd.conceptSets.standard.${kind}`)}>{badge}</span>
      </TooltipTrigger>
      <TooltipContent side="top">{t(`sd.conceptSets.standard.${kind}`)}</TooltipContent>
    </Tooltip>
  );
}

function FlagCell({ on, label, danger }: { on: boolean; label: string; danger?: boolean }) {
  if (!on) return <span className="text-muted-foreground/40" aria-hidden>–</span>;
  const Icon = danger ? Ban : Check;
  return (
    <span className="inline-flex" role="img" aria-label={label}>
      <Icon size={14} className={danger ? "text-destructive" : "text-emerald-600 dark:text-emerald-400"} />
    </span>
  );
}

/** The concepts of one set, Linkr-style: sortable, filterable, columns shown or hidden. */
export default function ConceptItemsTable({ items, readOnly, onEdit, onDelete, onDeleteMany, onAdd, t }: ConceptItemsTableProps) {
  const [visibility, setVisibility] = useColumnVisibility(CONCEPT_COLUMNS_STORAGE_KEY, DEFAULT_CONCEPT_COLUMNS);
  // The concepts picked for an action on several at once, as the sets' list: null while not picking.
  const [selected, setSelected] = useState<Set<number> | null>(null);
  const picking = selected !== null && !readOnly;
  const rows = useMemo<ConceptRow[]>(() => items.map((item, index) => ({ item, index })), [items]);

  const columns = useMemo<DataTableColumn<ConceptRow>[]>(() => {
    const text = (id: ConceptColumnId, header: string, get: (c: ConceptSetItem["concept"]) => string | undefined, width?: number, mono?: boolean): DataTableColumn<ConceptRow> => ({
      id,
      header,
      accessor: (r) => get(r.item.concept) ?? "",
      filter: true,
      width,
      cell: mono ? (r) => <TruncatedText text={get(r.item.concept) ?? ""} className="font-mono text-xs" /> : undefined,
    });
    const flag = (id: "isExcluded" | "includeDescendants" | "includeMapped", width: number): DataTableColumn<ConceptRow> => ({
      id,
      header: t(`sd.conceptSets.column.${id}`),
      accessor: (r) => !!r.item[id],
      align: "center",
      width,
      cell: (r) => <FlagCell on={!!r.item[id]} label={t(`sd.conceptSets.flag.${id}`)} danger={id === "isExcluded"} />,
    });

    const cols: DataTableColumn<ConceptRow>[] = [
      {
        ...text("conceptId", t("sd.conceptSets.conceptId"), (c) => c.conceptId, 140, true),
        cell: (r) => (
          <span className="flex min-w-0 items-center gap-1">
            <TruncatedText text={r.item.concept.conceptId} className="font-mono text-xs" />
            {isCustomConceptId(r.item.concept.conceptId) && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Badge variant="outline" className="shrink-0 px-1 py-0.5 text-[9px] leading-none">{t("sd.conceptSets.custom.badge")}</Badge>
                </TooltipTrigger>
                <TooltipContent side="top">{t("sd.conceptSets.custom.badgeHint")}</TooltipContent>
              </Tooltip>
            )}
          </span>
        ),
      },
      text("conceptName", t("sd.conceptSets.conceptName"), (c) => c.conceptName),
      text("domainId", t("sd.conceptSets.domainId"), (c) => c.domainId, 120),
      text("vocabularyId", t("sd.conceptSets.vocabularyId"), (c) => c.vocabularyId, 110),
      text("conceptClassId", t("sd.conceptSets.conceptClassId"), (c) => c.conceptClassId, 130),
      text("conceptCode", t("sd.conceptSets.conceptCode"), (c) => c.conceptCode, 110, true),
      {
        id: "standardConcept",
        header: t("sd.conceptSets.standardConcept"),
        accessor: (r) => r.item.concept.standardConcept ?? "",
        align: "center",
        width: 84,
        cell: (r) => <StandardBadge value={r.item.concept.standardConcept} t={t} />,
      },
      flag("isExcluded", 70),
      flag("includeDescendants", 116),
      flag("includeMapped", 80),
    ];

    if (!readOnly && !picking) {
      cols.push({
        id: "_actions",
        header: "",
        width: 64,
        align: "right",
        cell: (r) => (
          <div className="flex items-center justify-end gap-0.5">
            <Button
              variant="ghost"
              size="icon-xs"
              onClick={() => onEdit(r.index)}
              aria-label={t("sd.conceptSets.editConcept")}
              className="text-muted-foreground hover:text-foreground"
            >
              <Pencil />
            </Button>
            <Button
              variant="ghost"
              size="icon-xs"
              onClick={() => onDelete(r.index)}
              aria-label={t("sd.conceptSets.removeConcept")}
              className="text-muted-foreground hover:text-destructive"
            >
              <Trash2 />
            </Button>
          </div>
        ),
      });
    }
    return cols;
  }, [readOnly, picking, onEdit, onDelete, t]);

  return (
    <div className="space-y-3">
      {!readOnly && items.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          {picking && (
            <>
              <Button variant="outline" size="sm-tight" onClick={() => setSelected(new Set())} disabled={selected.size === 0}>
                <SquareX size={12} />
                {t("sd.conceptSets.deselectAll")}
              </Button>
              <Button
                variant="destructive"
                size="sm-tight"
                disabled={selected.size === 0}
                onClick={() => {
                  onDeleteMany([...selected]);
                  setSelected(new Set());
                }}
              >
                <Trash2 size={12} />
                {t("sd.conceptSets.deleteSelected").replace("{count}", String(selected.size))}
              </Button>
            </>
          )}
          <Button variant="outline" size="sm" className="ml-auto" onClick={() => setSelected(picking ? null : new Set())}>
            {picking ? <Check size={14} /> : <ListChecks size={14} />}
            {t(picking ? "sd.conceptSets.exitSelection" : "sd.conceptSets.select")}
          </Button>
        </div>
      )}
    <DataTable
      data={rows}
      columns={columns}
      rowKey={(r) => r.index}
      columnVisibility={visibility}
      onColumnVisibilityChange={setVisibility}
      emptyMessage={t("sd.conceptSets.noConcepts")}
      rowClassName={(r) => cn(r.item.isExcluded && "text-muted-foreground")}
      labels={{
        columns: t("sd.table.columns"),
        all: t("sd.table.showAll"),
        none: t("sd.table.showNone"),
        results: t("sd.table.results"),
        noResults: t("sd.noResults"),
        filterPlaceholder: t("sd.table.filter"),
      }}
      selection={
        picking
          ? {
              selected,
              onChange: (next) => setSelected(new Set([...next].map(Number))),
              allLabel: t("sd.conceptSets.selectAll"),
              rowLabel: (r) => t("sd.conceptSets.selectSet").replace("{name}", r.item.concept.conceptName || r.item.concept.conceptId),
            }
          : undefined
      }
      footerAction={
        readOnly || picking ? undefined : (
          <Button variant="outline" size="sm" onClick={onAdd}>
            <Plus size={14} />
            {t("sd.conceptSets.addConcept")}
          </Button>
        )
      }
    />
    </div>
  );
}
