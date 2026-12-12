import { useEffect, useState } from "react";
import { ChevronDown, Code2, Download, FileText, FileType, Globe, Plus, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { ErrorDialog } from "@/components/ui/error-dialog";
import { cn } from "@/lib/utils";
import { generateId } from "@/lib/study-designer/defaults";
import { downloadBlob } from "@/lib/study-designer/persistence";
import { BUILTIN_EXPORTS, localizedText, type ExportTemplate } from "@/lib/study-designer/protocol-template";
import { formatFileSize } from "@/lib/study-designer/template-library";
import { inspectDocx } from "@/lib/study-designer/template-inspect";
import { STARTER_HTML, STARTER_HTML_STYLE, STARTER_MARKDOWN } from "@/lib/study-designer/export-render";
import { CodeEditor } from "../ui/CodeEditor";
import { useConfirmDelete } from "../ui/useConfirmDelete";
import PlaceholderReport, { invalidTemplateMessage } from "../templates/PlaceholderReport";
import PlaceholderGuide from "../templates/PlaceholderGuide";
import { pickFiles, DOCX_ACCEPT } from "../templates/pick-files";
import { loadExportFiles, storeExportFiles } from "./template-files";
import { useWorkspace } from "./workspace-context";

const DOCX_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

const FORMAT_ICON = { docx: FileText, html: Globe, md: FileType } as const;

/**
 * A template's exports: the documents its protocols are written out as. The app's own (report,
 * Word, Markdown) can be left out; a Word file with placeholders is added, downloaded,
 * removed; an HTML or Markdown export is a text with the same placeholders, edited here.
 */
export default function TemplateExportsPanel() {
  const ws = useWorkspace();
  const { template, t, locale, lang } = ws;
  const exports = template.exports ?? [];
  const editable = !ws.readOnly;
  const [files, setFiles] = useState<Map<string, ArrayBuffer>>(new Map());
  const [error, setError] = useState<{ message: string; detail?: string } | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const { confirmDelete, dialog } = useConfirmDelete(t);

  useEffect(() => {
    loadExportFiles()
      .then(setFiles)
      .catch(() => setFiles(new Map()));
  }, []);

  const setExports = (next: ExportTemplate[]) => ws.change({ ...template, exports: next });
  const update = (id: string, changes: Partial<ExportTemplate>) => setExports(exports.map((e) => (e.id === id ? { ...e, ...changes } : e)));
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
    setOpen(id);
  }

  return (
    <div className="max-w-4xl space-y-4">
      <p className="text-sm text-muted-foreground">{t("sd.ptpl.exportsIntro")}</p>
      <ul className="space-y-2" aria-label={t("sd.ptpl.tab.exports")}>
        {exports.map((e) => {
          const Icon = FORMAT_ICON[e.format];
          const bytes = e.format === "docx" && !e.builtin ? files.get(e.id) : undefined;
          const isOpen = open === e.id;
          return (
            <li key={e.id} className="rounded-xl border bg-card shadow-sm">
              <div className="flex items-center gap-3 p-4">
                <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-lg", e.format === "docx" ? "bg-blue-500/10 text-blue-600" : e.format === "html" ? "bg-violet-500/10 text-violet-600" : "bg-slate-500/10 text-slate-600")}>
                  <Icon size={18} />
                </span>
                <div className="min-w-0 flex-1">
                  {editable && !e.builtin ? (
                    <input
                      value={e.name[lang] ?? ""}
                      placeholder={localizedText(e.name, locale)}
                      onChange={(ev) => update(e.id, { name: { ...e.name, [lang]: ev.target.value } })}
                      aria-label={t("sd.ptpl.exportName")}
                      className="w-full rounded border border-transparent bg-transparent px-1 text-sm font-medium text-foreground hover:border-input focus:border-input focus:outline-none"
                    />
                  ) : (
                    <p className="px-1 text-sm font-medium text-foreground">{localizedText(e.name, locale)}</p>
                  )}
                  <p className="px-1 text-xs text-muted-foreground">
                    {e.builtin ? t("sd.ptpl.builtinExport") : e.format === "docx" ? [e.fileName, e.size !== undefined ? formatFileSize(e.size, locale) : ""].filter(Boolean).join(" · ") : t(`sd.ptpl.format.${e.format}`)}
                    {e.format === "docx" && !e.builtin && !bytes && <span className="text-destructive"> · {t("sd.ptpl.fileMissing")}</span>}
                  </p>
                </div>
                {e.builtin && <Badge variant="secondary">{t("sd.ptpl.builtIn")}</Badge>}
                {(e.format === "html" || e.format === "md") && !e.builtin && (
                  <Button variant="outline" size="sm" className="gap-1" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : e.id)}>
                    <Code2 size={14} />
                    {editable ? t("sd.ptpl.editSource") : t("sd.ptpl.viewSource")}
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
                    aria-label={t("sd.ptpl.removeExport").replace("{name}", localizedText(e.name, locale))}
                    onClick={() => confirmDelete(localizedText(e.name, locale), () => setExports(exports.filter((x) => x.id !== e.id)))}
                  >
                    <Trash2 size={14} />
                  </Button>
                )}
              </div>
              {bytes && <PlaceholderReport inspection={inspectDocx(bytes)} t={t} className="mx-4 mb-4" />}
              {isOpen && (
                <div className="space-y-3 border-t p-4">
                  <div className="space-y-1">
                    <p className="text-xs font-medium text-foreground/80">{t(e.format === "html" ? "sd.ptpl.htmlBody" : "sd.ptpl.mdText")}</p>
                    <CodeEditor label={t(e.format === "html" ? "sd.ptpl.htmlBody" : "sd.ptpl.mdText")} value={e.source ?? ""} onChange={(source) => update(e.id, { source })} readOnly={!editable} className="h-72" />
                  </div>
                  {e.format === "html" && (
                    <div className="space-y-1">
                      <p className="text-xs font-medium text-foreground/80">{t("sd.ptpl.htmlStyle")}</p>
                      <CodeEditor label={t("sd.ptpl.htmlStyle")} value={e.style ?? ""} onChange={(style) => update(e.id, { style })} readOnly={!editable} className="h-40" />
                    </div>
                  )}
                  <p className="text-xs text-muted-foreground">{t(e.format === "html" ? "sd.ptpl.htmlHelp" : "sd.ptpl.mdHelp")}</p>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {editable && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button size="sm" className="gap-1">
              <Plus size={14} />
              {t("sd.ptpl.addExport")}
              <ChevronDown size={14} />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            <DropdownMenuItem onClick={() => void addWord()}>
              <FileText size={14} />
              {t("sd.ptpl.addWord")}
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => void addStarterWord()}>
              <FileText size={14} />
              {t("sd.ptpl.addStarterWord")}
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => addText("html")}>
              <Globe size={14} />
              {t("sd.ptpl.addHtml")}
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => addText("md")}>
              <FileType size={14} />
              {t("sd.ptpl.addMd")}
            </DropdownMenuItem>
            {missingBuiltins.map((b) => (
              <DropdownMenuItem key={b.id} onClick={() => setExports([...exports, b])}>
                <Plus size={14} />
                {localizedText(b.name, locale)}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
      <PlaceholderGuide t={t} className="mt-6" />
      {dialog}
      <ErrorDialog open={error !== null} onClose={() => setError(null)} title={t("sd.ptpl.errorTitle")} message={error?.message ?? ""}>
        {error?.detail && <p className="text-sm">{error.detail}</p>}
      </ErrorDialog>
    </div>
  );
}
