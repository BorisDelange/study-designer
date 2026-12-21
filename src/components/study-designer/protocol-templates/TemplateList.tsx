import { loadEntityAttachmentBytes } from "@/lib/study-designer/archive-store";
import { useState } from "react";
import { Copy, Download, LayoutTemplate, MoreHorizontal, Pencil, Plus, Search, Trash2, Upload, RotateCcw } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { CardGrid } from "@/components/ui/card-grid";
import { CardMetaFooter } from "@/components/ui/card-meta-footer";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorDialog } from "@/components/ui/error-dialog";
import { PageContainer, PageHeader } from "@/components/ui/page-header";
import { SearchInput } from "@/components/ui/search-input";
import { TruncatedText } from "@/components/ui/truncated-text";
import { cardMenuTriggerClass } from "@/lib/utils";
import { stampAuthored } from "@/lib/user-profile";
import { APP_VERSION } from "@/lib/version";
import { useProtocolTemplates } from "@/hooks/use-protocol-templates";
import { downloadBlob } from "@/lib/study-designer/persistence";
import { useStoredProtocols } from "@/hooks/use-stored-protocols";
import type { StudyProtocol } from "@/lib/study-designer/types";
import { DEFAULT_TEMPLATE_ID, localizedText, type ProtocolTemplate } from "@/lib/study-designer/protocol-template";
import {
  currentVersion,
  defaultTemplateEntry,
  newLibraryTemplate,
  ownTemplates,
  packTemplate,
  protocolsUsing,
  templateCopyName,
  templateZipName,
  updateDraft,
  upsertLibraryTemplate,
  type LibraryTemplate,
} from "@/lib/study-designer/protocol-template-library";
import { TEMPLATE_ENTRY_TYPE } from "@/lib/study-designer/linkr-catalog";
import { fetchEntryZip } from "@/lib/study-designer/git-import";
import ConfirmDialog from "../ui/ConfirmDialog";
import ImportDialog from "../catalog/ImportDialog";
import NewTemplateDialog from "./NewTemplateDialog";
import { TemplateMetaDialog } from "./TemplateEditDialog";
import { asLabelLanguage } from "@/lib/study-designer/localized-labels";
import { goToTemplate } from "./template-url";
import { loadExportFiles, releaseExportFiles } from "./template-files";
import { copyLabels, templateEntryState, useTemplateImport } from "./use-template-import";

type T = (key: string) => string;

/**
 * The protocol templates, as the protocols' dashboard lists protocols: Import and New in the
 * header, a card each, the default template first (built in; changed, it can be reset). A
 * card opens the template; its "…" menu duplicates, exports and deletes.
 */
const NO_PROTOCOLS: StudyProtocol[] = [];

