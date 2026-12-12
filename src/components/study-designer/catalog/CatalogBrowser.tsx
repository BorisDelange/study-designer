import { useState, type ComponentType } from "react";
import { Check, Coins, Database, Download, ExternalLink, FileText, Library, Loader2, Plus, RefreshCw, RotateCcw, Search, Settings2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { CardGrid } from "@/components/ui/card-grid";
import { EmptyState } from "@/components/ui/empty-state";
import { SearchInput } from "@/components/ui/search-input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { TruncatedText } from "@/components/ui/truncated-text";
import { formatCatalogDate, restoreCommunityCatalog, type InstallableType } from "@/lib/study-designer/catalog-sources";
import { filterCatalog, parseGitUrl, TEMPLATE_ENTRY_TYPE, type CatalogEntry, type LocalizedValue } from "@/lib/study-designer/linkr-catalog";
import { isAppTooOld, LINKR_TARGET_VERSION } from "@/lib/study-designer/linkr-format";
import { pickLocalized } from "@/lib/study-designer/linkr-preset-io";
import { cn } from "@/lib/utils";
import CatalogSourcesDialog, { catalogName } from "./CatalogSourcesDialog";
import type { CatalogState } from "./use-catalog";

/** Whether an entry is here: not yet, here at its version, or here at another (offered as an update). */
export type EntryInstallState = "new" | "installed" | "update";

/** Each type's look, as the sidebar colours its page: templates blue, data models sky. */
export const TYPE_LOOK: Record<InstallableType, { icon: ComponentType<{ size?: number; className?: string }>; tint: string; label: string }> = {
  [TEMPLATE_ENTRY_TYPE]: { icon: FileText, tint: "bg-blue-500/10 text-blue-600 dark:text-blue-400", label: "sd.catalog.typeTemplate" },
  "schema-preset": { icon: Database, tint: "bg-sky-500/10 text-sky-600 dark:text-sky-400", label: "sd.catalog.typeSchema" },
  "cost-reference": { icon: Coins, tint: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400", label: "sd.catalog.typeCost" },
};

interface CatalogBrowserProps {
  catalog: CatalogState;
  /** The types listed; with more than one, a filter picks among them. */
  types: readonly InstallableType[];
  /** The type shown first (the page's `?type=`), among `types`. */
  initialType?: InstallableType | null;
  stateOf: (entry: CatalogEntry) => EntryInstallState;
  /** Reads the entry's repository and adds it; failures are the caller's to show. */
  onInstall: (entry: CatalogEntry) => Promise<void>;
  t: (key: string) => string;
  locale: string;
}

/**
 * A Linkr catalog, as Linkr's catalog page shows it: the catalog picked among this browser's (with
 * their settings), its last load and *Refresh*, then its entries of the types Study Designer
 * installs, filtered and searched, each a card with *Install* (or *Update*, or *Installed*).
 * Nothing is fetched until the user asks. Used by the Catalog page and the import dialogs.
 */
export default function CatalogBrowser({ catalog, types, initialType, stateOf, onInstall, t, locale }: CatalogBrowserProps) {
  const { settings, active, loading, error } = catalog;
  const [sourcesOpen, setSourcesOpen] = useState(false);
  const [type, setType] = useState<InstallableType | null>(initialType && types.includes(initialType) ? initialType : null);
  const [search, setSearch] = useState("");
  const [installing, setInstalling] = useState<string | null>(null);
  const text = (v: LocalizedValue | undefined) => pickLocalized(v, locale);

  if (!settings) return null;

  async function install(entry: CatalogEntry) {
    setInstalling(entry.id);
    try {
      await onInstall(entry);
    } finally {
      setInstalling(null);
    }
  }

  const entries = (catalog.catalog?.entries ?? []).filter((e) => (types as readonly string[]).includes(e.type));
  const shown = filterCatalog(type ? entries.filter((e) => e.type === type) : entries, search, text);
  const host = active ? (parseGitUrl(active.url, active.branch)?.host ?? "") : "";

  const toolbar = (
    <div className="flex flex-wrap items-center gap-2">
      {settings.sources.length > 0 && (
        <Select value={settings.activeId} onValueChange={catalog.setActive}>
          <SelectTrigger className="h-8 w-60 max-w-full" aria-label={t("sd.catalog.pick")}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {settings.sources.map((s) => (
              <SelectItem key={s.id} value={s.id}>
                {catalogName(s, t)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}
      <Button variant="ghost" size="icon-sm" aria-label={t("sd.catalog.sourcesTitle")} title={t("sd.catalog.sourcesTitle")} onClick={() => setSourcesOpen(true)}>
        <Settings2 size={16} />
      </Button>
      {catalog.catalog && (
        <div className="ml-auto flex items-center gap-3">
          <p className="text-xs text-muted-foreground" aria-live="polite" data-testid="catalog-fetched-at">
            {t("sd.catalog.fetchedAt").replace("{date}", formatCatalogDate(catalog.catalog.fetchedAt, locale))}
          </p>
          <Button variant="outline" size="sm" className="gap-1" onClick={catalog.load} disabled={loading} aria-busy={loading}>
            {loading ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />}
            {t("sd.catalog.refresh")}
          </Button>
        </div>
      )}
    </div>
  );

  let body;
  if (!active) {
    body = (
      <Card>
        <EmptyState
          icon={Library}
          title={t("sd.catalog.noSource")}
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <Button className="gap-1" onClick={() => catalog.update(restoreCommunityCatalog(settings))}>
                <RotateCcw size={14} />
                {t("sd.catalog.restoreCommunity")}
              </Button>
              <Button variant="outline" className="gap-1" onClick={() => setSourcesOpen(true)}>
                <Plus size={14} />
                {t("sd.catalog.addSource")}
              </Button>
            </div>
          }
        />
      </Card>
    );
  } else if (!catalog.catalog) {
    body = (
      <Card>
        <EmptyState
          icon={Library}
          title={t("sd.catalog.notLoaded")}
          description={t("sd.catalog.notLoadedDesc").replace("{host}", host)}
          action={
            <Button className="gap-1" onClick={catalog.load} disabled={loading}>
              {loading ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />}
              {loading ? t("sd.catalog.loading") : t("sd.catalog.load")}
            </Button>
          }
        />
      </Card>
    );
  } else if (entries.length === 0) {
    body = (
      <Card>
        <EmptyState icon={Library} title={t("sd.catalog.empty")} description={t("sd.catalog.emptyDesc")} />
      </Card>
    );
  } else {
    body = (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          {types.length > 1 && (
            <div role="group" aria-label={t("sd.catalog.typeFilter")} className="flex flex-wrap gap-1">
              {[null, ...types].map((tp) => {
                const count = tp ? entries.filter((e) => e.type === tp).length : entries.length;
                const on = type === tp;
                return (
                  <Button key={tp ?? "all"} variant={on ? "secondary" : "ghost"} size="sm" aria-pressed={on} className="gap-1.5" onClick={() => setType(tp)}>
                    {tp ? t(TYPE_LOOK[tp].label) : t("sd.catalog.allTypes")}
                    <span className="text-xs text-muted-foreground">{count}</span>
                  </Button>
                );
              })}
            </div>
          )}
          <SearchInput value={search} onChange={setSearch} placeholder={t("sd.catalog.search")} clearLabel={t("sd.common.clear")} className="min-w-48 flex-1" />
        </div>
        {shown.length === 0 ? (
          <EmptyState icon={Search} title={t("sd.catalog.noMatch")} variant="filtered" />
        ) : (
          <CardGrid>
            {shown.map((entry) => (
              <EntryCard key={`${entry.type}:${entry.id}`} entry={entry} state={stateOf(entry)} showType={types.length > 1} installing={installing} onInstall={() => install(entry)} text={text} t={t} />
            ))}
          </CardGrid>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {toolbar}
      {error && (
        <p role="alert" className="text-xs text-destructive">
          {t(error)}
        </p>
      )}
      {body}
      <CatalogSourcesDialog open={sourcesOpen} onOpenChange={setSourcesOpen} settings={settings} onChange={catalog.update} t={t} />
    </div>
  );
}

function EntryCard({
  entry,
  state,
  showType,
  installing,
  onInstall,
  text,
  t,
}: {
  entry: CatalogEntry;
  state: EntryInstallState;
  showType: boolean;
  installing: string | null;
  onInstall: () => void;
  text: (v: LocalizedValue | undefined) => string;
  t: (key: string) => string;
}) {
  const look = TYPE_LOOK[entry.type as InstallableType];
  const tooNew = isAppTooOld(entry.minAppVersion, LINKR_TARGET_VERSION);
  const by = entry.author?.name || text(entry.organization?.name);
  const Icon = look.icon;
  return (
    <Card className="flex flex-col gap-3 p-4">
      <div className="flex items-start gap-2.5">
        <div className={cn("flex size-10 shrink-0 items-center justify-center rounded-lg", look.tint)}>
          <Icon size={20} />
        </div>
        <div className="min-w-0 flex-1">
          <TruncatedText text={text(entry.name) || entry.id} className="text-sm font-medium text-card-foreground" />
          <div className="mt-1 flex flex-wrap gap-1">
            {showType && <Badge variant="secondary">{t(look.label)}</Badge>}
            {entry.version && <Badge variant="outline">v{entry.version}</Badge>}
            {entry.license && <Badge variant="outline">{entry.license}</Badge>}
            {entry.status === "deprecated" && <Badge variant="outline">{t("sd.catalog.deprecated")}</Badge>}
            {entry.status === "wip" && <Badge variant="outline">{t("sd.catalog.wip")}</Badge>}
          </div>
        </div>
        <Button variant="ghost" size="icon-sm" asChild>
          <a href={entry.git.url} target="_blank" rel="noopener noreferrer" aria-label={t("sd.catalog.repository")}>
            <ExternalLink size={14} />
          </a>
        </Button>
      </div>
      {text(entry.description) && <TruncatedText text={text(entry.description)} lines={3} className="text-xs text-muted-foreground" />}
      <div className="mt-auto flex items-center justify-between gap-2">
        <TruncatedText text={by} className="text-xs text-muted-foreground" />
        {tooNew ? (
          <span className="shrink-0 text-xs text-muted-foreground">{t("sd.catalog.requires").replace("{version}", entry.minAppVersion ?? "")}</span>
        ) : state === "installed" ? (
          <span className="inline-flex h-8 shrink-0 items-center gap-1 text-xs text-muted-foreground">
            <Check size={14} />
            {t("sd.catalog.installed")}
          </span>
        ) : (
          <Button variant={state === "update" ? "default" : "outline"} size="sm" className="shrink-0 gap-1" disabled={installing !== null} onClick={onInstall}>
            {installing === entry.id ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />}
            {state === "update" ? t("sd.catalog.update") : t("sd.catalog.install")}
          </Button>
        )}
      </div>
    </Card>
  );
}
