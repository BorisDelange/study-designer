import { loadEntityAttachmentBytes } from "@/lib/study-designer/archive-store";
import { useState } from "react";
import { Copy, Download, LayoutTemplate, MoreHorizontal, Pencil, Plus, Search, Star, Trash2, Upload, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { CardGrid } from "@/components/ui/card-grid";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorDialog } from "@/components/ui/error-dialog";
import { PageContainer, PageHeader } from "@/components/ui/page-header";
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
import { EMPTY_TEMPLATE_QUERY, filterTemplates, preferredTemplateId, templateItems, withPreferredTemplate, type TemplateQuery } from "@/lib/study-designer/template-picking";
import { TemplateCard } from "./TemplateCard";
import { TemplateListToolbar } from "./TemplateListToolbar";

type T = (key: string) => string;

/**
 * The protocol templates, as the protocols' dashboard lists protocols: Import and New in the
 * header, a card each, the default template first (built in; changed, it can be reset), with the
 * dashboard's search, filters and sort. A card opens the template; its "…" menu edits, makes it
 * the one new protocols start with (*Use by default*), duplicates, exports and deletes.
 */
const NO_PROTOCOLS: StudyProtocol[] = [];

export default function TemplateList({ t, locale }: { t: T; locale: string }) {
  const { templates, loaded, save } = useProtocolTemplates();
  const [query, setQuery] = useState<TemplateQuery>(EMPTY_TEMPLATE_QUERY);
  const [newOpen, setNewOpen] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const templateImport = useTemplateImport({ templates, save, t, locale });
  const [error, setError] = useState<string | null>(null);
  const protocols = useStoredProtocols().protocols ?? NO_PROTOCOLS;

  // The default template first: the app's, or as the user changed it.
  const defaults = defaultTemplateEntry(templates);
  const all = templateItems(templates);
  const shown = filterTemplates(all, query, locale);
  const preferred = preferredTemplateId(templates);
  const searching = query.search !== "" || query.documents.length > 0 || query.authors.length > 0;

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

        <TemplateListToolbar className="mt-6" items={all} query={query} onChange={setQuery} t={t} locale={locale} />

        {!loaded ? null : shown.length === 0 ? (
          searching ? (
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
              return (
                <TemplateCard
                  key={template.id}
                  template={template}
                  locale={locale}
                  t={t}
                  used={protocolsUsing(template.lineageId, protocols).length}
                  preferred={template.id === preferred}
                  onOpen={() => goToTemplate(template.id)}
                  menu={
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
                        {template.id !== preferred && (
                          <DropdownMenuItem onClick={() => guard(() => save(withPreferredTemplate(templates, template.id)))}>
                            <Star size={14} />
                            {t("sd.ptpl.usePreferred")}
                          </DropdownMenuItem>
                        )}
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
                              <DropdownMenuItem onClick={() => setDeleteId(template.id)} variant="destructive">
                                <RotateCcw size={14} />
                                {t("sd.ptpl.reset")}
                              </DropdownMenuItem>
                            ) : (
                              <DropdownMenuItem onClick={() => setDeleteId(template.id)} variant="destructive">
                                <Trash2 size={14} />
                                {t("sd.ptpl.delete")}
                              </DropdownMenuItem>
                            )}
                          </>
                        )}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  }
                />
              );
            })}
          </CardGrid>
        )}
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
