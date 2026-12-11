import { useUrlTab } from "@/hooks/use-url-tab";
import { useStudyDesigner } from "../context/StudyDesignerContext";
import SchemaMappingEditor from "../schema/SchemaMappingEditor";
import SchemaLibrary from "../schema/SchemaLibrary";
import SchemaCatalog from "../schema/SchemaCatalog";
import { usePresetImport } from "../schema/use-preset-import";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Bookmark, CheckCircle2, Library, Table2, X } from "lucide-react";

const SCHEMA_TABS = ["mapping", "saved", "catalog"] as const;
type SchemaTab = (typeof SCHEMA_TABS)[number];

export default function SchemaSection() {
  const { activeProject, state, t } = useStudyDesigner();
  const [tab, setTab] = useUrlTab<SchemaTab>({ key: `schema:${activeProject?.id}`, tabs: SCHEMA_TABS, defaultTab: "mapping" });
  const presetImport = usePresetImport();
  const savedCount = state.customSchemaPresets.length;
  const notice = presetImport.notice;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-foreground">
          {t("sd.schema.title")}
        </h2>
        <p className="text-sm text-muted-foreground mt-1">
          {t("sd.schema.desc")}
        </p>
      </div>

      {/* The protocol's mapping, the schemas saved in this browser (shared with
          Linkr through its export format), and Linkr's catalog of schemas. */}
      <Tabs value={tab} onValueChange={(v) => setTab(v as SchemaTab)}>
        <TabsList className="w-full">
          <TabsTrigger value="mapping" className="flex-1 gap-1.5">
            <Table2 size={14} />
            {t("sd.schema.tabMapping")}
          </TabsTrigger>
          <TabsTrigger value="saved" className="flex-1 gap-1.5">
            <Bookmark size={14} />
            {t("sd.schema.tabSaved")}
            {savedCount > 0 && <Badge variant="secondary" className="px-1.5">{savedCount}</Badge>}
          </TabsTrigger>
          <TabsTrigger value="catalog" className="flex-1 gap-1.5">
            <Library size={14} />
            {t("sd.schema.tabCatalog")}
          </TabsTrigger>
        </TabsList>

        {notice && (
          <div role="status" className="mt-4 flex items-start gap-2 rounded-lg border bg-card p-3 text-sm">
            <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <div className="min-w-0 flex-1">
              <p className="text-foreground">{t("sd.schema.imported").replace("{name}", notice.label)}</p>
              {notice.partial && <p className="mt-0.5 text-xs text-muted-foreground">{t("sd.schema.importedPartial")}</p>}
            </div>
            <Button variant="ghost" size="icon-xs" aria-label={t("sd.dialog.close")} onClick={presetImport.clearNotice}>
              <X size={14} />
            </Button>
          </div>
        )}

        <TabsContent value="mapping">
          <SchemaMappingEditor onManagePresets={() => setTab("saved")} />
        </TabsContent>
        <TabsContent value="saved">
          <SchemaLibrary onImported={presetImport.receive} onImportFailed={presetImport.fail} />
        </TabsContent>
        <TabsContent value="catalog">
          <SchemaCatalog onImported={presetImport.receive} onImportFailed={presetImport.fail} />
        </TabsContent>
      </Tabs>

      {presetImport.dialogs}
    </div>
  );
}
