import { useMemo, useState } from "react";
import { CheckCircle2, Database, Library, Plus, Search, Upload, X } from "lucide-react";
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
import { useUrlTab } from "@/hooks/use-url-tab";
import {
  DEFAULT_DATA_MODEL_ID,
  duplicateDataModel,
  matchesDataModelSearch,
  newDataModel,
  renameDataModel,
  sameMapping,
  upsertDataModel,
  withMapping,
  type DataModelRef,
} from "@/lib/study-designer/data-model-library";
import { createDefaultSchema } from "@/lib/study-designer/defaults";
import { buildLinkrPresetZip, parsePresetFile } from "@/lib/study-designer/linkr-preset-io";
import { fromLinkrMapping } from "@/lib/study-designer/linkr-schema";
import { downloadBlob } from "@/lib/study-designer/persistence";
import type { SchemaPresetSaved } from "@/lib/study-designer/types";
import { stampAuthored } from "@/lib/user-profile";
import ConfirmDialog from "../ui/ConfirmDialog";
import { pickFiles } from "../templates/pick-files";
import DataModelCard from "./DataModelCard";
import DataModelEditDialog, { type DataModelDraft } from "./DataModelEditDialog";
import SchemaCatalog from "./SchemaCatalog";
import { usePresetImport } from "./use-preset-import";

const TABS = ["models", "catalog"] as const;
type DataModelsTab = (typeof TABS)[number];

type Editing =
  | { mode: "create" }
  | { mode: "edit"; model: SchemaPresetSaved };

interface DataModelsPageProps {
  t: (key: string) => string;
  locale: string;
}

/** True when a model from Linkr holds parts its edit here would drop from its Linkr export. */
function linkrPartial(model: SchemaPresetSaved): boolean {
  const mapping = model.linkr?.mapping;
  return !!mapping && fromLinkrMapping(mapping, model.id, model.label).unsupported.length > 0;
}

/**
 * The user's data models (Linkr's schema presets), outside any protocol: created,
 * edited, imported, installed from Linkr's catalog (the second tab), exported for
 * Linkr, duplicated and deleted. Each protocol picks one in its Data model section,
 * or keeps the default OMOP CDM v5.4 mapping it starts on. On the list-page model of
 * the templates and authors pages.
 */
export default function DataModelsPage({ t, locale }: DataModelsPageProps) {
  const { models, save } = useDataModelLibrary();
  const [tab, setTab] = useUrlTab<DataModelsTab>({ key: "data-models", tabs: TABS, defaultTab: "models" });
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<Editing | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<SchemaPresetSaved | null>(null);
  const [storageError, setStorageError] = useState(false);
  const presetImport = usePresetImport({ models, save, onStorageError: () => setStorageError(true), t });
  const notice = presetImport.notice;

  const mine = models.filter((m) => matchesDataModelSearch(m, search));
  const defaultLabel = t("sd.dataModels.defaultName");
  const starts = useMemo<DataModelRef[]>(
    () => [
      { id: DEFAULT_DATA_MODEL_ID, label: defaultLabel, mapping: createDefaultSchema() },
      ...models.map((m) => ({ id: m.id, label: m.label, mapping: m.mapping })),
    ],
    [models, defaultLabel],
  );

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

  function handleSave(draft: DataModelDraft) {
    if (!editing) return;
    if (editing.mode === "create") {
      store([...models, newDataModel(draft.label, draft.mapping, models, draft.description, stampAuthored())]);
    } else if (editing.mode === "edit") {
      const original = editing.model;
      let next = renameDataModel(original, draft.label, draft.description);
      // A rename alone keeps a Linkr model's own mapping file for its export.
      if (!sameMapping(original.mapping, draft.mapping)) next = withMapping(next, draft.mapping);
      store(upsertDataModel(models, next));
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

  function duplicate(source: SchemaPresetSaved) {
    store([...models, duplicateDataModel(source, models, t("sd.project.copyLabel"), stampAuthored())]);
  }

  const initial: DataModelDraft =
    editing?.mode === "edit"
      ? { label: editing.model.label, description: editing.model.description ?? "", mapping: editing.model.mapping }
      : { label: "", description: "", mapping: starts[0].mapping };

  return (
    <PageContainer width="wide">
      <PageHeader
        title={t("sd.dataModels.title")}
        description={t("sd.dataModels.description")}
        actions={
          <>
            <Button variant="outline" size="sm" className="gap-1 text-xs" onClick={handleImport}>
              <Upload size={14} />
              {t("sd.dataModels.import")}
            </Button>
            <Button size="sm" className="gap-1 text-xs" onClick={() => setEditing({ mode: "create" })}>
              <Plus size={14} />
              {t("sd.dataModels.new")}
            </Button>
          </>
        }
      />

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
              {notice.partial && <p className="mt-0.5 text-xs text-muted-foreground">{t("sd.schema.importedPartial")}</p>}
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
                      onOpen={() => setEditing({ mode: "edit", model: m })}
                      onDuplicate={() => duplicate(m)}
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

      <DataModelEditDialog
        open={editing !== null}
        onOpenChange={(open) => { if (!open) setEditing(null); }}
        mode={editing?.mode ?? "create"}
        initial={initial}
        starts={starts}
        linkrPartial={editing?.mode === "edit" && linkrPartial(editing.model)}
        onSave={handleSave}
        t={t}
      />

      <ConfirmDialog
        open={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) store(models.filter((m) => m.id !== deleteTarget.id));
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
    </PageContainer>
  );
}

