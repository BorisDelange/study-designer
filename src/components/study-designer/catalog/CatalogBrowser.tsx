import { useState, type ComponentType, type ReactNode } from "react";
import { goTo } from "@/lib/app-navigation";
import { Check, Coins, Database, Download, ExternalLink, FileText, FolderOpen, Library, Loader2, MoreHorizontal, Plus, RefreshCw, RotateCcw, Search, Settings2, Upload } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { CardGrid } from "@/components/ui/card-grid";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { EmptyState } from "@/components/ui/empty-state";
import { ListPageToolbar } from "@/components/ui/list-page-toolbar";
import { PageHeader } from "@/components/ui/page-header";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { TruncatedText } from "@/components/ui/truncated-text";
import { CardMetaFooter, formatCardDate, type AuthorRow } from "@/components/ui/card-meta-footer";
import { ORGANIZATION_TYPES } from "@/lib/study-designer/organization-library";
import { formatCatalogDate, restoreCommunityCatalog, type InstallableType } from "@/lib/study-designer/catalog-sources";
import { filterCatalog, parseGitUrl, TEMPLATE_ENTRY_TYPE, type CatalogEntry, type LocalizedValue } from "@/lib/study-designer/linkr-catalog";
import { isAppTooOld, LINKR_TARGET_VERSION } from "@/lib/study-designer/linkr-format";
import { pickLocalized } from "@/lib/study-designer/linkr-preset-io";
import { cardMenuTriggerClass, cn } from "@/lib/utils";
import CatalogSourcesDialog, { catalogName } from "./CatalogSourcesDialog";
import ConfirmDialog from "../ui/ConfirmDialog";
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
  /** The types listed; with more than one, the filters offer them. */
  types: readonly InstallableType[];
  /** The type shown first (the page's `?type=`), among `types`. */
  initialType?: InstallableType | null;
  stateOf: (entry: CatalogEntry) => EntryInstallState;
  /** Reads the entry's repository and adds it; failures are the caller's to show. */
  onInstall: (entry: CatalogEntry) => Promise<void>;
  /** Where an installed entry opens in the app; none: its repository opens. */
  openHref?: (entry: CatalogEntry) => string | null;
  /** The Catalog page: its title, description and where to share, with the catalog picker at the right of the title. */
  header?: { title: string; description: string; share?: ReactNode };
  t: (key: string) => string;
  locale: string;
}

type SortValue = { key: string; dir: "asc" | "desc" } | null;

/**
 * A Linkr catalog, as Linkr's Catalog page shows it: the catalog picked among this browser's (with
 * their settings, the gear), its last load and *Refresh*; the list page's toolbar (filters by type,
 * tag, author and organisation, a sort, the search); a card per entry of the types Study Designer
 * installs: its type, icon, name, version and menu, a line of description, its badges, its author
 * and licence, and *Install* (*Installed*, *Update*). A click on a card opens the entry: in the app
 * when it is here, else its repository. Nothing is fetched until the user asks. Used by the Catalog
 * page (`header`) and the import dialogs.
 */
