import { useEffect, useState } from "react";
import { Braces, ChevronDown, Code2, Download, FileText, FileType, Globe, Lock, MoreHorizontal, Plus, Printer, Trash2, Upload, Wand2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { CardGrid } from "@/components/ui/card-grid";
import { DialogShell } from "@/components/ui/dialog-shell";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { ErrorDialog } from "@/components/ui/error-dialog";
import { cardMenuTriggerClass, cn } from "@/lib/utils";
import { generateId } from "@/lib/study-designer/defaults";
import { downloadBlob } from "@/lib/study-designer/persistence";
import { htmlOutputs, localizedText, templateFields, type ExportTemplate } from "@/lib/study-designer/protocol-template";
import { starterHtml, starterMarkdown } from "@/lib/study-designer/export-starters";
import { fileSlug } from "@/lib/study-designer/backup";
import { formatFileSize } from "@/lib/study-designer/template-library";
import { inspectDocx } from "@/lib/study-designer/template-inspect";
import { useConfirmDelete } from "../ui/useConfirmDelete";
import { PlaceholdersUsedButton, invalidTemplateMessage } from "../templates/PlaceholderReport";
import PlaceholderPanel from "./PlaceholderPanel";
import { pickFiles, DOCX_ACCEPT } from "../templates/pick-files";
import { loadExportFiles, storeExportFiles } from "./template-files";
import { useWorkspace } from "./workspace-context";

const DOCX_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

const FORMAT_ICON = { docx: FileText, html: Globe, md: FileType } as const;

type StarterKind = "html" | "pdf" | "word" | "md";
const STARTERS: { kind: StarterKind; icon: typeof Globe }[] = [
  { kind: "html", icon: Globe },
  { kind: "pdf", icon: Printer },
  { kind: "word", icon: FileText },
  { kind: "md", icon: FileType },
];

/**
 * A template's exports, the documents its protocols are written out as, as cards (the app's other
 * lists). *Placeholders* opens the ones they can use in a dialog; *Add an export* writes one from
 * the template's pages. A Word file with placeholders is added, downloaded, replaced, removed; an
 * HTML or Markdown export is a text with the same placeholders, opened in its editor over the page
 * (`ExportEditor`). An app document of before is customized into one of these.
 */
export default function TemplateExportsPanel() {
  const ws = useWorkspace();
  const { template, t, locale, lang } = ws;
  const exports = template.exports ?? [];
  const editable = true;
  const [files, setFiles] = useState<Map<string, ArrayBuffer>>(new Map());
  const [error, setError] = useState<{ message: string; detail?: string } | null>(null);
  const [placeholdersOpen, setPlaceholdersOpen] = useState(false);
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

  async function add(kind: StarterKind) {
    const e = await starter(kind);
    if (!e) return;
    setExports([...exports, e]);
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
    if (next) setExports(exports.map((x) => (x.id === e.id ? { ...next, description: e.description } : x)));
  }

  async function addWord() {
    const [file] = await pickFiles({ accept: DOCX_ACCEPT });
    if (!file) return;
    const e = await wordExport(file.name, await file.arrayBuffer(), { [lang]: file.name.replace(/\.docx$/i, "") });
    if (e) setExports([...exports, e]);
  }

  /** What a line under the export's name says: the app's document, the Word file, what an HTML one is offered as. */
  const subtitle = (e: ExportTemplate, bytes: ArrayBuffer | undefined) => {
    if (e.builtin) return t("sd.ptpl.builtinExport");
    if (e.format === "docx") return [e.fileName, e.size !== undefined ? formatFileSize(e.size, locale) : ""].filter(Boolean).join(" · ");
    if (e.format === "html") return htmlOutputs(e).map((o) => t(`sd.ptpl.output.${o}`)).join(" · ");
    return t("sd.ptpl.format.md");
  };

  const hue = (e: ExportTemplate) =>
    e.format === "docx" ? "bg-blue-500/10 text-blue-600 dark:text-blue-400" : e.builtin === "report-pdf" ? "bg-red-500/10 text-red-600 dark:text-red-400" : e.format === "html" ? "bg-violet-500/10 text-violet-600 dark:text-violet-400" : "bg-slate-500/10 text-slate-600 dark:text-slate-400";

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
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button size="sm" className="shrink-0 gap-1">
                  <Plus size={14} />
                  {t("sd.ptpl.addExport")}
                  <ChevronDown size={14} />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-80">
                {STARTERS.map(({ kind, icon: Icon }) => (
                  <DropdownMenuItem key={kind} onClick={() => void add(kind)} className="cursor-pointer items-start">
                    <Icon size={14} className="mt-0.5" />
                    <span>
                      {t(`sd.ptpl.addExport.${kind}`)}
                      <span className="block text-xs text-muted-foreground">{t(`sd.ptpl.addExport.${kind}Desc`)}</span>
                    </span>
                  </DropdownMenuItem>
                ))}
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => void addWord()} className="cursor-pointer">
                  <Upload size={14} />
                  {t("sd.ptpl.addWord")}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      </div>

      {exports.length === 0 ? (
        <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">{t("sd.ptpl.noExport")}</p>
      ) : (
        <CardGrid aria-label={t("sd.ptpl.tab.exports")} role="list">
          {exports.map((e) => {
            const Icon = e.builtin === "report-pdf" ? Printer : FORMAT_ICON[e.format];
            const bytes = e.format === "docx" && !e.builtin ? files.get(e.id) : undefined;
            const text = (e.format === "html" || e.format === "md") && !e.builtin;
            const name = localizedText(e.name, locale);
            const description = localizedText(e.description, locale);
            const open = text ? () => ws.editExport(e.id) : undefined;
            return (
              <Card
                key={e.id}
                role="listitem"
                data-testid="template-export-card"
                onClick={open}
                className={cn("relative flex min-h-36 flex-col gap-0 py-0", open && "cursor-pointer transition-colors hover:bg-accent")}
              >
                <div className="flex flex-1 flex-col gap-3 px-4 py-4">
                  <div className="flex items-start gap-2.5">
                    <span className={cn("flex size-10 shrink-0 items-center justify-center rounded-lg", hue(e))}>
                      <Icon size={20} />
                    </span>
                    <div className="min-w-0 flex-1">
                      {text ? (
                        <button type="button" onClick={(ev) => { ev.stopPropagation(); ws.editExport(e.id); }} className="block max-w-full truncate text-left text-sm font-medium text-foreground">
                          {name}
                        </button>
                      ) : e.format === "docx" && !e.builtin && editable ? (
                        // A Word file is named here; a text export, in its editor.
                        <input
                          value={e.name[lang] ?? ""}
                          placeholder={name}
                          onChange={(ev) => setExports(exports.map((x) => (x.id === e.id ? { ...x, name: { ...x.name, [lang]: ev.target.value } } : x)))}
                          aria-label={t("sd.ptpl.exportName")}
                          className="-ml-1 w-full rounded border border-transparent bg-transparent px-1 text-sm font-medium text-foreground hover:border-input focus:border-input focus:outline-none"
                        />
                      ) : (
                        <p className="truncate text-sm font-medium text-foreground">{name}</p>
                      )}
                      <p className="flex items-center gap-1 text-xs text-muted-foreground">
                        {e.builtin && <Lock size={10} className="shrink-0" />}
                        <span className="truncate">{subtitle(e, bytes)}</span>
                        {e.format === "docx" && !e.builtin && !bytes && <span className="text-destructive"> · {t("sd.ptpl.fileMissing")}</span>}
                      </p>
                    </div>
                    {editable && (
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon-sm" className={cardMenuTriggerClass} aria-label={t("sd.ptpl.exportActions").replace("{name}", name)} onClick={(ev) => ev.stopPropagation()}>
                            <MoreHorizontal size={14} />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" onClick={(ev) => ev.stopPropagation()}>
                          {text && (
                            <DropdownMenuItem onClick={() => ws.editExport(e.id)}>
                              <Code2 size={14} />
                              {t("sd.ptpl.editSource")}
                            </DropdownMenuItem>
                          )}
                          {e.builtin && (
                            <DropdownMenuItem onClick={() => void customize(e)} title={t("sd.ptpl.customizeHint")}>
                              <Wand2 size={14} />
                              {t("sd.ptpl.customize")}
                            </DropdownMenuItem>
                          )}
                          {e.format === "docx" && !e.builtin && (
                            <DropdownMenuItem onClick={() => void replaceWord(e)}>
                              <Upload size={14} />
                              {t("sd.ptpl.replaceFile")}
                            </DropdownMenuItem>
                          )}
                          {bytes && (
                            <DropdownMenuItem onClick={() => downloadBlob(new Blob([bytes], { type: DOCX_MIME }), e.fileName ?? "template.docx")}>
                              <Download size={14} />
                              {t("sd.ptpl.download")}
                            </DropdownMenuItem>
                          )}
                          <DropdownMenuSeparator />
                          <DropdownMenuItem
                            variant="destructive"
                            onClick={() => confirmDelete(name, () => setExports(exports.filter((x) => x.id !== e.id)))}
                          >
                            <Trash2 size={14} />
                            {t("sd.ptpl.removeExport").replace("{name}", name)}
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    )}
                  </div>
                  {description && <p className="line-clamp-2 text-xs text-muted-foreground">{description}</p>}
                  <div className="mt-auto">
                    {bytes && <PlaceholdersUsedButton inspection={inspectDocx(bytes, ownTags)} t={t} title={name} />}
                    {e.builtin && editable && (
                      <Button variant="outline" size="xs" className="gap-1" title={t("sd.ptpl.customizeHint")} onClick={() => void customize(e)}>
                        <Wand2 size={12} />
                        {t("sd.ptpl.customize")}
                      </Button>
                    )}
                  </div>
                </div>
              </Card>
            );
          })}
        </CardGrid>
      )}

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
