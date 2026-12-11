import { useEffect, useMemo, useState } from "react";
import { ErrorDialog } from "@/components/ui/error-dialog";
import { stampAuthored } from "@/lib/user-profile";
import { FileStack, FileText, Plus, Search, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { CardGrid } from "@/components/ui/card-grid";
import { EmptyState } from "@/components/ui/empty-state";
import { ImportConflictDialog } from "@/components/ui/import-conflict-dialog";
import { PageContainer, PageHeader } from "@/components/ui/page-header";
import { SearchInput } from "@/components/ui/search-input";
import { useTemplateLibrary } from "@/hooks/use-template-library";
import { fileSlug } from "@/lib/study-designer/backup";
import { downloadBlob } from "@/lib/study-designer/persistence";
import { readTemplateFiles, type TemplateImportError } from "@/lib/study-designer/template-import";
import { inspectDocx, type DocxInspection } from "@/lib/study-designer/template-inspect";
import {
  duplicateTemplate,
  freeName,
  libraryFileName,
  matchesTemplateSearch,
  newTemplate,
  packTemplateLibrary,
  partitionTemplateImport,
  templateAsCopy,
  templateAsReplacement,
  templateDownloadName,
  type DocxTemplate,
  type TemplateConflict,
} from "@/lib/study-designer/template-library";
import ConfirmDialog from "../ui/ConfirmDialog";
import TemplateCard from "./TemplateCard";
import TemplateEditDialog from "./TemplateEditDialog";
import { IMPORT_ACCEPT, pickFiles, readFiles } from "./pick-files";
import PlaceholderGuide from "./PlaceholderGuide";

const DOCX_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

interface TemplateLibraryPageProps {
  t: (key: string) => string;
  locale: string;
}

/**
 * The user's Word templates, on the dashboard's list-page model: Import and New in
 * the header, a card per template with its "…" menu. "Export all" writes one file
 * that Import reads back on another computer, metadata and identity included.
 */
export default function TemplateLibraryPage({ t, locale }: TemplateLibraryPageProps) {
  const { templates, failed, save, remove } = useTemplateLibrary();
  const [search, setSearch] = useState("");
  const [editId, setEditId] = useState<string | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [conflicts, setConflicts] = useState<TemplateConflict[]>([]);
  const [importErrors, setImportErrors] = useState<TemplateImportError[]>([]);
  const [importedSome, setImportedSome] = useState(false);
  const [storageError, setStorageError] = useState(false);
  // Until the new template is stored: a second click would pick the same free name.
  const [creating, setCreating] = useState(false);
  const conflict = conflicts[0];
  const list = useMemo(() => templates ?? [], [templates]);

  const inspections = useMemo(() => {
    const map = new Map<string, DocxInspection>();
    for (const tpl of list) map.set(tpl.id, inspectDocx(tpl.data));
    return map;
  }, [list]);

  useEffect(() => {
    if (failed) setStorageError(true);
  }, [failed]);

  const filtered = list.filter((tpl) => matchesTemplateSearch(tpl, search));
  const deleteTarget = list.find((tpl) => tpl.id === deleteId);

  /** Runs a storage operation; a failure is shown in a dialog. */
  async function guard(action: () => Promise<void>) {
    try {
      await action();
    } catch (err) {
      console.error("Template storage failed:", err);
      setStorageError(true);
    }
  }

  async function handleImport() {
    const files = await pickFiles({ accept: IMPORT_ACCEPT, multiple: true });
    if (!files.length) return;
    const { templates: incoming, errors } = await readTemplateFiles(await readFiles(files), new Date(), stampAuthored());
    const { fresh, conflicts: found } = partitionTemplateImport(list, incoming);
    await guard(async () => {
      if (fresh.length) await save(fresh);
    });
    setImportedSome(incoming.length > 0);
    setImportErrors(errors);
    setConflicts(found);
  }

  async function handleNew() {
    setCreating(true);
    try {
      const { buildStarterTemplate } = await import("@/lib/study-designer/template-starter");
      const name = freeName(list, t("sd.templates.starterName"));
      const data = await buildStarterTemplate(t);
      await guard(() => save([newTemplate(data, `${fileSlug(name)}.docx`, { name, description: t("sd.templates.starterDesc"), authored: stampAuthored() })]));
    } finally {
      setCreating(false);
    }
  }

  async function handleExportAll() {
    const zip = await packTemplateLibrary(list);
    downloadBlob(new Blob([zip], { type: "application/zip" }), libraryFileName());
  }

  function handleDownload(tpl: DocxTemplate) {
    downloadBlob(new Blob([tpl.data], { type: DOCX_MIME }), templateDownloadName(tpl));
  }

  function conflictDescription(c: TemplateConflict | undefined): string {
    if (!c) return "";
    const text = t("sd.templates.conflictDesc").replace("{name}", c.incoming.name);
    return c.existing.name === c.incoming.name ? text : `${text} ${t("sd.templates.conflictRenamed").replace("{name}", c.existing.name)}`;
  }

  return (
    <PageContainer width="wide">
      <PageHeader
        title={t("sd.templates.title")}
        description={t("sd.templates.description")}
        actions={
          <>
            <Button variant="outline" size="sm" className="gap-1 text-xs" onClick={handleExportAll} disabled={list.length === 0}>
              <FileStack size={14} />
              {t("sd.templates.exportAll")}
            </Button>
            <Button variant="outline" size="sm" className="gap-1 text-xs" onClick={handleImport} disabled={templates === null}>
              <Upload size={14} />
              {t("sd.templates.import")}
            </Button>
            <Button size="sm" className="gap-1 text-xs" onClick={handleNew} disabled={templates === null || creating}>
              <Plus size={14} />
              {t("sd.templates.new")}
            </Button>
          </>
        }
      />

      {list.length > 0 && (
        <SearchInput
          value={search}
          onChange={setSearch}
          placeholder={t("sd.templates.search")}
          clearLabel={t("sd.common.clear")}
          className="mt-6"
        />
      )}

      {templates === null ? null : list.length === 0 ? (
        <Card className="mt-6">
          <EmptyState icon={FileText} title={t("sd.templates.empty")} description={t("sd.templates.emptyDesc")} />
        </Card>
      ) : filtered.length === 0 ? (
        <EmptyState icon={Search} title={t("sd.templates.noMatch")} variant="filtered" />
      ) : (
        <CardGrid className="mt-4">
          {filtered.map((tpl) => (
            <TemplateCard
              key={tpl.id}
              template={tpl}
              inspection={inspections.get(tpl.id) ?? inspectDocx(tpl.data)}
              t={t}
              locale={locale}
              onEdit={() => setEditId(tpl.id)}
              onDownload={() => handleDownload(tpl)}
              onDuplicate={() => guard(() => save([duplicateTemplate(tpl, list, t("sd.templates.copyLabel"), new Date(), stampAuthored())]))}
              onDelete={() => setDeleteId(tpl.id)}
            />
          ))}
        </CardGrid>
      )}

      {templates !== null && <PlaceholderGuide t={t} className="mt-10" />}

      <TemplateEditDialog
        template={list.find((tpl) => tpl.id === editId) ?? null}
        open={editId !== null}
        onOpenChange={(open) => { if (!open) setEditId(null); }}
        onSave={(tpl) => guard(() => save([tpl]))}
        t={t}
        locale={locale}
      />

      <ConfirmDialog
        open={deleteId !== null}
        onClose={() => setDeleteId(null)}
        onConfirm={() => { if (deleteId) void guard(() => remove(deleteId)); }}
        title={t("sd.templates.deleteTitle")}
        message={t("sd.templates.deleteConfirm").replace("{name}", deleteTarget?.name ?? "")}
        confirmLabel={t("sd.templates.delete")}
        cancelLabel={t("sd.dialog.cancel")}
        variant="destructive"
      />

      {/* Conflicts wait for the import errors to be read, so one dialog shows at a time. */}
      <ImportConflictDialog
        open={conflict !== undefined && importErrors.length === 0}
        onOpenChange={(open) => { if (!open) setConflicts((c) => c.slice(1)); }}
        title={t("sd.templates.conflictTitle")}
        description={conflictDescription(conflict)}
        cancelLabel={t("sd.dialog.cancel")}
        duplicateLabel={t("sd.import.keepBoth")}
        overwriteLabel={t("sd.import.overwrite")}
        onDuplicate={() => { if (conflict) void guard(() => save([templateAsCopy(conflict.incoming, list, t("sd.templates.copyLabel"))])); }}
        onOverwrite={() => { if (conflict) void guard(() => save([templateAsReplacement(conflict.incoming, conflict.existing)])); }}
      />

      <ErrorDialog
        open={importErrors.length > 0}
        onClose={() => setImportErrors([])}
        title={t("sd.templates.importErrorsTitle")}
        message={importedSome ? t("sd.templates.importErrorsDesc") : undefined}
      >
        <ul className="space-y-1 text-sm">
          {importErrors.map((e, i) => (
            <li key={`${e.name}-${i}`} className="break-words">
              <span className="font-medium text-foreground">{e.name}</span>
              <span className="text-destructive"> — {t(`sd.templates.problem.${e.problem}`)}</span>
            </li>
          ))}
        </ul>
      </ErrorDialog>

      <ErrorDialog
        open={storageError}
        onClose={() => setStorageError(false)}
        title={t("sd.templates.errorTitle")}
        message={t("sd.templates.storageError")}
      />
    </PageContainer>
  );
}
