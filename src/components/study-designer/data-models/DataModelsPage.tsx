import { useEffect, useRef, useState } from "react";
import { CheckCircle2, Database, Library, Search, Upload, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { CardGrid } from "@/components/ui/card-grid";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorDialog } from "@/components/ui/error-dialog";
import { PageContainer, PageHeader } from "@/components/ui/page-header";
import { SearchInput } from "@/components/ui/search-input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useDataModelLibrary } from "@/hooks/use-data-model-library";
import { navigate, useLocation } from "@/hooks/use-location";
import { useUrlTab } from "@/hooks/use-url-tab";
import { matchesDataModelSearch } from "@/lib/study-designer/data-model-library";
import { dataModelHref, modelParamOf, resolveDataModel } from "@/lib/study-designer/data-model-routes";
import { buildLinkrPresetZip, parsePresetFile } from "@/lib/study-designer/linkr-preset-io";
import { downloadBlob } from "@/lib/study-designer/persistence";
import type { SchemaPresetSaved } from "@/lib/study-designer/types";
import ConfirmDialog from "../ui/ConfirmDialog";
import { pickFiles } from "../templates/pick-files";
import DataModelCard from "./DataModelCard";
import DataModelPage from "./DataModelPage";
import LinkrEditingNote from "./LinkrEditingNote";
import SchemaCatalog from "./SchemaCatalog";
import { usePresetImport } from "./use-preset-import";

const TABS = ["models", "catalog"] as const;
type DataModelsTab = (typeof TABS)[number];

interface DataModelsPageProps {
  t: (key: string) => string;
  locale: string;
}

/**
 * The user's data models (Linkr's schema presets), outside any protocol: installed
 * from Linkr's catalog (the second tab) or imported from a Linkr export, read as
 * Linkr shows them (each on its own page, `?model=`), exported back for Linkr, and deleted. They are made and edited in
 * Linkr only, so the two apps do not each keep a mapping editor. Each protocol picks
 * one in its Data model section, or keeps the default OMOP CDM v5.4 mapping it starts
 * on. On the list-page model of the templates and authors pages.
 */
