import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { CardGrid } from "@/components/ui/card-grid";
import { EmptyState } from "@/components/ui/empty-state";
import { SearchInput } from "@/components/ui/search-input";
import { TruncatedText } from "@/components/ui/truncated-text";
import {
  CatalogError,
  DEFAULT_CATALOG_URL,
  fetchSchemaCatalog,
  fetchSchemaFiles,
  filterCatalog,
  type CatalogEntry,
  type LocalizedValue,
} from "@/lib/study-designer/linkr-catalog";
import { formatCatalogDate, loadStoredCatalog, storeCatalog, type StoredCatalog } from "@/lib/study-designer/linkr-catalog-store";
import { LINKR_TARGET_VERSION, isAppTooOld } from "@/lib/study-designer/linkr-format";
import { parseLinkrPresetFiles, pickLocalized, type ImportedPreset } from "@/lib/study-designer/linkr-preset-io";
import type { SchemaPresetSaved } from "@/lib/study-designer/types";
import { Check, Database, Download, ExternalLink, Library, Loader2, RefreshCw, Search } from "lucide-react";

interface SchemaCatalogProps {
  /** The library, to mark what is installed. */
  models: SchemaPresetSaved[];
  t: (key: string) => string;
  onImported: (imported: ImportedPreset) => void;
  onImportFailed: (err: unknown) => void;
}

/**
 * The data models of Linkr's community catalog (the same catalog as Linkr's, filtered
 * to schema presets). Nothing is fetched until the user asks; the catalog last loaded
 * is kept in this browser (`linkr-catalog-store.ts`) and shown on the next visit with
 * its date, until *Refresh*. An install reads the model's files from its repository
 * and saves it like an imported file.
 */
export default function SchemaCatalog({ models, t, onImported, onImportFailed }: SchemaCatalogProps) {
  const [catalog, setCatalog] = useState<StoredCatalog | null>(() => loadStoredCatalog());
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [installing, setInstalling] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const lang = document.documentElement.lang || "fr";
  const text = (v: LocalizedValue | undefined) => pickLocalized(v, lang);

  async function load() {
    setLoading(true);
    setLoadError(null);
    try {
      const next = { fetchedAt: new Date().toISOString(), entries: await fetchSchemaCatalog() };
      storeCatalog(next);
      setCatalog(next);
    } catch (err) {
      setLoadError(t(err instanceof CatalogError && err.kind === "unsupported-version"
        ? "sd.schema.catalogTooNew"
        : catalog ? "sd.schema.catalogRefreshError" : "sd.schema.catalogError"));
    } finally {
      setLoading(false);
    }
  }

  async function install(entry: CatalogEntry) {
    setInstalling(entry.id);
    try {
      onImported(parseLinkrPresetFiles(await fetchSchemaFiles(entry), lang));
    } catch (err) {
      onImportFailed(err);
    } finally {
      setInstalling(null);
    }
  }

  if (catalog === null) {
    return (
      <Card>
        <EmptyState
          icon={Library}
          title={t("sd.schema.catalogTitle")}
          description={loadError ?? t("sd.schema.catalogDesc")}
          action={
            <Button className="gap-1" onClick={load} disabled={loading}>
              {loading ? <Loader2 size={14} className="animate-spin" /> : loadError ? <RefreshCw size={14} /> : <Download size={14} />}
              {loading ? t("sd.schema.catalogLoading") : loadError ? t("sd.schema.catalogRetry") : t("sd.schema.loadCatalog")}
            </Button>
          }
        />
      </Card>
    );
  }

  const entries = catalog.entries;
  const visible = filterCatalog(entries, search, text);

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-muted-foreground">
          {t("sd.schema.catalogSource")}{" "}
          <a href={DEFAULT_CATALOG_URL} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:text-foreground">
            linkr-catalog
          </a>
        </p>
        <div className="flex shrink-0 items-center gap-3">
          <p className="text-xs text-muted-foreground" aria-live="polite" data-testid="catalog-fetched-at">
            {t("sd.schema.catalogFetchedAt").replace("{date}", formatCatalogDate(catalog.fetchedAt, lang))}
          </p>
          <Button variant="outline" className="gap-1" onClick={load} disabled={loading} aria-busy={loading}>
            {loading ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />}
            {t("sd.schema.catalogRefresh")}
          </Button>
        </div>
      </div>

      {loadError && <p role="alert" className="text-xs text-destructive">{loadError}</p>}

      {entries.length > 0 && (
        <SearchInput value={search} onChange={setSearch} placeholder={t("sd.schema.catalogSearch")} clearLabel={t("sd.common.clear")} />
      )}

      {entries.length === 0 ? (
        <Card>
          <EmptyState icon={Library} title={t("sd.schema.catalogEmpty")} />
        </Card>
      ) : visible.length === 0 ? (
        <EmptyState icon={Search} title={t("sd.schema.catalogNoMatch")} variant="filtered" />
      ) : (
        <CardGrid>
          {visible.map((entry) => {
            const installed = models.find((p) => entry.lineageId && p.lineageId === entry.lineageId);
            const outdated = !!installed && !!entry.version && installed.version !== entry.version;
            const tooNew = isAppTooOld(entry.minAppVersion, LINKR_TARGET_VERSION);
            const by = entry.author?.name || text(entry.organization?.name);
            return (
              <Card key={entry.id} className="flex flex-col gap-3 p-4">
                <div className="flex items-start gap-2.5">
                  <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-teal-500/10">
                    <Database size={20} className="text-teal-600 dark:text-teal-400" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <TruncatedText text={text(entry.name) || entry.id} className="text-sm font-medium text-card-foreground" />
                    <div className="mt-1 flex flex-wrap gap-1">
                      {entry.version && <Badge variant="outline">v{entry.version}</Badge>}
                      {entry.license && <Badge variant="secondary">{entry.license}</Badge>}
                      {entry.status === "deprecated" && <Badge variant="outline">{t("sd.schema.catalogDeprecated")}</Badge>}
                      {entry.status === "wip" && <Badge variant="outline">{t("sd.schema.catalogWip")}</Badge>}
                    </div>
                  </div>
                  <Button variant="ghost" size="icon-sm" asChild>
                    <a href={entry.git.url} target="_blank" rel="noopener noreferrer" aria-label={t("sd.schema.catalogRepository")}>
                      <ExternalLink size={14} />
                    </a>
                  </Button>
                </div>
                {text(entry.description) && <TruncatedText text={text(entry.description)} lines={3} className="text-xs text-muted-foreground" />}
                <div className="mt-auto flex items-center justify-between gap-2">
                  <TruncatedText text={by} className="text-xs text-muted-foreground" />
                  {tooNew ? (
                    <span className="shrink-0 text-xs text-muted-foreground">
                      {t("sd.schema.catalogRequires").replace("{version}", entry.minAppVersion ?? "")}
                    </span>
                  ) : installed && !outdated ? (
                    <span className="inline-flex shrink-0 items-center gap-1 text-xs text-muted-foreground">
                      <Check size={14} />
                      {t("sd.schema.catalogInstalled")}
                    </span>
                  ) : (
                    <Button
                      variant={outdated ? "default" : "outline"}
                      className="shrink-0 gap-1"
                      disabled={installing !== null}
                      onClick={() => install(entry)}
                    >
                      {installing === entry.id ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />}
                      {outdated ? t("sd.schema.catalogUpdate") : t("sd.schema.catalogInstall")}
                    </Button>
                  )}
                </div>
              </Card>
            );
          })}
        </CardGrid>
      )}
    </div>
  );
}