export default function CatalogBrowser({ catalog, types, initialType, stateOf, onInstall, openHref, header, t, locale }: CatalogBrowserProps) {
  const { settings, active, loading, error } = catalog;
  const [sourcesOpen, setSourcesOpen] = useState(false);
  const [typeFilter, setTypeFilter] = useState<string[]>(initialType && types.includes(initialType) ? [initialType] : []);
  const [tagFilter, setTagFilter] = useState<string[]>([]);
  const [authorFilter, setAuthorFilter] = useState<string[]>([]);
  const [orgFilter, setOrgFilter] = useState<string[]>([]);
  const [sort, setSort] = useState<SortValue>(null);
  const [search, setSearch] = useState("");
  const [installing, setInstalling] = useState<string | null>(null);
  // An entry whose repository is on another site than the catalog's, waiting for the user's yes.
  const [elsewhere, setElsewhere] = useState<{ entry: CatalogEntry; host: string } | null>(null);
  const text = (v: LocalizedValue | undefined) => pickLocalized(v, locale);

  if (!settings) return null;

  async function runInstall(entry: CatalogEntry) {
    setInstalling(entry.id);
    try {
      await onInstall(entry);
    } finally {
      setInstalling(null);
    }
  }

  // A catalog may list a repository on any site: one that is not the catalog's own is named first.
  function install(entry: CatalogEntry) {
    const entryHost = parseGitUrl(entry.git.url, entry.git.branch)?.host ?? "";
    if (entryHost && host && entryHost.toLowerCase() !== host.toLowerCase()) setElsewhere({ entry, host: entryHost });
    else void runInstall(entry);
  }

  const entries = (catalog.catalog?.entries ?? []).filter((e) => (types as readonly string[]).includes(e.type));
  const authorOf = (e: CatalogEntry) => e.author?.name?.trim() ?? "";
  const orgOf = (e: CatalogEntry) => text(e.organization?.name).trim();
  const distinct = (values: string[]) => [...new Set(values.filter(Boolean))].sort((a, b) => a.localeCompare(b, locale));
  const filtered = filterCatalog(entries, search, text).filter(
    (e) =>
      (!typeFilter.length || typeFilter.includes(e.type)) &&
      (!tagFilter.length || (e.badges ?? []).some((b) => tagFilter.includes(b))) &&
      (!authorFilter.length || authorFilter.includes(authorOf(e))) &&
      (!orgFilter.length || orgFilter.includes(orgOf(e))),
  );
  const shown = !sort
    ? filtered
    : [...filtered].sort((a, b) => {
        const cmp = sort.key === "updatedAt" ? (a.updatedAt ?? "").localeCompare(b.updatedAt ?? "") : (text(a.name) || a.id).localeCompare(text(b.name) || b.id, locale);
        return sort.dir === "asc" ? cmp : -cmp;
      });
  const host = active ? (parseGitUrl(active.url, active.branch)?.host ?? "") : "";
  const typesHere = types.filter((tp) => entries.some((e) => e.type === tp));

  const picker = (
    <div className="flex items-center gap-1.5">
      {settings.sources.length > 0 && (
        <Select value={settings.activeId} onValueChange={catalog.setActive}>
          <SelectTrigger className="h-8 w-56 max-w-full" aria-label={t("sd.catalog.pick")}>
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
      <Button variant="ghost" size="icon-sm" aria-label={t("sd.catalog.manage")} title={t("sd.catalog.manage")} onClick={() => setSourcesOpen(true)}>
        <Settings2 size={16} />
      </Button>
    </div>
  );
  const refresh = catalog.catalog && (
    <div className="flex items-center gap-3">
      <p className="text-xs text-muted-foreground" aria-live="polite" data-testid="catalog-fetched-at">
        {t("sd.catalog.fetchedAt").replace("{date}", formatCatalogDate(catalog.catalog.fetchedAt, locale))}
      </p>
      <Button variant="outline" size="sm" className="gap-1" onClick={catalog.load} disabled={loading} aria-busy={loading}>
        {loading ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />}
        {t("sd.catalog.refresh")}
      </Button>
    </div>
  );

  let body;
  if (!active) {
    body = (
      <Card>
        <EmptyState
          icon={Library}
          title={t("sd.catalog.noSource")}
          description={t("sd.catalog.noSourceDesc")}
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
    const groups = [
      ...(types.length > 1 ? [{ key: "type", label: t("sd.catalog.typeFilter"), options: typesHere.map((tp) => ({ value: tp, label: t(TYPE_LOOK[tp].label) })), selected: typeFilter, onChange: setTypeFilter }] : []),
      { key: "tags", label: t("sd.catalog.tags"), options: distinct(entries.flatMap((e) => e.badges ?? [])).map((v) => ({ value: v, label: v })), selected: tagFilter, onChange: setTagFilter },
      { key: "author", label: t("sd.catalog.author"), options: distinct(entries.map(authorOf)).map((v) => ({ value: v, label: v })), selected: authorFilter, onChange: setAuthorFilter },
      { key: "organization", label: t("sd.catalog.organization"), options: distinct(entries.map(orgOf)).map((v) => ({ value: v, label: v })), selected: orgFilter, onChange: setOrgFilter },
    ].filter((g) => g.options.length > 0);
    body = (
      <div className="space-y-4">
        <ListPageToolbar
          searchQuery={search}
          onSearchChange={setSearch}
          searchPlaceholder={t("sd.catalog.search")}
          labels={{ filters: t("sd.common.filters"), sortBy: t("sd.common.sortBy"), clear: t("sd.common.clear") }}
          filterGroups={groups}
          sort={{
            options: [
              { key: "name", label: t("sd.dashboard.sortName") },
              { key: "updatedAt", label: t("sd.dashboard.sortUpdated") },
            ],
            value: sort,
            onChange: setSort,
          }}
        />
        {shown.length === 0 ? (
          <EmptyState icon={Search} title={t("sd.catalog.noMatch")} variant="filtered" />
        ) : (
          <CardGrid>
            {shown.map((entry) => (
              <EntryCard
                key={`${entry.type}:${entry.id}`}
                entry={entry}
                state={stateOf(entry)}
                showType={types.length > 1}
                installing={installing}
                onInstall={() => install(entry)}
                appHref={stateOf(entry) === "new" ? null : (openHref?.(entry) ?? null)}
                text={text}
                t={t}
                locale={locale}
              />
            ))}
          </CardGrid>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {header ? (
        <>
          <PageHeader title={header.title} description={header.description} actions={picker} />
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
            {header.share && <p className="text-xs text-muted-foreground">{header.share}</p>}
            {refresh && <div className="ml-auto">{refresh}</div>}
          </div>
        </>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          {picker}
          {refresh && <div className="ml-auto">{refresh}</div>}
        </div>
      )}
      {error && (
        <p role="alert" className="text-xs text-destructive">
          {t(error)}
        </p>
      )}
      {body}
      <CatalogSourcesDialog open={sourcesOpen} onOpenChange={setSourcesOpen} settings={settings} onChange={catalog.update} t={t} />
      <ConfirmDialog
        open={elsewhere !== null}
        onClose={() => setElsewhere(null)}
        onConfirm={() => {
          if (elsewhere) void runInstall(elsewhere.entry);
          setElsewhere(null);
        }}
        title={t("sd.catalog.otherHostTitle")}
        message={elsewhere ? t("sd.catalog.otherHost").replace("{name}", text(elsewhere.entry.name) || elsewhere.entry.id).replace("{host}", elsewhere.host).replace("{catalog}", host) : ""}
        confirmLabel={t("sd.catalog.install")}
        cancelLabel={t("sd.dialog.cancel")}
        variant="default"
      />
    </div>
  );
}

/**
 * An entry, as Linkr's catalog cards: its type (tinted), its icon and name, its version and menu
 * (open in the app when here, open its repository), a line of description, its badges (the app
 * too old, its status, its tags), then its author, its licence and *Install*.
 */
function EntryCard({
  entry,
  state,
  showType,
  installing,
  onInstall,
  appHref,
  text,
  t,
  locale,
}: {
  entry: CatalogEntry;
  state: EntryInstallState;
  showType: boolean;
  installing: string | null;
  onInstall: () => void;
  appHref: string | null;
  text: (v: LocalizedValue | undefined) => string;
  t: (key: string) => string;
  locale: string;
}) {
  const look = TYPE_LOOK[entry.type as InstallableType];
  const tooNew = isAppTooOld(entry.minAppVersion, LINKR_TARGET_VERSION);
  const name = text(entry.name) || entry.id;
  const author = entry.author?.name?.trim() || text(entry.organization?.name);
  const busy = installing === entry.id;
  const Icon = look.icon;
  // Another page of the app, opened in place as a link is.
  const open = () => (appHref ? goTo(appHref) : window.open(entry.git.url, "_blank", "noopener,noreferrer"));
  const stop = (e: React.SyntheticEvent) => e.stopPropagation();

  const installButton = tooNew ? null : (
    <Button
      variant={state === "installed" ? "outline" : "default"}
      size="sm"
      className="h-6 shrink-0 gap-1 px-2 text-xs"
      disabled={installing !== null}
      title={state === "installed" ? t("sd.catalog.installedTip") : state === "update" ? t("sd.catalog.updateTip") : undefined}
      onClick={(e) => {
        e.stopPropagation();
        onInstall();
      }}
      onKeyDown={stop}
    >
      {busy ? <Loader2 size={12} className="animate-spin" /> : state === "installed" ? <Check size={12} /> : state === "update" ? <Upload size={12} /> : <Download size={12} />}
      {busy ? t("sd.catalog.installing") : state === "installed" ? t("sd.catalog.installed") : state === "update" ? t("sd.catalog.update") : t("sd.catalog.install")}
    </Button>
  );

  const description = text(entry.description);
  return (
    <Card
      role="button"
      tabIndex={0}
      aria-label={name}
      data-testid="catalog-entry"
      className="flex min-h-44 min-w-0 cursor-pointer flex-col gap-0 py-0 transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      onClick={open}
      onKeyDown={(e) => {
        if (e.target !== e.currentTarget) return;
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          open();
        }
      }}
    >
      <div className="flex flex-1 flex-col px-4 pt-3">
        {showType && (
          <Badge variant="outline" className={cn("mb-2 w-fit border-transparent", look.tint)}>
            {t(`sd.catalog.typeOne.${entry.type}`)}
          </Badge>
        )}
        <div className={cn("flex flex-1 flex-col justify-center", !showType && "pt-2")}>
          <div className="flex min-w-0 items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2.5">
              <div className={cn("flex size-10 shrink-0 items-center justify-center rounded-lg", look.tint)}>
                <Icon size={20} />
              </div>
              <TruncatedText text={name} className="min-w-0 flex-1 text-sm font-medium text-card-foreground" />
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              {entry.version && (
                <Badge variant="outline" className="font-mono">
                  v{entry.version}
                </Badge>
              )}
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="icon-sm" className={cardMenuTriggerClass} aria-label={t("sd.common.actions")} onClick={stop} onKeyDown={stop}>
                    <MoreHorizontal size={14} />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" onClick={stop}>
                  {appHref && (
                    <DropdownMenuItem asChild>
                      <a href={appHref}>
                        <FolderOpen size={14} />
                        {t("sd.catalog.openInApp")}
                      </a>
                    </DropdownMenuItem>
                  )}
                  <DropdownMenuItem asChild>
                    <a href={entry.git.url} target="_blank" rel="noopener noreferrer">
                      <ExternalLink size={14} />
                      {t("sd.catalog.repository")}
                    </a>
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>
          {/* As a protocol card: a one-line description, then the badges; an empty row stays blank. */}
          <TruncatedText text={description} lines={2} className="mt-2 h-8 text-xs leading-4 text-muted-foreground" />
          <div className="mt-1.5 flex h-5 min-w-0 items-center gap-1 overflow-hidden">
            {tooNew && (
              <Badge variant="outline" className="shrink-0 border-destructive/40 bg-destructive/10 text-destructive">
                {t("sd.catalog.requires").replace("{version}", entry.minAppVersion ?? "")}
              </Badge>
            )}
            {entry.status && (
              <Badge variant="outline" className="shrink-0 border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300">
                {t(`sd.catalog.${entry.status}`)}
              </Badge>
            )}
            {(entry.badges ?? []).map((b) => (
              <Badge key={b} variant="outline" className="max-w-32 shrink-0 truncate">
                {b}
              </Badge>
            ))}
          </div>
        </div>
        <CardMetaFooter
          className="mt-auto"
          author={author}
          // As Linkr's catalog cards: the author, the organization, then the dates, all in the
          // author's tooltip, so the row keeps room for the licence and Install.
          authorRows={[
            [t("sd.profile.affiliation"), text(entry.author?.affiliation)],
            [t("sd.generalInfo.authorProfession"), text(entry.author?.profession)],
            [t("sd.generalInfo.authorEmail"), entry.author?.email, entry.author?.email ? `mailto:${entry.author.email}` : undefined],
            ["ORCID", entry.author?.orcid, entry.author?.orcid ? `https://orcid.org/${entry.author.orcid.replace(/^https?:\/\/orcid\.org\//, "")}` : undefined],
          ]}
          authorGroups={[
            organizationRows(entry, text, t),
            [
              [t("sd.common.created"), formatCardDate(entry.createdAt, locale)],
              [t("sd.common.modified"), formatCardDate(entry.updatedAt, locale)],
            ],
          ]}
          locale={locale}
          labels={{ created: t("sd.common.created"), modified: t("sd.common.modified") }}
          license={{ name: entry.license, noLicense: t("sd.catalog.noLicense") }}
          trailing={installButton}
        />
      </div>
    </Card>
  );
}

/** The organization's rows in an author's tooltip, as Linkr's: its name, type, place, website, email, reference. */
function organizationRows(entry: CatalogEntry, text: (v: LocalizedValue | undefined) => string, t: (key: string) => string): AuthorRow[] {
  const org = entry.organization;
  if (!org) return [];
  const type = org.type === "other" && text(org.customType) ? text(org.customType) : org.type && (ORGANIZATION_TYPES as readonly string[]).includes(org.type) ? t(`sd.org.type.${org.type}`) : org.type;
  const place = [text(org.location), text(org.country)].filter(Boolean).join(", ");
  const website = org.website?.trim();
  return [
    [t("sd.catalog.organization"), text(org.name)],
    [t("sd.org.type"), type],
    [t("sd.catalog.location"), place],
    [t("sd.catalog.website"), website, website ? (/^https?:\/\//i.test(website) ? website : `https://${website}`) : undefined],
    [t("sd.generalInfo.authorEmail"), org.email, org.email ? `mailto:${org.email}` : undefined],
    [t("sd.org.referenceId"), org.referenceId],
  ];
}
