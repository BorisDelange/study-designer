import { useEffect, useState } from "react";
import { CheckCircle2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ErrorDialog } from "@/components/ui/error-dialog";
import { PageContainer } from "@/components/ui/page-header";
import { costTableHref } from "@/lib/study-designer/cost-reference-routes";
import { dataModelHref } from "@/lib/study-designer/data-model-routes";
import { useDataModelLibrary } from "@/hooks/use-data-model-library";
import { useProtocolTemplates } from "@/hooks/use-protocol-templates";
import { INSTALLABLE_TYPES, type InstallableType } from "@/lib/study-designer/catalog-sources";
import { fetchEntryZip } from "@/lib/study-designer/git-import";
import { TEMPLATE_ENTRY_TYPE, type CatalogEntry } from "@/lib/study-designer/linkr-catalog";
import { parsePresetFile } from "@/lib/study-designer/linkr-preset-io";
import { schemaEntryState } from "../data-models/DataModelsPage";
import { usePresetImport } from "../data-models/use-preset-import";
import { templateEntryState, useTemplateImport } from "../protocol-templates/use-template-import";
import { costEntryState, useCostImport } from "../cost-references/use-cost-import";
import { useCostReferences } from "@/hooks/use-cost-references";
import CatalogBrowser from "./CatalogBrowser";
import { useCatalog } from "./use-catalog";
import { localeBase } from "@/lib/study-designer/routes";

/**
 * The Catalog page, Linkr's: the shared protocol templates and data models of a Linkr catalog
 * (the community one by default, or another this browser was given), installed in one click.
 * An install reads the entry's repository and adds it as an import does, asking when it is
 * already here. `?type=` opens it on one type.
 */
export default function CatalogPage({ t, locale }: { t: (key: string) => string; locale: string }) {
  const catalog = useCatalog();
  const { templates, save: saveTemplates } = useProtocolTemplates();
  const { models, save: saveModels } = useDataModelLibrary();
  const { tables: costTables, save: saveCosts } = useCostReferences(locale);
  const [storageError, setStorageError] = useState(false);
  const [installError, setInstallError] = useState(false);
  const [initialType, setInitialType] = useState<InstallableType | null | undefined>(undefined);
  const templateImport = useTemplateImport({ templates, save: saveTemplates, t, locale });
  const presetImport = usePresetImport({ models, save: saveModels, onStorageError: () => setStorageError(true), t });
  const costImport = useCostImport({ tables: costTables, save: saveCosts, t, locale });

  // The address is only known in the browser: the browser waits for it to pick its first type.
  useEffect(() => {
    const type = new URLSearchParams(window.location.search).get("type");
    setInitialType((INSTALLABLE_TYPES as readonly string[]).includes(type ?? "") ? (type as InstallableType) : null);
  }, []);

  async function install(entry: CatalogEntry) {
    try {
      const file = await fetchEntryZip(entry);
      if (entry.type === TEMPLATE_ENTRY_TYPE) await templateImport.receive(await file.arrayBuffer());
      else if (entry.type === "cost-reference") await costImport.receive(await file.arrayBuffer());
      else presetImport.receive(await parsePresetFile(file, locale));
    } catch (err) {
      if (entry.type === TEMPLATE_ENTRY_TYPE) setInstallError(true);
      else if (entry.type === "cost-reference") costImport.fail(t("sd.cost.installError"));
      else presetImport.fail(err);
    }
  }

  // Where an installed entry opens: its page in the app, found by its lineage.
  function openHref(entry: CatalogEntry): string | null {
    if (!entry.lineageId) return null;
    const prefix = localeBase(locale);
    if (entry.type === TEMPLATE_ENTRY_TYPE) {
      const here = templates.find((e) => e.template.lineageId === entry.lineageId);
      return here ? `${prefix}/templates?${new URLSearchParams({ t: here.template.id })}` : null;
    }
    if (entry.type === "cost-reference") {
      const here = costTables.find((e) => e.table.lineageId === entry.lineageId);
      return here ? costTableHref(`${prefix}/cost-references`, here, costTables) : null;
    }
    const model = models.find((m) => m.lineageId === entry.lineageId);
    return model ? dataModelHref(`${prefix}/data-models`, model, models) : null;
  }

  const notice = presetImport.notice;
  return (
    <PageContainer width="wide">
      {notice && (
        <div role="status" className="mt-4 flex items-start gap-2 rounded-lg border bg-card p-3 text-sm">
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

      <div>
        {initialType !== undefined && (
          <CatalogBrowser
            header={{
              title: t("sd.catalog.title"),
              description: t("sd.catalog.description"),
              share: (
                <>
                  {t("sd.catalog.share")}{" "}
                  <a href="https://framagit.org/interhop/linkr/linkr-catalog" target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:text-foreground">
                    linkr-catalog
                  </a>
                </>
              ),
            }}
            openHref={openHref}
            catalog={catalog}
            types={INSTALLABLE_TYPES}
            initialType={initialType}
            stateOf={(entry) => (entry.type === TEMPLATE_ENTRY_TYPE ? templateEntryState(templates, entry) : entry.type === "cost-reference" ? costEntryState(costTables, entry) : schemaEntryState(models, entry))}
            onInstall={install}
            t={t}
            locale={locale}
          />
        )}
      </div>

      {templateImport.dialogs}
      {presetImport.dialogs}
      {costImport.dialogs}
      <ErrorDialog open={installError} onClose={() => setInstallError(false)} title={t("sd.ptpl.errorTitle")} message={t("sd.ptpl.catalogInstallError")} />
      <ErrorDialog open={storageError} onClose={() => setStorageError(false)} title={t("sd.dataModels.errorTitle")} message={t("sd.dataModels.storageError")} />
    </PageContainer>
  );
}
