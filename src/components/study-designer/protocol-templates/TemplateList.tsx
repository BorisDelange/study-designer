import { useMemo, useState } from "react";
import { Copy, Download, FolderOpen, LayoutTemplate, MoreHorizontal, Plus, Search, Trash2, Upload, RotateCcw } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { CardGrid } from "@/components/ui/card-grid";
import { CardMetaFooter } from "@/components/ui/card-meta-footer";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorDialog } from "@/components/ui/error-dialog";
import { ImportConflictDialog } from "@/components/ui/import-conflict-dialog";
import { PageContainer, PageHeader } from "@/components/ui/page-header";
import { SearchInput } from "@/components/ui/search-input";
import { TruncatedText } from "@/components/ui/truncated-text";
import { cardMenuTriggerClass } from "@/lib/utils";
import { stampAuthored } from "@/lib/user-profile";
import { APP_VERSION } from "@/lib/version";
import { useProtocolTemplates } from "@/hooks/use-protocol-templates";
import { downloadBlob, readStoredProtocols } from "@/lib/study-designer/persistence";
import { DEFAULT_TEMPLATE, DEFAULT_TEMPLATE_ID, localizedText, type ProtocolTemplate } from "@/lib/study-designer/protocol-template";
import {
  currentVersion,
  newLibraryTemplate,
  packTemplate,
  partitionTemplateImport,
  protocolsUsing,
  templateAsCopy,
  templateAsReplacement,
  templateCopyName,
  templateZipName,
  unpackTemplates,
  upsertLibraryTemplate,
  type LibraryTemplate,
  type TemplateImportConflict, defaultTemplateEntry, ownTemplates } from "@/lib/study-designer/protocol-template-library";
import ConfirmDialog from "../ui/ConfirmDialog";
import { pickFiles } from "../templates/pick-files";
import NewTemplateDialog from "./NewTemplateDialog";
import TemplateCatalog from "./TemplateCatalog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useUrlTab } from "@/hooks/use-url-tab";
import { goToTemplate } from "./template-url";
import { loadExportFiles, releaseExportFiles, storeExportFiles } from "./template-files";

type T = (key: string) => string;

const LIST_TABS = ["mine", "catalog"] as const;
type ListTab = (typeof LIST_TABS)[number];

/** The "copy" word in both languages, for the names of copies. */
export function copyLabels(): { fr: string; en: string } {
  return { fr: "copie", en: "copy" };
}

/** A template's formats, as its card lists them. */
function formats(template: ProtocolTemplate): string[] {
  const kinds = new Set((template.exports ?? []).map((e) => (e.format === "docx" ? "Word" : e.format === "html" ? "HTML / PDF" : "Markdown")));
  return [...kinds];
}

/**
 * The protocol templates, as the protocols' dashboard lists protocols: Import and New in the
 * header, a card each, the default template first (built in; changed, it can be reset). A
 * card opens the template; its "…" menu duplicates, exports and deletes.
 */
