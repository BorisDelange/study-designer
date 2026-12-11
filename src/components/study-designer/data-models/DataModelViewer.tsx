import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, BookOpen, Code, Download, FileSpreadsheet, Info, Table, Table2, type LucideIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CardMetaFooter } from "@/components/ui/card-meta-footer";
import { DialogShell } from "@/components/ui/dialog-shell";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ddlTableCount, mappedTables } from "@/lib/study-designer/data-model-view";
import { fromLinkrMapping } from "@/lib/study-designer/linkr-schema";
import type { SchemaPresetSaved } from "@/lib/study-designer/types";
import DataModelMappingView from "../schema/DataModelMappingView";
import LinkrEditingNote from "./LinkrEditingNote";

type ViewerTab = "overview" | "mapping" | "ddl";

interface DataModelViewerProps {
  model: SchemaPresetSaved | null;
  onClose: () => void;
  onExport: (model: SchemaPresetSaved) => void;
  t: (key: string) => string;
  locale: string;
}

/** True when a model from Linkr holds parts Study Designer does not show (kept for its export). */
function linkrPartial(model: SchemaPresetSaved): boolean {
  const mapping = model.linkr?.mapping;
  return !!mapping && fromLinkrMapping(mapping, model.id, model.label).unsupported.length > 0;
}

function StatCard({ icon: Icon, value, label, onClick }: { icon: LucideIcon; value: number; label: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="rounded-xl border bg-card p-4 text-left shadow-sm transition-colors hover:bg-accent">
      <div className="flex items-center gap-3">
        <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-sky-500/10">
          <Icon size={16} className="text-sky-600 dark:text-sky-400" />
        </div>
        <div className="min-w-0">
          <div className="text-2xl font-bold tabular-nums">{value}</div>
          <div className="truncate text-xs text-muted-foreground">{label}</div>
        </div>
      </div>
    </button>
  );
}

/**
 * A data model, read-only, as Linkr shows a schema: an overview (its figures and
 * what it is), its mapping relation by relation, and its DDL when it came with one.
 * Changing it is done in Linkr.
 */
export default function DataModelViewer({ model, onClose, onExport, t, locale }: DataModelViewerProps) {
  const [tab, setTab] = useState<ViewerTab>("overview");
  useEffect(() => {
    if (model) setTab("overview");
  }, [model?.id]);

  const ddl = model?.linkr?.ddl?.trim() ? model.linkr.ddl : undefined;
  const partial = useMemo(() => (model ? linkrPartial(model) : false), [model]);

  return (
    <DialogShell
      open={model !== null}
      onOpenChange={(open) => { if (!open) onClose(); }}
      kind="workbench"
      title={model?.label ?? ""}
      footerExtra={
        model && (
          <Button variant="outline" className="gap-1" onClick={() => onExport(model)}>
            <Download size={14} />
            {t("sd.schema.exportForLinkr")}
          </Button>
        )
      }
    >
      {model && (
        <Tabs value={tab} onValueChange={(v) => setTab(v as ViewerTab)}>
          <TabsList className="shrink-0">
            <TabsTrigger value="overview" className="gap-1.5 px-3"><Info size={14} />{t("sd.dataModels.tabOverview")}</TabsTrigger>
            <TabsTrigger value="mapping" className="gap-1.5 px-3"><Table2 size={14} />{t("sd.dataModels.summaryTitle")}</TabsTrigger>
            {ddl && <TabsTrigger value="ddl" className="gap-1.5 px-3"><Code size={14} />DDL</TabsTrigger>}
          </TabsList>

          <TabsContent value="overview" className="space-y-4">
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
              <StatCard icon={FileSpreadsheet} value={mappedTables(model.mapping).length} label={t("sd.dataModels.statMapped")} onClick={() => setTab("mapping")} />
              <StatCard icon={Table2} value={Object.keys(model.mapping.eventTables).length} label={t("sd.schema.eventTables")} onClick={() => setTab("mapping")} />
              <StatCard icon={BookOpen} value={model.mapping.conceptTables.length} label={t("sd.schema.conceptTables")} onClick={() => setTab("mapping")} />
              {ddl && <StatCard icon={Table} value={ddlTableCount(ddl)} label={t("sd.dataModels.statDdlTables")} onClick={() => setTab("ddl")} />}
            </div>

            <div className="flex flex-col gap-3 rounded-xl border bg-card p-5 pb-0 shadow-sm">
              <div className="flex items-center gap-2">
                <Info size={14} className="text-muted-foreground" />
                <h3 className="text-sm font-semibold">{t("sd.dataModels.about")}</h3>
              </div>
              {model.description && <p className="text-sm break-words text-muted-foreground">{model.description}</p>}
              <div className="flex flex-wrap gap-1">
                {model.linkr && <Badge variant="secondary">Linkr</Badge>}
                {model.version && <Badge variant="outline" className="font-mono">v{model.version}</Badge>}
              </div>
              <CardMetaFooter
                className="-mt-1"
                author={model.createdBy}
                createdAt={model.createdAt}
                updatedAt={model.updatedAt}
                locale={locale}
                labels={{ created: t("sd.common.created"), modified: t("sd.common.modified") }}
              />
            </div>

            {partial && (
              <div role="note" className="flex items-start gap-2 rounded-md border border-warning/40 bg-warning/5 p-3 text-sm">
                <AlertTriangle size={16} className="mt-0.5 shrink-0 text-warning" />
                <p>{t("sd.schema.importedPartial")}</p>
              </div>
            )}
            <LinkrEditingNote t={t} locale={locale} />
          </TabsContent>

          <TabsContent value="mapping">
            <DataModelMappingView mapping={model.mapping} t={t} />
          </TabsContent>

          {ddl && (
            <TabsContent value="ddl">
              <pre data-testid="data-model-ddl" className="overflow-auto rounded-md border bg-muted/30 p-3 font-mono text-xs leading-5">{ddl}</pre>
            </TabsContent>
          )}
        </Tabs>
      )}
    </DialogShell>
  );
}
