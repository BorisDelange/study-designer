import { useState } from "react";
import { Check, Download, ExternalLink, LayoutTemplate, Library, Loader2, RefreshCw, Search } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { CardGrid } from "@/components/ui/card-grid";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { SearchInput } from "@/components/ui/search-input";
import { TruncatedText } from "@/components/ui/truncated-text";
import {
  CatalogError,
  DEFAULT_CATALOG_BRANCH,
  DEFAULT_CATALOG_URL,
  fetchCatalogEntries,
  fetchTemplateFiles,
  filterCatalog,
  isEntryOfType,
  parseGitUrl,
  TEMPLATE_ENTRY_TYPE,
  type CatalogEntry,
  type LocalizedValue,
} from "@/lib/study-designer/linkr-catalog";
import { pickLocalized } from "@/lib/study-designer/linkr-preset-io";
import { compareVersions, currentVersion, readTemplateFiles, type LibraryTemplate } from "@/lib/study-designer/protocol-template-library";

interface TemplateCatalogProps {
  /** The library, to mark what is installed. */
  templates: LibraryTemplate[];
  /** An installed template, with its Word files: added, or a conflict to ask about. */
  onInstall: (entry: LibraryTemplate, files: Map<string, ArrayBuffer>) => void;
  t: (key: string) => string;
  locale: string;
}

/**
 * The protocol templates of a Linkr catalog: the community one, or an organisation's (a GitLab
 * repository holding a `catalog.json`). Nothing is fetched until the user asks. An install
 * reads the template's files from its repository (`template.json`, its Word files) and adds it
 * as an import would, asking when its lineage is already here.
 */
export default function TemplateCatalog({ templates, onInstall, t, locale }: TemplateCatalogProps) {
  const [url, setUrl] = useState(DEFAULT_CATALOG_URL);
  const [entries, setEntries] = useState<CatalogEntry[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [installing, setInstalling] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const text = (v: LocalizedValue | undefined) => pickLocalized(v, locale);

  async function load() {
    const source = parseGitUrl(url, DEFAULT_CATALOG_BRANCH);
    if (!source) {
      setError(t("sd.ptpl.catalogBadUrl"));
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const all = await fetchCatalogEntries(source);
      setEntries(all.filter((e): e is CatalogEntry => isEntryOfType(e, TEMPLATE_ENTRY_TYPE)));
    } catch (err) {
      setError(t(err instanceof CatalogError && err.kind === "unsupported-version" ? "sd.schema.catalogTooNew" : "sd.ptpl.catalogError"));
    } finally {
      setLoading(false);
    }
  }

  async function install(entry: CatalogEntry) {
    setInstalling(entry.id);
    setError(null);
    try {
      const read = await readTemplateFiles(await fetchTemplateFiles(entry));
      if (!read) throw new Error("not-a-template");
      onInstall(read.entry, read.files);
    } catch {
      setError(t("sd.ptpl.catalogInstallError"));
    } finally {
      setInstalling(null);
    }
  }

  const visible = entries ? filterCatalog(entries, search, text) : [];

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
        <div className="min-w-0 flex-1 space-y-1.5">
          <label htmlFor="sd-template-catalog-url" className="text-sm font-medium text-foreground/80">
            {t("sd.ptpl.catalogUrl")}
          </label>
          <Input id="sd-template-catalog-url" value={url} onChange={(e) => setUrl(e.target.value)} />
        </div>
        <Button className="gap-1" onClick={load} disabled={loading}>
          {loading ? <Loader2 size={14} className="animate-spin" /> : entries ? <RefreshCw size={14} /> : <Download size={14} />}
          {loading ? t("sd.schema.catalogLoading") : entries ? t("sd.schema.catalogRefresh") : t("sd.schema.loadCatalog")}
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">{t("sd.ptpl.catalogInfo")}</p>
      {error && (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      )}

      {entries === null ? (
        <Card>
          <EmptyState icon={Library} title={t("sd.ptpl.catalogTitle")} description={t("sd.ptpl.catalogDesc")} />
        </Card>
      ) : entries.length === 0 ? (
        <Card>
          <EmptyState icon={Library} title={t("sd.ptpl.catalogEmpty")} description={t("sd.ptpl.catalogEmptyDesc")} />
        </Card>
      ) : (
        <>
          <SearchInput value={search} onChange={setSearch} placeholder={t("sd.ptpl.search")} clearLabel={t("sd.common.clear")} />
          {visible.length === 0 ? (
            <EmptyState icon={Search} title={t("sd.ptpl.noMatch")} variant="filtered" />
          ) : (
            <CardGrid>
              {visible.map((entry) => {
                const installed = templates.find((e) => entry.lineageId && e.template.lineageId === entry.lineageId);
                const newer = !!installed && !!entry.version && compareVersions(entry.version, currentVersion(installed).version) > 0;
                return (
                  <Card key={entry.id} className="flex flex-col gap-3 p-4">
                    <div className="flex items-start gap-2.5">
                      <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-violet-500/10">
                        <LayoutTemplate size={20} className="text-violet-600 dark:text-violet-400" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <TruncatedText text={text(entry.name) || entry.id} className="text-sm font-medium text-card-foreground" />
                        <div className="mt-1 flex flex-wrap gap-1">
                          {entry.version && <Badge variant="outline">v{entry.version}</Badge>}
                          {entry.license && <Badge variant="secondary">{entry.license}</Badge>}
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
                      <TruncatedText text={entry.author?.name || text(entry.organization?.name)} className="text-xs text-muted-foreground" />
                      {installed && !newer ? (
                        <span className="inline-flex shrink-0 items-center gap-1 text-xs text-muted-foreground">
                          <Check size={14} />
                          {t("sd.schema.catalogInstalled")}
                        </span>
                      ) : (
                        <Button variant={newer ? "default" : "outline"} className="shrink-0 gap-1" disabled={installing !== null} onClick={() => install(entry)}>
                          {installing === entry.id ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />}
                          {newer ? t("sd.schema.catalogUpdate") : t("sd.schema.catalogInstall")}
                        </Button>
                      )}
                    </div>
                  </Card>
                );
              })}
            </CardGrid>
          )}
        </>
      )}
    </div>
  );
}