export default function TemplateList({ t, locale }: { t: T; locale: string }) {
  const { templates, loaded, save } = useProtocolTemplates();
  const [search, setSearch] = useState("");
  const [newOpen, setNewOpen] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [conflicts, setConflicts] = useState<{ conflict: TemplateImportConflict; files: Map<string, ArrayBuffer> }[]>([]);
  const [error, setError] = useState<string | null>(null);
  const protocols = useMemo(() => (loaded ? readStoredProtocols() : []), [loaded]);
  const conflict = conflicts[0];
  const [tab, setTab] = useUrlTab({ key: "templates-list", tabs: LIST_TABS, defaultTab: "mine" });

  // The default template first: the app's, or as the user changed it.
  const defaults = defaultTemplateEntry(templates);
  const all: { entry: LibraryTemplate | null; template: ProtocolTemplate }[] = [
    { entry: defaults.changed ? defaults.entry : null, template: defaults.entry.template },
    ...ownTemplates(templates).sort((a, b) => (b.template.updatedAt ?? "").localeCompare(a.template.updatedAt ?? "")).map((entry) => ({ entry, template: entry.template })),
  ];
  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  const shown = all.filter(({ template }) => {
    const text = `${localizedText(template.name, locale)} ${localizedText(template.description, locale)}`.toLowerCase();
    return words.every((w) => text.includes(w));
  });

  function guard(run: () => void | Promise<void>) {
    Promise.resolve()
      .then(run)
      .catch((err) => {
        console.error("Template storage failed:", err);
        setError(t("sd.ptpl.storageError"));
      });
  }

  function duplicate(template: ProtocolTemplate, entry: LibraryTemplate | null) {
    guard(() => {
      const source = entry ? currentVersion(entry) : template;
      const copy = newLibraryTemplate(source, templateCopyName(templates, template.name, copyLabels()), { authored: stampAuthored(), description: template.description });
      save([...templates, copy]);
    });
  }

  async function exportZip(entry: LibraryTemplate) {
    const { data, missing } = await packTemplate(entry, await loadExportFiles(), APP_VERSION);
    downloadBlob(new Blob([data], { type: "application/zip" }), templateZipName(entry.template));
    if (missing.length) setError(t("sd.ptpl.exportMissingFiles"));
  }

  async function handleImport() {
    const [file] = await pickFiles({ accept: ".zip,application/zip" });
    if (!file) return;
    let read: Awaited<ReturnType<typeof unpackTemplates>>;
    try {
      read = await unpackTemplates(await file.arrayBuffer());
    } catch {
      setError(t("sd.ptpl.notATemplate"));
      return;
    }
    const { fresh, conflicts: found } = partitionTemplateImport(
      templates,
      read.map((r) => r.entry),
    );
    guard(async () => {
      for (const r of read) await storeExportFiles(r.files);
      if (fresh.length) save([...templates, ...fresh]);
      setConflicts(found.map((c) => ({ conflict: c, files: read.find((r) => r.entry === c.incoming)?.files ?? new Map() })));
    });
  }

  /** A template from a catalog: added with its Word files, or asked about when already here. */
  function install(entry: LibraryTemplate, files: Map<string, ArrayBuffer>) {
    const { fresh, conflicts: found } = partitionTemplateImport(templates, [entry]);
    guard(async () => {
      await storeExportFiles(files);
      if (fresh.length) save([...templates, ...fresh]);
      setConflicts(found.map((c) => ({ conflict: c, files })));
    });
  }

  const deleteTarget = templates.find((e) => e.template.id === deleteId);

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <PageContainer width="wide">
        <PageHeader
          title={t("sd.ptpl.title")}
          description={t("sd.ptpl.description")}
          actions={
            <>
              <Button variant="outline" size="sm" className="gap-1 text-xs" onClick={handleImport} disabled={!loaded}>
                <Upload size={14} />
                {t("sd.ptpl.import")}
              </Button>
              <Button size="sm" className="gap-1 text-xs" onClick={() => setNewOpen(true)} disabled={!loaded}>
                <Plus size={14} />
                {t("sd.ptpl.new")}
              </Button>
            </>
          }
        />

        <Tabs value={tab} onValueChange={(v) => setTab(v as ListTab)} className="mt-6">
          <TabsList variant="line" className="self-start!">
            <TabsTrigger value="mine">{t("sd.ptpl.tabMine")}</TabsTrigger>
            <TabsTrigger value="catalog">{t("sd.ptpl.tabCatalog")}</TabsTrigger>
          </TabsList>
          <TabsContent value="catalog">
            <TemplateCatalog templates={templates} onInstall={install} t={t} locale={locale} />
          </TabsContent>
          <TabsContent value="mine">
        <SearchInput value={search} onChange={setSearch} placeholder={t("sd.ptpl.search")} clearLabel={t("sd.common.clear")} />

        {!loaded ? null : shown.length === 0 ? (
          <EmptyState icon={Search} title={t("sd.ptpl.noMatch")} variant="filtered" />
        ) : (
          <CardGrid className="mt-4">
            {shown.map(({ entry, template }) => {
              const builtIn = template.id === DEFAULT_TEMPLATE_ID;
              const name = localizedText(template.name, locale);
              const used = protocolsUsing(template.lineageId, protocols).length;
              const published = entry ? entry.versions.at(-1)?.version : template.version;
              return (
                <Card
                  key={template.id}
                  data-testid="template-card"
                  role="button"
                  tabIndex={0}
                  aria-label={name}
                  className="relative flex min-h-44 cursor-pointer flex-col gap-0 py-0 transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  onClick={() => goToTemplate(template.id)}
                  onKeyDown={(e) => {
                    if (e.target !== e.currentTarget) return;
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      goToTemplate(template.id);
                    }
                  }}
                >
                  <div className="flex flex-1 flex-col px-4 pt-5">
                    <div className="flex flex-1 flex-col justify-center">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2.5">
                          <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-violet-500/10">
                            <LayoutTemplate size={20} className="text-violet-600 dark:text-violet-400" />
                          </div>
                          <TruncatedText text={name} className="min-w-0 flex-1 text-sm font-medium text-card-foreground" />
                        </div>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon-sm" className={cardMenuTriggerClass} aria-label={t("sd.common.actions")} onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
                              <MoreHorizontal size={14} />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end" onClick={(e) => e.stopPropagation()}>
                            <DropdownMenuItem onClick={() => goToTemplate(template.id)}>
                              <FolderOpen size={14} />
                              {t("sd.ptpl.open")}
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => duplicate(template, entry)}>
                              <Copy size={14} />
                              {t("sd.ptpl.duplicate")}
                            </DropdownMenuItem>
                            {entry && (
                              <>
                                <DropdownMenuItem onClick={() => void exportZip(entry)}>
                                  <Download size={14} />
                                  {t("sd.ptpl.export")}
                                </DropdownMenuItem>
                                <DropdownMenuSeparator />
                                {builtIn ? (
                                  <DropdownMenuItem onClick={() => setDeleteId(template.id)} className="text-destructive focus:text-destructive">
                                    <RotateCcw size={14} className="text-destructive" />
                                    {t("sd.ptpl.reset")}
                                  </DropdownMenuItem>
                                ) : (
                                  <DropdownMenuItem onClick={() => setDeleteId(template.id)} className="text-destructive focus:text-destructive">
                                    <Trash2 size={14} className="text-destructive" />
                                    {t("sd.ptpl.delete")}
                                  </DropdownMenuItem>
                                )}
                              </>
                            )}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                      <TruncatedText text={localizedText(template.description, locale)} lines={2} className="mt-2 h-8 text-xs leading-4 text-muted-foreground" />
                      <div className="mt-1.5 flex min-h-5 min-w-0 flex-wrap items-center gap-1.5">
                        {builtIn && <Badge variant="secondary">{t("sd.ptpl.builtIn")}</Badge>}
                        {builtIn && defaults.edited && <Badge variant="outline" className="border-amber-500/50 text-amber-700 dark:text-amber-400">{t("sd.ptpl.changed")}</Badge>}
                        {published ? <Badge variant="outline">v{published}</Badge> : <Badge variant="outline">{t("sd.ptpl.draft")}</Badge>}
                        {formats(template).map((f) => (
                          <Badge key={f} variant="outline" className="text-muted-foreground">
                            {f}
                          </Badge>
                        ))}
                        <span className="text-[10px] text-muted-foreground">{t(used === 1 ? "sd.ptpl.usedOne" : "sd.ptpl.usedMany").replace("{n}", String(used))}</span>
                      </div>
                    </div>
                    <CardMetaFooter
                      author={template.createdBy}
                      authorRows={[]}
                      createdAt={template.createdAt ?? ""}
                      updatedAt={template.updatedAt ?? ""}
                      locale={locale}
                      labels={{ created: t("sd.common.created"), modified: t("sd.common.modified") }}
                    />
                  </div>
                </Card>
              );
            })}
          </CardGrid>
        )}

        {!loaded ? null : ownTemplates(templates).length === 0 && !search && (
          <Card className="mt-6">
            <EmptyState icon={LayoutTemplate} title={t("sd.ptpl.empty")} description={t("sd.ptpl.emptyDesc")} />
          </Card>
        )}
          </TabsContent>
        </Tabs>
      </PageContainer>

      <NewTemplateDialog
        open={newOpen}
        onOpenChange={setNewOpen}
        sources={all.map(({ entry, template }) => ({ id: template.id, name: localizedText(template.name, locale), template: entry ? currentVersion(entry) : template }))}
        onCreate={(source, name, description) =>
          guard(() => {
            const entry = newLibraryTemplate(source, name, { authored: stampAuthored(), description });
            save([...templates, entry]);
            goToTemplate(entry.template.id);
          })
        }
        t={t}
        locale={locale}
      />

      <ConfirmDialog
        open={deleteId !== null}
        onClose={() => setDeleteId(null)}
        onConfirm={() => {
          if (!deleteTarget) return;
          guard(async () => {
            const rest = templates.filter((e) => e.template.id !== deleteTarget.template.id);
            save(rest);
            await releaseExportFiles([deleteTarget.template, ...deleteTarget.versions.map((v) => v.template)], rest);
          });
        }}
        title={deleteId === DEFAULT_TEMPLATE_ID ? t("sd.ptpl.resetTitle") : t("sd.ptpl.deleteTitle")}
        message={deleteId === DEFAULT_TEMPLATE_ID ? t("sd.ptpl.resetConfirm") : t("sd.ptpl.deleteConfirm").replace("{name}", deleteTarget ? localizedText(deleteTarget.template.name, locale) : "")}
        confirmLabel={deleteId === DEFAULT_TEMPLATE_ID ? t("sd.ptpl.reset") : t("sd.ptpl.delete")}
        cancelLabel={t("sd.dialog.cancel")}
        variant="destructive"
      />

      <ImportConflictDialog
        open={conflict !== undefined}
        onOpenChange={(open) => {
          if (!open) setConflicts((c) => c.slice(1));
        }}
        title={t("sd.ptpl.conflictTitle")}
        description={conflict ? t("sd.ptpl.conflictDesc").replace("{name}", localizedText(conflict.conflict.incoming.template.name, locale)) : ""}
        cancelLabel={t("sd.dialog.cancel")}
        duplicateLabel={t("sd.import.keepBoth")}
        overwriteLabel={t("sd.import.overwrite")}
        onDuplicate={() => {
          if (conflict) guard(() => save([...templates, templateAsCopy(conflict.conflict.incoming, templates, copyLabels())]));
        }}
        onOverwrite={() => {
          if (conflict) guard(() => save(upsertLibraryTemplate(templates, templateAsReplacement(conflict.conflict.incoming, conflict.conflict.existing))));
        }}
      />

      <ErrorDialog open={error !== null} onClose={() => setError(null)} title={t("sd.ptpl.errorTitle")} message={error ?? ""} />
    </div>
  );
}
