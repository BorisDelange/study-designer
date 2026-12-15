import { useEffect, useState } from "react";
import { Braces, Code2, Download, FileText, FileType, Globe, Lock, MoreHorizontal, Pencil, Plus, Printer, Trash2, Upload, Wand2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DialogShell } from "@/components/ui/dialog-shell";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { ErrorDialog } from "@/components/ui/error-dialog";
import { cn } from "@/lib/utils";
import { generateId } from "@/lib/study-designer/defaults";
import { downloadBlob } from "@/lib/study-designer/persistence";
import { htmlOutputs, localizedText, templateFields, type ExportTemplate } from "@/lib/study-designer/protocol-template";
import { starterHtml, starterMarkdown } from "@/lib/study-designer/export-starters";
import { fileSlug } from "@/lib/study-designer/backup";
import { formatFileSize } from "@/lib/study-designer/template-library";
import { inspectDocx } from "@/lib/study-designer/template-inspect";
import { useConfirmDelete } from "../ui/useConfirmDelete";
import { invalidTemplateMessage } from "../templates/PlaceholderReport";
import { ExportFormDialog, WordExportDialog, type ExportKind } from "./ExportDialogs";
import PlaceholderPanel from "./PlaceholderPanel";
import { pickFiles, DOCX_ACCEPT } from "../templates/pick-files";
import { loadExportFiles, storeExportFiles } from "./template-files";
import { useWorkspace } from "./workspace-context";

const DOCX_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

const FORMAT_ICON = { docx: FileText, html: Globe, md: FileType } as const;

type StarterKind = "html" | "pdf" | "word" | "md";

/**
 * A template's exports, the documents its protocols are written out as, one row each, clicked to
 * open: an HTML, PDF or Markdown export in its editor over the page (`ExportEditor`), a Word one
 * in a dialog with the placeholders it uses, its download and its replacement. *Add an export*
 * asks its name, description and format in a dialog; the row's "…" menu edits them, the same way.
 * *Available placeholders* opens the ones they can use in a dialog. An app document of before is
 * customized into one of these.
 */
