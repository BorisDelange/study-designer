import { useEffect, useRef, useState } from "react";
import { Braces, Code2, Download, FileText, FileType, Globe, MoreHorizontal, Pencil, Plus, Printer, Trash2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { CardGrid } from "@/components/ui/card-grid";
import { TruncatedText } from "@/components/ui/truncated-text";
import { DialogShell } from "@/components/ui/dialog-shell";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { ErrorDialog } from "@/components/ui/error-dialog";
import { cardMenuTriggerClass, cn } from "@/lib/utils";
import { generateId } from "@/lib/study-designer/defaults";
import { downloadBlob } from "@/lib/study-designer/persistence";
import { conditionFields, htmlOutputs, localizedText, templateFields, type ExportCondition, type ExportTemplate } from "@/lib/study-designer/protocol-template";
import { starterHtml, starterMarkdown } from "@/lib/study-designer/export-starters";
import { fileSlug } from "@/lib/study-designer/backup";
import { formatFileSize } from "@/lib/study-designer/template-library";
import { inspectDocx } from "@/lib/study-designer/template-inspect";
import { useConfirmDelete } from "../ui/useConfirmDelete";
import { invalidTemplateMessage } from "../templates/PlaceholderReport";
import { ExportFormDialog, WordExportDialog, type ExportKind } from "./ExportDialogs";
import PlaceholderPanel from "./PlaceholderPanel";
import { pickFiles, DOCX_ACCEPT } from "../templates/pick-files";
import { loadExportFiles, releaseExportFiles, storeExportFiles } from "./template-files";
import { templateLibraryStore } from "@/lib/study-designer/protocol-template-library";
import { useWorkspace } from "./workspace-context";

const DOCX_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

const FORMAT_ICON = { docx: FileText, html: Globe, md: FileType } as const;

type StarterKind = "html" | "pdf" | "word" | "md";

/**
 * A template's exports, the documents its protocols are written out as, as cards, clicked to
 * open: an HTML, PDF or Markdown export in its editor over the page (`ExportEditor`), a Word one
 * in a dialog with the placeholders it uses, its download and its replacement. *Add an export*
 * asks its name, description and format in a dialog; the card's "…" menu edits them, the same way.
 * *Available placeholders* opens the ones they can use in a dialog.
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

  // The workspace as it is now: an action that waited (a file picked) changes the template as
  // it is then, not as it was when the action started.
  const current = useRef(ws);
  current.current = ws;
  const setExports = (update: (list: ExportTemplate[]) => ExportTemplate[]) => {
    const now = current.current;
    now.change({ ...now.template, exports: update(now.template.exports ?? []) });
  };
  /** A Word export gone from the template: its file is freed once no template or protocol holds it. */
  const release = (gone: ExportTemplate) => {
    if (gone.format !== "docx") return;
    void templateLibraryStore.read().then((library) => releaseExportFiles([{ ...current.current.template, exports: [gone], attachments: undefined }], library)).catch((err) => console.error("Could not free a Word file:", err));
  };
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
    // Laid out as the report: on A4 sheets, as it reads.
    return { id, format: "html", name, ...starterHtml(template, t, locale), outputs: [kind], paginate: true };
  }

  /** The export added from the dialog: its format written from the template, or a Word file picked. */
  async function add({ name, description, kind, when }: { name: string; description: string; kind: ExportKind; when: ExportCondition | undefined }) {
    const texts = { name: { [lang]: name }, description: description ? { [lang]: description } : undefined, ...(when ? { when } : {}) };
    if (kind === "word-file") {
      const [file] = await pickFiles({ accept: DOCX_ACCEPT });
      if (!file) return;
      const e = await wordExport(file.name, await file.arrayBuffer(), texts.name);
      if (e) setExports((list) => [...list, { ...e, description: texts.description, ...(when ? { when } : {}) }]);
      return;
    }
    const e = await starter(kind);
    if (!e) return;
    setExports((list) => [...list, { ...e, ...texts }]);
    if (e.format !== "docx") ws.editExport(e.id);
  }

  /** A Word export's file replaced by one picked (laid out in Word, put back). */
  async function replaceWord(e: ExportTemplate) {
    const [file] = await pickFiles({ accept: DOCX_ACCEPT });
    if (!file) return;
    const next = await wordExport(file.name, await file.arrayBuffer(), e.name);
    if (!next) return;
    setExports((list) => list.map((x) => (x.id === e.id ? { ...next, description: e.description } : x)));
    release(e);
    // The file is a new one, under a new id: its dialog stays open on it.
    setOpenWord((id) => (id === e.id ? next.id : id));
  }

  /** A Word export filled with the example study on this template, as a protocol will write it. */
  async function downloadWordPreview(e: ExportTemplate, bytes: ArrayBuffer) {
    try {
      const [{ exportFromTemplate }, { createExampleProtocol }] = await Promise.all([import("@/lib/study-designer/export-template"), import("@/lib/study-designer/example-study")]);
      const blob = await exportFromTemplate({ ...createExampleProtocol(), template }, t, bytes, locale);
      downloadBlob(blob, `${fileSlug(localizedText(e.name, locale)) || "export"}-preview.docx`);
    } catch (err) {
      setError({ message: t("sd.ptpl.errorTitle"), detail: err instanceof Error ? err.message : String(err) });
    }
  }

  function saveMeta(e: ExportTemplate, name: string, description: string, when: ExportCondition | undefined) {
    const next = { ...(e.description ?? {}), [lang]: description };
    setExports((list) =>
      list.map((x) => {
        if (x.id !== e.id) return x;
        const { when: _, ...rest } = x;
        return { ...rest, name: { ...x.name, [lang]: name }, description: Object.values(next).some((v) => v?.trim()) ? next : undefined, ...(when ? { when } : {}) };
      }),
    );
  }

  /** When a protocol is offered it: "If Centres: Single-centre", or nothing (always). */
  const condition = (e: ExportTemplate) => {
    const field = e.when && conditionFields(template).find((f) => f.id === e.when!.field);
    const answers = field ? (field.options ?? []).filter((o) => e.when!.values.includes(o.id)).map((o) => localizedText(o.label, locale)) : [];
    return field && answers.length ? t("sd.ptpl.exportWhenShort").replace("{field}", localizedText(field.label, locale)).replace("{answers}", answers.join(", ")) : "";
  };

  /** What an export is: its format, the Word file, what an HTML one is offered as, and when. */
  const subtitle = (e: ExportTemplate) => {
    const what =
      e.format === "docx"
        ? [e.fileName, e.size !== undefined ? formatFileSize(e.size, locale) : ""].filter(Boolean).join(" · ")
        : e.format === "html"
          ? htmlOutputs(e).map((o) => t(`sd.ptpl.output.${o}`)).join(" · ")
          : t("sd.ptpl.format.md");
    return [what, condition(e)].filter(Boolean).join(" · ");
  };

  const pdfOnly = (e: ExportTemplate) => e.format === "html" && htmlOutputs(e).join() === "pdf";
  const hue = (e: ExportTemplate) =>
    e.format === "docx" ? "bg-blue-500/10 text-blue-600 dark:text-blue-400" : pdfOnly(e) ? "bg-red-500/10 text-red-600 dark:text-red-400" : e.format === "html" ? "bg-orange-500/10 text-orange-600 dark:text-orange-400" : "bg-slate-500/10 text-slate-600 dark:text-slate-400";
  const word = openWord ? exports.find((e) => e.id === openWord) ?? null : null;
  const wordBytes = word ? files.get(word.id) : undefined;

  /** A card opens its export: a text one in its editor, a Word one in its dialog. */
  function openExport(e: ExportTemplate, code = false) {
    if (e.format === "docx") setOpenWord(e.id);
    else if (code || e.format === "html" || e.format === "md") ws.editExport(e.id);
  }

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

      {exports.length === 0 ? (
        <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">{t("sd.ptpl.noExport")}</p>
      ) : (
        <CardGrid aria-label={t("sd.ptpl.tab.exports")}>
          {exports.map((e) => {
            const Icon = pdfOnly(e) ? Printer : FORMAT_ICON[e.format];
            const bytes = e.format === "docx" ? files.get(e.id) : undefined;
            const name = localizedText(e.name, locale);
            const description = localizedText(e.description, locale);
            return (
              <Card
                key={e.id}
                role="button"
                tabIndex={0}
                data-testid="template-export"
                aria-label={name}
                onClick={() => void openExport(e)}
                onKeyDown={(ev) => {
                  if (ev.target !== ev.currentTarget) return;
                  if (ev.key === "Enter" || ev.key === " ") {
                    ev.preventDefault();
                    void openExport(e);
                  }
                }}
                className="relative flex cursor-pointer flex-col gap-0 py-0 transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <div className="flex flex-1 flex-col px-4 py-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className={cn("flex size-10 shrink-0 items-center justify-center rounded-lg", hue(e))}>
                        <Icon size={20} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <TruncatedText text={name} className="text-sm font-medium text-card-foreground" />
                        <p className="truncate text-xs text-muted-foreground">{subtitle(e)}</p>
                      </div>
                    </div>
                    {editable && (
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon-sm" className={cardMenuTriggerClass} aria-label={t("sd.ptpl.exportActions").replace("{name}", name)} onClick={(ev) => ev.stopPropagation()} onKeyDown={(ev) => ev.stopPropagation()}>
                            <MoreHorizontal size={14} />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" onClick={(ev) => ev.stopPropagation()}>
                          <DropdownMenuItem className="cursor-pointer" onClick={() => setEditingMeta(e)}>
                            <Pencil size={14} />
                            {t("sd.ptpl.edit")}
                          </DropdownMenuItem>
                          {e.format !== "docx" && (
                            <DropdownMenuItem className="cursor-pointer" onClick={() => void openExport(e, true)}>
                              <Code2 size={14} />
                              {t("sd.ptpl.editSource")}
                            </DropdownMenuItem>
                          )}
                          {e.format === "docx" && (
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
                          <DropdownMenuItem variant="destructive" className="cursor-pointer" onClick={() =>
                              confirmDelete(name, () => {
                                setExports((list) => list.filter((x) => x.id !== e.id));
                                release(e);
                              })
                            }>
                            <Trash2 size={14} />
                            {t("sd.ptpl.removeExport").replace("{name}", name)}
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    )}
                  </div>
                  {description && <p className="mt-3 line-clamp-2 text-xs text-muted-foreground">{description}</p>}
                  {e.format === "docx" && !bytes && <p className="mt-auto pt-2 text-xs text-destructive">{t("sd.ptpl.fileMissing")}</p>}
                </div>
              </Card>
            );
          })}
        </CardGrid>
      )}

      <ExportFormDialog open={adding} onOpenChange={setAdding} onSave={(v) => void add(v)} />
      <ExportFormDialog open={editingMeta !== null} onOpenChange={(o) => !o && setEditingMeta(null)} editing={editingMeta ?? undefined} onSave={(v) => editingMeta && saveMeta(editingMeta, v.name, v.description, v.when)} />
      <WordExportDialog
        exp={word}
        onOpenChange={(o) => !o && setOpenWord(null)}
        inspection={wordBytes ? inspectDocx(wordBytes, ownTags) : null}
        onDownload={() => word && wordBytes && downloadBlob(new Blob([wordBytes], { type: DOCX_MIME }), word.fileName ?? "template.docx")}
        onDownloadPreview={() => word && wordBytes && void downloadWordPreview(word, wordBytes)}
        onReplace={() => word && void replaceWord(word)}
      />
      <DialogShell open={placeholdersOpen} onOpenChange={setPlaceholdersOpen} kind="workbench" title={t("sd.export.templatePlaceholders")}>
        <PlaceholderPanel template={template} t={t} locale={locale} className="h-full" />
      </DialogShell>
      {dialog}
      <ErrorDialog open={error !== null} onClose={() => setError(null)} title={t("sd.ptpl.errorTitle")} message={error?.message ?? ""}>
        {error?.detail && <p className="text-sm">{error.detail}</p>}
      </ErrorDialog>
    </section>
  );
}
