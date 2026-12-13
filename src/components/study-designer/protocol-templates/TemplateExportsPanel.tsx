import { useEffect, useState } from "react";
import { ChevronDown, Code2, Download, FileText, FileType, Globe, Lock, Plus, Printer, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { ErrorDialog } from "@/components/ui/error-dialog";
import { cn } from "@/lib/utils";
import { generateId } from "@/lib/study-designer/defaults";
import { downloadBlob } from "@/lib/study-designer/persistence";
import { BUILTIN_EXPORTS, htmlOutputs, localizedText, type ExportTemplate } from "@/lib/study-designer/protocol-template";
import { formatFileSize } from "@/lib/study-designer/template-library";
import { inspectDocx } from "@/lib/study-designer/template-inspect";
import { STARTER_HTML, STARTER_HTML_STYLE, STARTER_MARKDOWN } from "@/lib/study-designer/export-render";
import { useConfirmDelete } from "../ui/useConfirmDelete";
import PlaceholderReport, { invalidTemplateMessage } from "../templates/PlaceholderReport";
import PlaceholderPanel from "./PlaceholderPanel";
import { pickFiles, DOCX_ACCEPT } from "../templates/pick-files";
import { loadExportFiles, storeExportFiles } from "./template-files";
import { useWorkspace } from "./workspace-context";

const DOCX_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

const FORMAT_ICON = { docx: FileText, html: Globe, md: FileType } as const;

/**
 * A template's exports, the whole width: at the left the documents its protocols are written out
 * as, at the right the placeholders they can use, one column scrolling on its own. The app's own
 * documents (the PDF report, the HTML report, Word, Markdown) are kept or left out each on its
 * own; a Word file with placeholders is added, downloaded, removed; an HTML or Markdown export is
 * a text with the same placeholders, opened in its editor over the page (`ExportEditor`).
 */
export default function TemplateExportsPanel() {
  const ws = useWorkspace();
  const { template, t, locale, lang } = ws;
  const exports = template.exports ?? [];
  const editable = true;
  const [files, setFiles] = useState<Map<string, ArrayBuffer>>(new Map());
  const [error, setError] = useState<{ message: string; detail?: string } | null>(null);
  const { confirmDelete, dialog } = useConfirmDelete(t);

  useEffect(() => {
    loadExportFiles()
      .then(setFiles)
      .catch(() => setFiles(new Map()));
  }, []);

  const setExports = (next: ExportTemplate[]) => ws.change({ ...template, exports: next });
  const missingBuiltins = BUILTIN_EXPORTS.filter((b) => !exports.some((e) => e.builtin === b.builtin));

  /** A Word file into the template's exports: checked, stored under a new export id. */
  async function addWordFile(fileName: string, data: ArrayBuffer) {
    const inspection = inspectDocx(data);
    const invalid = invalidTemplateMessage(inspection, t);
    if (invalid) {
      setError({ message: invalid, detail: fileName });
      return;
    }
    const id = generateId();
    try {
      await storeExportFiles(new Map([[id, data]]), new Map([[id, fileName]]));
    } catch {
      setError({ message: t("sd.ptpl.storageError") });
      return;
    }
    setFiles((m) => new Map(m).set(id, data));
    setExports([...exports, { id, format: "docx", name: { [lang]: fileName.replace(/\.docx$/i, "") }, fileName, size: data.byteLength }]);
  }

  async function addStarterWord() {
    const { buildStarterTemplate } = await import("@/lib/study-designer/template-starter");
    const data = await buildStarterTemplate(t);
    await addWordFile(`${t("sd.templates.starterName")}.docx`, data);
  }

  async function addWord() {
    const [file] = await pickFiles({ accept: DOCX_ACCEPT });
    if (!file) return;
    await addWordFile(file.name, await file.arrayBuffer());
  }

  function addText(format: "html" | "md") {
    const id = generateId();
    const name = { [lang]: t(format === "html" ? "sd.ptpl.newHtmlExport" : "sd.ptpl.newMdExport") };
    setExports([...exports, format === "html" ? { id, format, name, source: STARTER_HTML, style: STARTER_HTML_STYLE } : { id, format, name, source: STARTER_MARKDOWN }]);
    ws.editExport(id);
  }

  /** What a line under the export's name says: the app's document, the Word file, what an HTML one is offered as. */
  const subtitle = (e: ExportTemplate, bytes: ArrayBuffer | undefined) => {
    if (e.builtin) return t("sd.ptpl.builtinExport");
    if (e.format === "docx") return [e.fileName, e.size !== undefined ? formatFileSize(e.size, locale) : ""].filter(Boolean).join(" · ");
    if (e.format === "html") return htmlOutputs(e).map((o) => t(`sd.ptpl.output.${o}`)).join(" · ");
    return t("sd.ptpl.format.md");
  };

  return (
    <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 pb-1.5 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <section aria-label={t("sd.ptpl.tab.exports")} className="flex min-h-0 flex-col gap-3">
        <div className="flex shrink-0 items-start justify-between gap-3">
          <p className="text-sm text-muted-foreground">{t("sd.ptpl.exportsIntro")}</p>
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
                <DropdownMenuItem onClick={() => addText("html")}>
                  <Globe size={14} />
                  {t("sd.ptpl.addHtml")}
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => addText("md")}>
                  <FileType size={14} />
                  {t("sd.ptpl.addMd")}
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => void addWord()}>
                  <FileText size={14} />
                  {t("sd.ptpl.addWord")}
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => void addStarterWord()} className="items-start">
                  <FileText size={14} className="mt-0.5" />
                  <span>
                    {t("sd.ptpl.addStarterWord")}
                    <span className="block text-xs text-muted-foreground">{t("sd.ptpl.addStarterWordDesc")}</span>
                  </span>
                </DropdownMenuItem>
                {missingBuiltins.length > 0 && (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuLabel className="text-xs text-muted-foreground">{t("sd.ptpl.builtinExports")}</DropdownMenuLabel>
                    {missingBuiltins.map((b) => (
                      <DropdownMenuItem key={b.id} onClick={() => setExports([...exports, b])}>
                        {b.builtin === "report-pdf" ? <Printer size={14} /> : <Lock size={14} />}
                        {localizedText(b.name, locale)}
                      </DropdownMenuItem>
                    ))}
                  </>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
        <ul className="min-h-0 flex-1 space-y-2 overflow-y-auto" aria-label={t("sd.ptpl.tab.exports")}>
          {exports.length === 0 && <li className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">{t("sd.ptpl.noExport")}</li>}
          {exports.map((e) => {
            const Icon = e.builtin === "report-pdf" ? Printer : FORMAT_ICON[e.format];
            const bytes = e.format === "docx" && !e.builtin ? files.get(e.id) : undefined;
            const text = (e.format === "html" || e.format === "md") && !e.builtin;
            const name = localizedText(e.name, locale);
            return (
              <li key={e.id} className="rounded-xl border bg-card shadow-sm">
                <div className="flex items-center gap-3 p-4">
                  <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-lg", e.format === "docx" ? "bg-blue-500/10 text-blue-600" : e.builtin === "report-pdf" ? "bg-red-500/10 text-red-600" : e.format === "html" ? "bg-violet-500/10 text-violet-600" : "bg-slate-500/10 text-slate-600")}>
                    <Icon size={18} />
                  </span>
                  <div className="min-w-0 flex-1">
                    {text ? (
                      <button type="button" onClick={() => ws.editExport(e.id)} className="block max-w-full truncate text-left text-sm font-medium text-foreground hover:underline">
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
                  {text && (
                    <Button variant="outline" size="sm" className="gap-1" onClick={() => ws.editExport(e.id)}>
                      <Code2 size={14} />
                      {t("sd.ptpl.editSource")}
                    </Button>
                  )}
                  {bytes && (
                    <Button variant="ghost" size="icon-sm" aria-label={t("sd.ptpl.download")} title={t("sd.ptpl.download")} onClick={() => downloadBlob(new Blob([bytes], { type: DOCX_MIME }), e.fileName ?? "template.docx")}>
                      <Download size={14} />
                    </Button>
                  )}
                  {editable && (
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      className="text-muted-foreground hover:text-destructive"
                      aria-label={t("sd.ptpl.removeExport").replace("{name}", name)}
                      onClick={() => confirmDelete(name, () => setExports(exports.filter((x) => x.id !== e.id)))}
                    >
                      <Trash2 size={14} />
                    </Button>
                  )}
                  {e.builtin && <Badge variant="secondary">{t("sd.ptpl.builtIn")}</Badge>}
                </div>
                {bytes && <PlaceholderReport inspection={inspectDocx(bytes)} t={t} className="mx-4 mb-4" />}
              </li>
            );
          })}
        </ul>
      </section>
      <aside className="flex min-h-[24rem] flex-col overflow-hidden rounded-xl border bg-card shadow-sm lg:min-h-0">
        <h3 className="shrink-0 border-b px-3 py-2.5 text-sm font-semibold text-foreground">{t("sd.export.templatePlaceholders")}</h3>
        <PlaceholderPanel template={template} t={t} locale={locale} className="min-h-0 flex-1" />
      </aside>
      {dialog}
      <ErrorDialog open={error !== null} onClose={() => setError(null)} title={t("sd.ptpl.errorTitle")} message={error?.message ?? ""}>
        {error?.detail && <p className="text-sm">{error.detail}</p>}
      </ErrorDialog>
    </div>
  );
}