export default function TemplateExportsPanel() {
  const ws = useWorkspace();
  const { template, t, locale, lang } = ws;
  const exports = template.exports ?? [];
  const editable = true;
  const [files, setFiles] = useState<Map<string, ArrayBuffer>>(new Map());
  const [error, setError] = useState<{ message: string; detail?: string } | null>(null);
  const [placeholdersOpen, setPlaceholdersOpen] = useState(false);
  const [adding, setAdding] = useState(false);
  const [editingMeta, setEditingMeta] = useState<ExportTemplate | null>(null);
  const [openWord, setOpenWord] = useState<string | null>(null);
  const { confirmDelete, dialog } = useConfirmDelete(t);

  useEffect(() => {
    loadExportFiles()
      .then(setFiles)
      .catch(() => setFiles(new Map()));
  }, []);

  const setExports = (next: ExportTemplate[]) => ws.change({ ...template, exports: next });
  // The tags of the template's own fields: known in its Word files, besides the app's.
  const ownTags = new Set(templateFields(template).flatMap((f) => (f.tag && !f.block && !f.target ? [f.tag] : [])));

  /**
   * A Word file checked and stored under a new id; the export made of it, added, or put in the
   * place of `replacing` (a new file is a new id: a protocol's copy keeps the file it took).
   */
  async function wordExport(fileName: string, data: ArrayBuffer, name: ExportTemplate["name"]): Promise<ExportTemplate | null> {
    const invalid = invalidTemplateMessage(inspectDocx(data, ownTags), t);
    if (invalid) {
      setError({ message: invalid, detail: fileName });
      return null;
    }
    const id = generateId();
    try {
      await storeExportFiles(new Map([[id, data]]), new Map([[id, fileName]]));
    } catch {
      setError({ message: t("sd.ptpl.storageError") });
      return null;
    }
    setFiles((m) => new Map(m).set(id, data));
    return { id, format: "docx", name, fileName, size: data.byteLength };
  }

  /** The export a format starts with, written from what the template holds (`export-starters.ts`). */
  async function starter(kind: StarterKind): Promise<ExportTemplate | null> {
    const id = generateId();
    const name = { [lang]: t(`sd.ptpl.newExport.${kind}`) };
    if (kind === "word") {
      const { buildTemplateWordStarter } = await import("@/lib/study-designer/template-starter");
      return wordExport(`${fileSlug(localizedText(template.name, locale)) || "template"}.docx`, await buildTemplateWordStarter(template, t, locale), name);
    }
    if (kind === "md") return { id, format: "md", name, source: starterMarkdown(template, t, locale) };
    return { id, format: "html", name, ...starterHtml(template, t, locale), outputs: [kind] };
  }

  /** The export added from the dialog: its format written from the template, or a Word file picked. */
  async function add({ name, description, kind }: { name: string; description: string; kind: ExportKind }) {
    const texts = { name: { [lang]: name }, description: description ? { [lang]: description } : undefined };
    if (kind === "word-file") {
      const [file] = await pickFiles({ accept: DOCX_ACCEPT });
      if (!file) return;
      const e = await wordExport(file.name, await file.arrayBuffer(), texts.name);
      if (e) setExports([...exports, { ...e, description: texts.description }]);
      return;
    }
    const e = await starter(kind);
    if (!e) return;
    setExports([...exports, { ...e, ...texts }]);
    if (e.format !== "docx") ws.editExport(e.id);
  }

  /** An app document of before, in its place as an export of its format, written from the template, to adapt. */
  async function customize(builtin: ExportTemplate) {
    const kind: StarterKind = builtin.builtin === "report-pdf" ? "pdf" : builtin.builtin === "report-html" ? "html" : builtin.builtin === "word" ? "word" : "md";
    const e = await starter(kind);
    if (e) setExports(exports.map((x) => (x.id === builtin.id ? e : x)));
  }

  /** A Word export's file replaced by one picked (laid out in Word, put back). */
  async function replaceWord(e: ExportTemplate) {
    const [file] = await pickFiles({ accept: DOCX_ACCEPT });
    if (!file) return;
    const next = await wordExport(file.name, await file.arrayBuffer(), e.name);
    if (!next) return;
    setExports(exports.map((x) => (x.id === e.id ? { ...next, description: e.description } : x)));
    // The file is a new one, under a new id: its dialog stays open on it.
    setOpenWord((id) => (id === e.id ? next.id : id));
  }

  function saveMeta(e: ExportTemplate, name: string, description: string) {
    const next = { ...(e.description ?? {}), [lang]: description };
    setExports(exports.map((x) => (x.id === e.id ? { ...x, name: { ...x.name, [lang]: name }, description: Object.values(next).some((v) => v?.trim()) ? next : undefined } : x)));
  }

  /** What a line under the export's name says: the app's document, the Word file, what an HTML one is offered as. */
  const subtitle = (e: ExportTemplate, bytes: ArrayBuffer | undefined) => {
    if (e.builtin) return t("sd.ptpl.builtinExport");
    if (e.format === "docx") return [e.fileName, e.size !== undefined ? formatFileSize(e.size, locale) : ""].filter(Boolean).join(" · ");
    if (e.format === "html") return htmlOutputs(e).map((o) => t(`sd.ptpl.output.${o}`)).join(" · ");
    return t("sd.ptpl.format.md");
  };

  const hue = (e: ExportTemplate) =>
    e.format === "docx" ? "bg-blue-500/10 text-blue-600 dark:text-blue-400" : e.builtin === "report-pdf" || (e.format === "html" && htmlOutputs(e).join() === "pdf") ? "bg-red-500/10 text-red-600 dark:text-red-400" : e.format === "html" ? "bg-violet-500/10 text-violet-600 dark:text-violet-400" : "bg-slate-500/10 text-slate-600 dark:text-slate-400";
  const word = openWord ? exports.find((e) => e.id === openWord) ?? null : null;
  const wordBytes = word ? files.get(word.id) : undefined;

  /** A row opens its export: a text one in its editor, a Word one in its dialog, an app document of before in its settings. */
  const openExport = (e: ExportTemplate) => {
    if ((e.format === "html" || e.format === "md") && !e.builtin) ws.editExport(e.id);
    else if (e.format === "docx" && !e.builtin) setOpenWord(e.id);
    else setEditingMeta(e);
  };

  return (
    <section aria-label={t("sd.ptpl.tab.exports")} className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto pb-1.5">
      <div className="flex shrink-0 flex-wrap items-start justify-between gap-3">
        <p className="min-w-0 flex-1 text-sm text-muted-foreground">{t("sd.ptpl.exportsIntro")}</p>
        <div className="flex shrink-0 gap-2">
          <Button variant="outline" size="sm" className="gap-1" onClick={() => setPlaceholdersOpen(true)}>
            <Braces size={14} />
            {t("sd.export.templatePlaceholders")}
          </Button>
          {editable && (
            <Button size="sm" className="shrink-0 gap-1" onClick={() => setAdding(true)}>
              <Plus size={14} />
              {t("sd.ptpl.addExport")}
            </Button>
          )}
        </div>
      </div>

      <ul className="space-y-2" aria-label={t("sd.ptpl.tab.exports")}>
        {exports.length === 0 && <li className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">{t("sd.ptpl.noExport")}</li>}
        {exports.map((e) => {
          const Icon = e.builtin === "report-pdf" || (e.format === "html" && htmlOutputs(e).join() === "pdf") ? Printer : FORMAT_ICON[e.format];
          const bytes = e.format === "docx" && !e.builtin ? files.get(e.id) : undefined;
          const text = (e.format === "html" || e.format === "md") && !e.builtin;
          const name = localizedText(e.name, locale);
          const description = localizedText(e.description, locale);
          return (
            <li key={e.id}>
              <div
                role="button"
                tabIndex={0}
                data-testid="template-export"
                aria-label={name}
                onClick={() => openExport(e)}
                onKeyDown={(ev) => {
                  if (ev.target !== ev.currentTarget) return;
                  if (ev.key === "Enter" || ev.key === " ") {
                    ev.preventDefault();
                    openExport(e);
                  }
                }}
                className="flex cursor-pointer items-center gap-3 rounded-xl border bg-card p-4 shadow-sm transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-lg", hue(e))}>
                  <Icon size={18} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-foreground">{name}</p>
                  <p className="flex items-center gap-1 text-xs text-muted-foreground">
                    {e.builtin && <Lock size={10} className="shrink-0" />}
                    <span className="truncate">{[subtitle(e, bytes), description].filter(Boolean).join(" · ")}</span>
                    {e.format === "docx" && !e.builtin && !bytes && <span className="text-destructive"> · {t("sd.ptpl.fileMissing")}</span>}
                  </p>
                </div>
                {e.builtin && editable && (
                  <Button variant="outline" size="sm" className="gap-1" title={t("sd.ptpl.customizeHint")} onClick={(ev) => { ev.stopPropagation(); void customize(e); }}>
                    <Wand2 size={14} />
                    {t("sd.ptpl.customize")}
                  </Button>
                )}
                {editable && (
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" size="icon-sm" className="text-muted-foreground" aria-label={t("sd.ptpl.exportActions").replace("{name}", name)} onClick={(ev) => ev.stopPropagation()} onKeyDown={(ev) => ev.stopPropagation()}>
                        <MoreHorizontal size={14} />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" onClick={(ev) => ev.stopPropagation()}>
                      <DropdownMenuItem className="cursor-pointer" onClick={() => setEditingMeta(e)}>
                        <Pencil size={14} />
                        {t("sd.ptpl.edit")}
                      </DropdownMenuItem>
                      {text && (
                        <DropdownMenuItem className="cursor-pointer" onClick={() => ws.editExport(e.id)}>
                          <Code2 size={14} />
                          {t("sd.ptpl.editSource")}
                        </DropdownMenuItem>
                      )}
                      {e.format === "docx" && !e.builtin && (
                        <DropdownMenuItem className="cursor-pointer" onClick={() => void replaceWord(e)}>
                          <Upload size={14} />
                          {t("sd.ptpl.replaceFile")}
                        </DropdownMenuItem>
                      )}
                      {bytes && (
                        <DropdownMenuItem className="cursor-pointer" onClick={() => downloadBlob(new Blob([bytes], { type: DOCX_MIME }), e.fileName ?? "template.docx")}>
                          <Download size={14} />
                          {t("sd.ptpl.download")}
                        </DropdownMenuItem>
                      )}
                      <DropdownMenuSeparator />
                      <DropdownMenuItem variant="destructive" className="cursor-pointer" onClick={() => confirmDelete(name, () => setExports(exports.filter((x) => x.id !== e.id)))}>
                        <Trash2 size={14} />
                        {t("sd.ptpl.removeExport").replace("{name}", name)}
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                )}
              </div>
            </li>
          );
        })}
      </ul>

      <ExportFormDialog open={adding} onOpenChange={setAdding} onSave={(v) => void add(v)} />
      <ExportFormDialog open={editingMeta !== null} onOpenChange={(o) => !o && setEditingMeta(null)} editing={editingMeta ?? undefined} onSave={(v) => editingMeta && saveMeta(editingMeta, v.name, v.description)} />
      <WordExportDialog
        exp={word}
        onOpenChange={(o) => !o && setOpenWord(null)}
        inspection={wordBytes ? inspectDocx(wordBytes, ownTags) : null}
        onDownload={() => word && wordBytes && downloadBlob(new Blob([wordBytes], { type: DOCX_MIME }), word.fileName ?? "template.docx")}
        onReplace={() => word && void replaceWord(word)}
      />
      <DialogShell open={placeholdersOpen} onOpenChange={setPlaceholdersOpen} kind="workbench" title={t("sd.export.templatePlaceholders")}>
        <PlaceholderPanel template={template} t={t} locale={locale} className="h-[60vh]" />
      </DialogShell>
      {dialog}
      <ErrorDialog open={error !== null} onClose={() => setError(null)} title={t("sd.ptpl.errorTitle")} message={error?.message ?? ""}>
        {error?.detail && <p className="text-sm">{error.detail}</p>}
      </ErrorDialog>
    </section>
  );
}