export default function DataModelsPage({ t, locale }: DataModelsPageProps) {
  const { models, loaded, save } = useDataModelLibrary();
  const [tab, setTab] = useUrlTab<DataModelsTab>({ key: "data-models", tabs: TABS, defaultTab: "models" });
  const [search, setSearch] = useState("");
  const location = useLocation();
  const modelParam = modelParamOf(location);
  const opened = modelParam ? resolveDataModel(models, modelParam) : undefined;
  const lastOpenedId = useRef<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<SchemaPresetSaved | null>(null);
  const [storageError, setStorageError] = useState(false);
  const presetImport = usePresetImport({ models, save, onStorageError: () => setStorageError(true), t });
  const notice = presetImport.notice;

  const mine = models.filter((m) => matchesDataModelSearch(m, search));

  // Back on the list from a model's page, the keyboard resumes on that model's card.
  useEffect(() => {
    if (opened) {
      lastOpenedId.current = opened.id;
      return;
    }
    if (modelParam || !lastOpenedId.current) return;
    const id = lastOpenedId.current;
    lastOpenedId.current = null;
    document.querySelector<HTMLElement>(`[data-model-id="${CSS.escape(id)}"]`)?.focus();
  }, [opened?.id, modelParam]);

  const listHref = () => window.location.pathname;

  function openModel(model: SchemaPresetSaved) {
    navigate(dataModelHref(window.location.pathname, model, models));
  }

  function store(next: SchemaPresetSaved[]): boolean {
    try {
      save(next);
      return true;
    } catch (err) {
      console.error("Saving the data models failed:", err);
      setStorageError(true);
      return false;
    }
  }

  async function handleImport() {
    const [file] = await pickFiles({ accept: ".zip,application/zip,.json,application/json" });
    if (!file) return;
    try {
      presetImport.receive(await parsePresetFile(file, locale));
    } catch (err) {
      presetImport.fail(err);
    }
  }

  async function handleExport(model: SchemaPresetSaved) {
    try {
      const { blob, filename } = await buildLinkrPresetZip(model);
      downloadBlob(blob, filename);
    } catch (err) {
      console.error("Data model export failed:", err);
    }
  }

  const dialogs = (
    <>
      <ConfirmDialog
        open={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget && store(models.filter((m) => m.id !== deleteTarget.id)) && opened?.id === deleteTarget.id) {
            lastOpenedId.current = null;
            navigate(listHref(), { replace: true });
          }
          setDeleteTarget(null);
        }}
        title={t("sd.dataModels.deleteTitle")}
        message={t("sd.dataModels.deleteMessage").replace("{name}", deleteTarget?.label ?? "")}
        confirmLabel={t("sd.confirm.delete")}
        cancelLabel={t("sd.dialog.cancel")}
        variant="destructive"
      />

      {presetImport.dialogs}

      <ErrorDialog
        open={storageError}
        onClose={() => setStorageError(false)}
        title={t("sd.dataModels.errorTitle")}
        message={t("sd.dataModels.storageError")}
      />
    </>
  );

  // Nothing until the library is read: the server render knows neither the stored models nor
  // the address, and would show the empty list before a model's page.
  if (!loaded) return null;

  if (modelParam) {
    return (
      <>
        <DataModelPage
          key={modelParam}
          model={opened}
          listHref={listHref()}
          onBack={() => navigate(listHref())}
          onExport={handleExport}
          onDelete={setDeleteTarget}
          t={t}
          locale={locale}
        />
        {dialogs}
      </>
    );
  }

  return (
    <PageContainer width="wide">
      <PageHeader
        title={t("sd.dataModels.title")}
        description={t("sd.dataModels.description")}
        actions={
          <Button variant="outline" size="sm" className="gap-1 text-xs" onClick={handleImport}>
            <Upload size={14} />
            {t("sd.dataModels.import")}
          </Button>
        }
      />

      <LinkrEditingNote t={t} locale={locale} className="mt-4" />

      <Tabs value={tab} onValueChange={(v) => setTab(v as DataModelsTab)} className="mt-6">
        <TabsList>
          <TabsTrigger value="models" className="gap-1.5 px-3">
            <Database size={14} />
            {t("sd.dataModels.tabModels")}
            <Badge variant="secondary" className="px-1.5">{models.length}</Badge>
          </TabsTrigger>
          <TabsTrigger value="catalog" className="gap-1.5 px-3">
            <Library size={14} />
            {t("sd.schema.catalogTitle")}
          </TabsTrigger>
        </TabsList>

        {notice && (
          <div role="status" className="mt-2 flex items-start gap-2 rounded-lg border bg-card p-3 text-sm">
            <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <div className="min-w-0 flex-1">
              <p className="text-foreground">{t("sd.schema.imported").replace("{name}", notice.label)}</p>
              {notice.partial && <p className="mt-0.5 whitespace-pre-line text-xs text-muted-foreground">{t("sd.schema.importedPartial")}</p>}
            </div>
            <Button variant="ghost" size="icon-xs" aria-label={t("sd.dialog.close")} onClick={presetImport.clearNotice}>
              <X size={14} />
            </Button>
          </div>
        )}

        <TabsContent value="models" className="space-y-6">
          {models.length === 0 ? (
            <Card>
              <EmptyState
                icon={Database}
                title={t("sd.dataModels.empty")}
                description={t("sd.dataModels.emptyDesc")}
                action={
                  <div className="flex flex-wrap justify-center gap-2">
                    <Button className="gap-1" onClick={() => setTab("catalog")}>
                      <Library size={14} />
                      {t("sd.dataModels.openCatalog")}
                    </Button>
                    <Button variant="outline" className="gap-1" onClick={handleImport}>
                      <Upload size={14} />
                      {t("sd.dataModels.import")}
                    </Button>
                  </div>
                }
              />
            </Card>
          ) : (
            <>
              <SearchInput value={search} onChange={setSearch} placeholder={t("sd.dataModels.search")} clearLabel={t("sd.common.clear")} />
              {mine.length === 0 ? (
                <EmptyState icon={Search} title={t("sd.dataModels.noMatch")} variant="filtered" />
              ) : (
                <CardGrid>
                  {mine.map((m) => (
                    <DataModelCard
                      key={m.id}
                      model={m}
                      t={t}
                      locale={locale}
                      onOpen={() => openModel(m)}
                      onExport={() => handleExport(m)}
                      onDelete={() => setDeleteTarget(m)}
                    />
                  ))}
                </CardGrid>
              )}
            </>
          )}
        </TabsContent>

        <TabsContent value="catalog">
          <SchemaCatalog models={models} t={t} onImported={presetImport.receive} onImportFailed={presetImport.fail} />
        </TabsContent>
      </Tabs>

      {dialogs}
    </PageContainer>
  );
}

