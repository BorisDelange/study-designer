import { Copy, Database, Download, Eye, MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { CardMetaFooter } from "@/components/ui/card-meta-footer";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { TruncatedText } from "@/components/ui/truncated-text";
import { mappingSummary } from "@/lib/study-designer/data-model-library";
import type { SchemaMapping, SchemaPresetSaved } from "@/lib/study-designer/types";
import { cardMenuTriggerClass } from "@/lib/utils";

interface DataModelCardProps {
  /** A model of the library, or a built-in one (id, label and mapping only). */
  model: Pick<SchemaPresetSaved, "label" | "mapping"> & Partial<SchemaPresetSaved>;
  builtIn?: boolean;
  t: (key: string) => string;
  locale: string;
  /** Edit (a model of the library) or view (a built-in one). */
  onOpen: () => void;
  onDuplicate: () => void;
  onExport?: () => void;
  onDelete?: () => void;
}

/** The tables a model reads, when it has no description. */
function tablesLine(mapping: SchemaMapping, t: (key: string) => string): string {
  const s = mappingSummary(mapping);
  const events = t(`sd.dataModels.eventCount.${s.events.length === 1 ? "one" : "other"}`).replace("{n}", String(s.events.length));
  return [s.patient, s.visit, events].filter(Boolean).join(" · ");
}

/** A data model: a click opens it (edit, or view when built in); the "…" menu holds the rest. */
export default function DataModelCard({ model, builtIn = false, t, locale, onOpen, onDuplicate, onExport, onDelete }: DataModelCardProps) {
  return (
    <Card
      data-testid="data-model-card"
      role="button"
      tabIndex={0}
      aria-label={model.label}
      className="relative flex min-h-44 cursor-pointer flex-col gap-0 py-0 transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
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
        <div className="flex flex-1 items-center gap-4">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-sky-500/10">
            <Database size={20} className="text-sky-600 dark:text-sky-400" />
          </div>
          <div className="min-w-0 flex-1">
            <TruncatedText text={model.label} className="text-sm font-medium text-card-foreground" />
            <TruncatedText text={model.description || tablesLine(model.mapping, t)} lines={2} className="mt-0.5 text-xs text-muted-foreground" />
            <div className="mt-1.5 flex flex-wrap gap-1">
              {builtIn && <Badge variant="secondary">{t("sd.dataModels.builtIn")}</Badge>}
              {model.linkr && <Badge variant="secondary">Linkr</Badge>}
              {model.version && <Badge variant="outline">v{model.version}</Badge>}
            </div>
          </div>
          <div className="-mt-1 self-start">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  className={cardMenuTriggerClass}
                  aria-label={t("sd.common.actions")}
                  onClick={(e) => e.stopPropagation()}
                  onKeyDown={(e) => e.stopPropagation()}
                >
                  <MoreHorizontal size={14} />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" onClick={(e) => e.stopPropagation()}>
                <DropdownMenuItem onClick={onOpen}>
                  {builtIn ? <Eye size={14} /> : <Pencil size={14} />}
                  {t(builtIn ? "sd.dataModels.view" : "sd.dataModels.edit")}
                </DropdownMenuItem>
                <DropdownMenuItem onClick={onDuplicate}>
                  <Copy size={14} />
                  {t("sd.dataModels.duplicate")}
                </DropdownMenuItem>
                {onExport && (
                  <DropdownMenuItem onClick={onExport}>
                    <Download size={14} />
                    {t("sd.schema.exportForLinkr")}
                  </DropdownMenuItem>
                )}
                {onDelete && (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onClick={onDelete} className="text-destructive focus:text-destructive">
                      <Trash2 size={14} className="text-destructive" />
                      {t("sd.dataModels.delete")}
                    </DropdownMenuItem>
                  </>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
        {builtIn ? (
          <div className="pt-3 pb-2">
            <p className="border-t pt-2 text-xs text-muted-foreground">{t("sd.dataModels.builtInFooter")}</p>
          </div>
        ) : (
          <CardMetaFooter
            author={model.createdBy}
            createdAt={model.createdAt}
            updatedAt={model.updatedAt}
            locale={locale}
            labels={{ created: t("sd.common.created"), modified: t("sd.common.modified") }}
          />
        )}
      </div>
    </Card>
  );
}
