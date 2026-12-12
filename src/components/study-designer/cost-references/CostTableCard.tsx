import { CalendarRange, Coins, Copy, Download, Landmark, MoreHorizontal, Rows3, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { CardMetaFooter } from "@/components/ui/card-meta-footer";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { TruncatedText } from "@/components/ui/truncated-text";
import { cardMenuTriggerClass, cn } from "@/lib/utils";
import { COST_KINDS, costTableName, currentCostVersion, hasUnpublishedCostChanges, rowCount, sectionInUse, type LibraryCostTable } from "@/lib/study-designer/cost-references";
import { localizedText } from "@/lib/study-designer/protocol-template";
import { COST_KIND_LOOK } from "./cost-kinds";

/** The validity as a card reads it: "2026-01-01 → 2026-12-31", one side alone, or nothing. */
export function validityText(from: string | undefined, to: string | undefined, locale: string): string {
  const d = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString(locale === "en" ? "en-GB" : "fr-FR");
  if (from && to) return `${d(from)} → ${d(to)}`;
  if (from) return `${d(from)} →`;
  if (to) return `→ ${d(to)}`;
  return "";
}

/** A cost table: a click opens its page; the "…" menu duplicates, exports and deletes. */
export default function CostTableCard({ entry, t, locale, onOpen, onDuplicate, onExport, onDelete }: { entry: LibraryCostTable; t: (key: string) => string; locale: string; onOpen: () => void; onDuplicate: () => void; onExport: () => void; onDelete: () => void }) {
  const table = entry.table;
  const name = costTableName(table, locale) || t("sd.ptpl.unnamed");
  const validity = validityText(table.validFrom, table.validTo, locale);
  const rows = rowCount(table);
  const sections = COST_KINDS.filter((k) => sectionInUse(table, k));
  return (
    <Card
      data-testid="cost-table-card"
      role="button"
      tabIndex={0}
      aria-label={name}
      className="relative flex min-h-40 cursor-pointer flex-col gap-0 py-0 transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      onClick={onOpen}
      onKeyDown={(e) => {
        if (e.target !== e.currentTarget) return;
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onOpen();
        }
      }}
    >
      <div className="flex flex-1 flex-col px-4 pt-5">
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
              <Coins size={20} />
            </div>
            <div className="min-w-0 flex-1">
              <TruncatedText text={name} className="text-sm font-medium text-card-foreground" />
              <div className="mt-0.5 flex flex-wrap gap-1">
                <Badge variant="outline">{table.currency}</Badge>
                <Badge variant="outline">v{currentCostVersion(entry).version}</Badge>
                {entry.versions.length > 0 && hasUnpublishedCostChanges(entry) && <Badge variant="outline" className="border-amber-500/50 text-amber-700 dark:text-amber-400">{t("sd.ptpl.changed")}</Badge>}
              </div>
            </div>
          </div>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon-sm" className={cardMenuTriggerClass} aria-label={t("sd.common.actions")} onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
                <MoreHorizontal size={14} />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" onClick={(e) => e.stopPropagation()}>
              <DropdownMenuItem onClick={onDuplicate}>
                <Copy size={14} />
                {t("sd.cost.duplicate")}
              </DropdownMenuItem>
              <DropdownMenuItem onClick={onExport}>
                <Download size={14} />
                {t("sd.cost.export")}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={onDelete} className="text-destructive focus:text-destructive">
                <Trash2 size={14} className="text-destructive" />
                {t("sd.ptpl.delete")}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
        {localizedText(table.description, locale) && <TruncatedText text={localizedText(table.description, locale)} lines={2} className="mt-2 text-xs text-muted-foreground" />}
        <div className="mt-2 flex-1 space-y-1 text-xs text-muted-foreground">
          {table.organization && (
            <div className="flex min-w-0 items-center gap-1.5">
              <Landmark size={12} className="shrink-0" />
              <TruncatedText text={localizedText(table.organization.name, locale)} />
            </div>
          )}
          {validity && (
            <div className="flex items-center gap-1.5">
              <CalendarRange size={12} className="shrink-0" />
              {validity}
            </div>
          )}
          <div className="flex items-center gap-1.5">
            <Rows3 size={12} className="shrink-0" />
            {t(rows === 1 ? "sd.cost.rowsOne" : "sd.cost.rowsMany").replace("{n}", String(rows))}
          </div>
          {sections.length > 0 && (
            <div className="flex flex-wrap gap-1 pt-0.5">
              {sections.map((k) => {
                const look = COST_KIND_LOOK[k];
                const Icon = look.icon;
                return (
                  <span key={k} className={cn("inline-flex items-center gap-1 rounded-md px-1.5 py-0.5", look.tint)}>
                    <Icon size={11} />
                    {t(look.label)}
                  </span>
                );
              })}
            </div>
          )}
        </div>
        <CardMetaFooter author={table.createdBy} createdAt={table.createdAt} updatedAt={table.updatedAt} locale={locale} labels={{ created: t("sd.common.created"), modified: t("sd.common.modified") }} />
      </div>
    </Card>
  );
}