export default function TemplateList({ t, locale }: { t: T; locale: string }) {
  const { templates, loaded, save } = useProtocolTemplates();
  const [search, setSearch] = useState("");
  const [newOpen, setNewOpen] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const templateImport = useTemplateImport({ templates, save, t, locale });
  const [error, setError] = useState<string | null>(null);
  const protocols = useStoredProtocols().protocols ?? NO_PROTOCOLS;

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
      return save([...templates, copy]);
    });
  }

  async function exportZip(entry: LibraryTemplate) {
    const { data, missing } = await packTemplate(entry, await loadExportFiles(), APP_VERSION, await loadEntityAttachmentBytes([entry.template.attachments]));
    downloadBlob(new Blob([data], { type: "application/zip" }), templateZipName(entry.template));
    if (missing.length) setError(t("sd.ptpl.exportMissingFiles"));
  }

  const deleteTarget = templates.find((e) => e.template.id === deleteId);
  // The template edited from its card's menu, kept as its page keeps it (`updateDraft`).
  const edited = editing === DEFAULT_TEMPLATE_ID ? defaults.entry : templates.find((e) => e.template.id === editing);

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <PageContainer width="wide">
        <PageHeader
          title={t("sd.ptpl.title")}
          description={t("sd.ptpl.description")}
          actions={
            <>
              <Button variant="outline" size="sm" className="gap-1 text-xs" onClick={() => setImportOpen(true)} disabled={!loaded}>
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

        <div className="mt-6">
        <SearchInput value={search} onChange={setSearch} placeholder={t("sd.ptpl.search")} clearLabel={t("sd.common.clear")} />

        {!loaded ? null : shown.length === 0 ? (
          search ? (
            <EmptyState icon={Search} title={t("sd.ptpl.noMatch")} variant="filtered" />
          ) : (
            <Card className="mt-4">
              <EmptyState icon={LayoutTemplate} title={t("sd.ptpl.empty")} description={t("sd.ptpl.emptyDesc")} />
            </Card>
          )
        ) : (
          <CardGrid className="mt-4">
            {shown.map(({ entry, template }) => {
              const builtIn = template.id === DEFAULT_TEMPLATE_ID;
              const name = localizedText(template.name, locale);
              const used = protocolsUsing(template.lineageId, protocols).length;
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
                            <DropdownMenuItem onClick={() => setEditing(template.id)}>
                              <Pencil size={14} />
                              {t("sd.ptpl.edit")}
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => duplicate(template, entry)}>
                              <Copy size={14} />
                              {t("sd.ptpl.duplicate")}
                            </DropdownMenuItem>
                            {entry && (
                              <>
                                <DropdownMenuItem onClick={() => guard(() => exportZip(entry))}>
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
                        <Badge variant="outline">v{template.version}</Badge>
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

        </div>
      </PageContainer>

      <NewTemplateDialog
        open={newOpen}
        onOpenChange={setNewOpen}
        sources={all.map(({ entry, template }) => ({ id: template.id, name: localizedText(template.name, locale), template: entry ? currentVersion(entry) : template }))}
        onCreate={(source, name, description, version) =>
          guard(async () => {
            const entry = newLibraryTemplate(source, name, { authored: stampAuthored(), description });
            entry.template.version = version;
            await save([...templates, entry]);
            goToTemplate(entry.template.id);
          })
        }
        t={t}
        locale={locale}
      />

      {edited && (
        <TemplateMetaDialog
          open
          onOpenChange={(open) => !open && setEditing(null)}
          template={edited.template}
          onChange={(next) => guard(() => save(upsertLibraryTemplate(templates, updateDraft(edited, next))))}
          t={t}
          locale={locale}
          lang={asLabelLanguage(locale)}
        />
      )}
      <ConfirmDialog
        open={deleteId !== null}
        onClose={() => setDeleteId(null)}
        onConfirm={() => {
          if (!deleteTarget) return;
          guard(async () => {
            const rest = templates.filter((e) => e.template.id !== deleteTarget.template.id);
            await save(rest);
            await releaseExportFiles([deleteTarget.template], rest);
          });
        }}
        title={deleteId === DEFAULT_TEMPLATE_ID ? t("sd.ptpl.resetTitle") : t("sd.ptpl.deleteTitle")}
        message={deleteId === DEFAULT_TEMPLATE_ID ? t("sd.ptpl.resetConfirm") : t("sd.ptpl.deleteConfirm").replace("{name}", deleteTarget ? localizedText(deleteTarget.template.name, locale) : "")}
        confirmLabel={deleteId === DEFAULT_TEMPLATE_ID ? t("sd.ptpl.reset") : t("sd.ptpl.delete")}
        cancelLabel={t("sd.dialog.cancel")}
        variant="destructive"
      />

      <ImportDialog
        open={importOpen}
        onOpenChange={setImportOpen}
        title={t("sd.ptpl.importTitle")}
        accept=".zip,application/zip"
        hint={t("sd.ptpl.importHint")}
        onFile={async (file) => templateImport.receive(await file.arrayBuffer())}
        catalog={{
          type: TEMPLATE_ENTRY_TYPE,
          stateOf: (entry) => templateEntryState(templates, entry),
          onInstall: async (entry) => {
            try {
              await templateImport.receive(await (await fetchEntryZip(entry)).arrayBuffer());
            } catch {
              setError(t("sd.ptpl.catalogInstallError"));
            }
          },
        }}
        t={t}
        locale={locale}
      />
      {templateImport.dialogs}

      <ErrorDialog open={error !== null} onClose={() => setError(null)} title={t("sd.ptpl.errorTitle")} message={error ?? ""} />
    </div>
  );
}
