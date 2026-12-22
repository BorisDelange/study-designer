import { useId, useState } from "react";
import { ErrorDialog } from "@/components/ui/error-dialog";
import { useStudyDesigner } from "../context/StudyDesignerContext";
import { SectionHeader, SubsectionHeader } from "../ui/SectionHeader";
import { exportToExcel } from "@/lib/study-designer/export-excel";
import { downloadFile, downloadBlob } from "@/lib/study-designer/persistence";
import { fileSlug } from "@/lib/study-designer/backup";
import { downloadProtocolBackup } from "@/lib/study-designer/backup-download";
import { loadAttachmentBytes } from "@/lib/study-designer/archive-store";
import { ATTACHMENTS_FOLDER, isImageAttachment, protocolAttachments } from "@/lib/study-designer/attachments";
import { Button } from "@/components/ui/button";
import TemplateExportDialog from "../templates/TemplateExportDialog";
import ReportOptionsDialog, { type ReportFormat } from "../export/ReportOptionsDialog";
import { datedFileStem, type ReportExportOptions } from "@/lib/study-designer/report/report-options";
import { exportToLinkrZip } from "@/lib/study-designer/export-linkr";
import { LINKR_TARGET_VERSION } from "@/lib/study-designer/linkr-format";
import { Badge } from "@/components/ui/badge";
import { exportOffered, htmlOutputs, localizedText, protocolFieldValues, protocolTemplate, type ExportTemplate } from "@/lib/study-designer/protocol-template";
import { loadExportFiles } from "../protocol-templates/template-files";
import {
  FileText,
  FileSpreadsheet,
  FileDown,
  FileUp,
  FolderArchive,
  Globe,
  Printer,
  Download,
  ShieldCheck,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";

/** Icon squares tinted as on Linkr's cards (`size-10 rounded-lg bg-<hue>-500/10`). */
const HUES = {
  red: "bg-red-500/10 text-red-600 dark:text-red-400",
  orange: "bg-orange-500/10 text-orange-600 dark:text-orange-400",
  blue: "bg-blue-500/10 text-blue-600 dark:text-blue-400",
  emerald: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
  slate: "bg-slate-500/10 text-slate-600 dark:text-slate-400",
  violet: "bg-violet-500/10 text-violet-600 dark:text-violet-400",
  cyan: "bg-cyan-500/10 text-cyan-600 dark:text-cyan-400",
} as const;
type Hue = keyof typeof HUES;

/** A format's badge in its usual colour (Word blue, PDF red, HTML orange, Markdown grey), as its icon. */
const BADGE_HUES: Record<Hue, string> = {
  red: "border-red-200 bg-red-50 text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-300",
  orange: "border-orange-200 bg-orange-50 text-orange-700 dark:border-orange-900 dark:bg-orange-950 dark:text-orange-300",
  blue: "border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-900 dark:bg-blue-950 dark:text-blue-300",
  emerald: "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950 dark:text-emerald-300",
  slate: "border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300",
  violet: "border-violet-200 bg-violet-50 text-violet-700 dark:border-violet-900 dark:bg-violet-950 dark:text-violet-300",
  cyan: "border-cyan-200 bg-cyan-50 text-cyan-700 dark:border-cyan-900 dark:bg-cyan-950 dark:text-cyan-300",
};

/**
 * One export. Every card has the same height, in both sections: the name on one line and the
 * description on two at most, cut with an ellipsis (whole in the tooltip). The format's badge
 * sits at the top right, as on Linkr's cards, in the format's colour.
 */
/** The page's language, which the exports write the labels written in each language in. */
const pageLang = () => document.documentElement.lang || "fr";

function ExportCard({ icon: Icon, hue, label, description, badge, onClick }: { icon: LucideIcon; hue: Hue; label: string; description: string; badge?: string; onClick: () => void }) {
  const descriptionId = useId();
  return (
    <button
      type="button"
      onClick={onClick}
      // Named by its label and format ("Rapport (PDF)"), described by its description.
      aria-label={badge ? `${label} (${badge})` : label}
      aria-describedby={descriptionId}
      data-testid="export-card"
      title={description}
      className="flex h-[92px] w-full items-center gap-3 overflow-hidden rounded-xl border bg-card p-4 text-left shadow-sm transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <span className={cn("flex size-10 shrink-0 items-center justify-center rounded-lg", HUES[hue])}>
        <Icon size={20} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-start justify-between gap-2">
          <span className="min-w-0 truncate text-sm font-medium text-foreground">{label}</span>
          {badge && (
            <Badge variant="outline" className={cn("shrink-0 py-0 leading-4", BADGE_HUES[hue])}>
              {badge}
            </Badge>
          )}
        </span>
        <span id={descriptionId} className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">
          {description}
        </span>
      </span>
    </button>
  );
}

export default function ExportSection() {
  const { activeProject, storedProject, t, locale } = useStudyDesigner();
  const [templateOpen, setTemplateOpen] = useState(false);
  const [showAll, setShowAll] = useState(false);
  // A paginated export asks the report's options first: which, and as what.
  const [paged, setPaged] = useState<{ export: ExportTemplate; format: ReportFormat } | null>(null);
  const [error, setError] = useState<{ message: string; detail: string } | null>(null);

  if (!activeProject) return null;
  const project = activeProject;
  const displayName = project.generalInfo.acronym || project.generalInfo.title || project.name || "protocol";
  const stem = fileSlug(displayName);
  // The documents the protocol's template offers: its exports, none the app's own.
  const template = protocolTemplate(project);
  // The documents the protocol's answers call for (a single-centre protocol's), the others behind a toggle.
  const values = protocolFieldValues(template, project);
  const allExports = template.exports ?? [];
  const offered = allExports.filter((e) => exportOffered(e, template, values));
  const others = allExports.length - offered.length;
  const templateExports = showAll ? allExports : offered;

  /** Runs an export; a failure is shown in a dialog rather than lost in the console. */
  async function run(action: () => Promise<void> | void, message = t("sd.export.error")) {
    try {
      await action();
    } catch (err) {
      console.error("Export failed:", err);
      setError({ message, detail: err instanceof Error ? err.message : String(err) });
    }
  }

  /** The attached images as `data:` addresses, by file name, for the report (one file). */
  async function imageDataUrls(): Promise<Record<string, string>> {
    const images = protocolAttachments(project).filter(isImageAttachment);
    const bytes = await loadAttachmentBytes([{ ...project, attachments: images }]);
    const out: Record<string, string> = {};
    for (const a of images) {
      const data = bytes.get(a.id);
      if (!data) continue;
      out[a.fileName] = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(new Blob([data], { type: a.mimeType }));
      });
    }
    return out;
  }

  const backup = () =>
    run(async () => {
      // The protocol as stored, each text in each language, as the archive writes it.
      const missing = await downloadProtocolBackup(storedProject ?? project);
      if (missing.length) setError({ message: t("sd.backup.missingAttachments"), detail: missing.join(", ") });
    });

  /** A paginated export as a PDF (printed) or a page, with the report's options its dialog asked. */
  async function exportPaged(e: ExportTemplate, format: ReportFormat, options: ReportExportOptions): Promise<boolean> {
    let ok = false;
    await run(async () => {
      const name = datedFileStem(stem, options.fileDate, new Date());
      const html = await templateHtml(e, { options, print: format === "pdf" });
      if (format === "pdf") {
        const { printHtml } = await import("@/lib/study-designer/report/print");
        // Not awaited: the options dialog closes while the print dialog is open.
        void printHtml(html, { fileName: name });
      } else downloadFile(html, `${name}.html`, "text/html");
      ok = true;
    });
    return ok;
  }

  /** A Word export of the template, its file filled with the protocol. */
  const exportTemplateWord = (e: ExportTemplate) =>
    run(async () => {
      const bytes = (await loadExportFiles()).get(e.id);
      if (!bytes) throw new Error(t("sd.ptpl.fileMissing"));
      const { exportFromTemplate } = await import("@/lib/study-designer/export-template");
      downloadBlob(await exportFromTemplate(project, t, bytes, pageLang()), `${stem}.docx`);
    }, t("sd.export.templateError"));

  // With attachments, a ZIP: the text and its attachments/ folder, so its links and images work.
  async function downloadMarkdown(text: string) {
    const attachments = protocolAttachments(project);
    if (!attachments.length) return downloadFile(text, `${stem}.md`, "text/markdown");
    const [{ default: JSZip }, bytes] = await Promise.all([import("jszip"), loadAttachmentBytes([project])]);
    const zip = new JSZip();
    zip.file(`${stem}.md`, text);
    for (const a of attachments) {
      const data = bytes.get(a.id);
      if (data) zip.file(`${ATTACHMENTS_FOLDER}${a.fileName}`, data);
    }
    downloadBlob(await zip.generateAsync({ type: "blob" }), `${stem}-markdown.zip`);
  }

  const exportLinkr = () =>
    run(async () => {
      const { blob, filename } = await exportToLinkrZip(project, t, { locale: document.documentElement.lang || "fr" });
      downloadBlob(blob, filename);
    });

  const exportExcel = () => run(async () => downloadBlob(await exportToExcel(project, t, pageLang()), `${stem}.xlsx`));

  /** A template's own HTML export, filled: the page to download, or to print as PDF; paginated with the report's options. */
  async function templateHtml(e: ExportTemplate, { options, print = false }: { options?: ReportExportOptions; print?: boolean } = {}): Promise<string> {
    const [{ buildExportData, renderHtmlExport }, { markdownToHtml }] = await Promise.all([import("@/lib/study-designer/export-render"), import("@/lib/study-designer/report/markdown-html")]);
    const images = await imageDataUrls();
    return renderHtmlExport(e.source ?? "", e.style ?? "", buildExportData(project, t, pageLang(), options, { images }), {
      title: displayName,
      lang: pageLang(),
      renderMarkdown: (md) => markdownToHtml(md, (name) => images[name]),
      paginate: e.paginate,
      sectionBreak: options?.sectionPageBreak,
      print,
    });
  }

  const exportTemplateText = (e: ExportTemplate, as: "html" | "pdf" | "md") =>
    run(async () => {
      if (e.format === "md") {
        const { buildExportData, renderMarkdownExport } = await import("@/lib/study-designer/export-render");
        await downloadMarkdown(renderMarkdownExport(e.source ?? "", buildExportData(project, t, pageLang())));
        return;
      }
      const html = await templateHtml(e, { print: as === "pdf" });
      if (as === "pdf") {
        const { printHtml } = await import("@/lib/study-designer/report/print");
        void printHtml(html, { fileName: stem });
      } else downloadFile(html, `${stem}.html`, "text/html");
    });

  async function handleTemplateExport(template: ArrayBuffer): Promise<boolean> {
    let ok = false;
    await run(async () => {
      const { exportFromTemplate } = await import("@/lib/study-designer/export-template");
      downloadBlob(await exportFromTemplate(project, t, template, pageLang()), `${stem}.docx`);
      ok = true;
    }, t("sd.export.templateError"));
    return ok;
  }

  return (
    <div className="space-y-8">
      <SectionHeader title={t("sd.export.title")} description={t("sd.export.desc")} />

      {/* Backup: the one file Study Designer reads back. Kept apart from the
          exports, which are documents for people and other software. */}
      <section className="space-y-3" aria-labelledby="sd-backup-title">
        <h3 id="sd-backup-title" className="text-sm font-semibold text-foreground">{t("sd.export.backupTitle")}</h3>
        <div className="flex flex-col gap-4 rounded-xl border bg-card p-4 shadow-sm sm:flex-row sm:items-center">
          <span className={cn("flex size-10 shrink-0 items-center justify-center rounded-lg", HUES.emerald)}>
            <ShieldCheck size={20} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium text-foreground">{t("sd.export.backupHeading")}</p>
            <p className="mt-0.5 text-xs text-muted-foreground">{t("sd.export.backupDesc")}</p>
          </div>
          <Button size="sm" className="gap-1.5 shrink-0" onClick={backup}>
            <Download size={14} />
            {t("sd.backup.download")}
          </Button>
        </div>
      </section>

      {/* Reports: the protocol laid out for people. Other exports: its content
          for other software. Neither can be imported back. */}
      <section className="space-y-3" aria-labelledby="sd-reports-title">
        <SubsectionHeader id="sd-reports-title" title={t("sd.export.reportsTitle")} description={t("sd.export.reportsDesc")} />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {templateExports.flatMap((e) => {
            const name = localizedText(e.name, locale);
            const description = localizedText(e.description, locale) || t("sd.export.templateTextDesc").replace("{template}", localizedText(template.name, locale));
            if (e.format === "docx") return [<ExportCard key={e.id} icon={FileDown} hue="blue" label={name} badge="Word" description={description} onClick={() => exportTemplateWord(e)} />];
            // The format beside its name, unless the name is the format.
            if (e.format === "md") return [<ExportCard key={e.id} icon={FileText} hue="slate" label={name} badge={name === "Markdown" ? undefined : "Markdown"} description={description} onClick={() => exportTemplateText(e, "md")} />];
            // A paginated one asks the report's options first.
            const open = (as: ReportFormat) => (e.paginate ? setPaged({ export: e, format: as }) : exportTemplateText(e, as));
            return htmlOutputs(e).map((as) =>
              as === "pdf" ? (
                <ExportCard key={`${e.id}-pdf`} icon={Printer} hue="red" label={name} badge="PDF" description={description} onClick={() => open("pdf")} />
              ) : (
                <ExportCard key={`${e.id}-html`} icon={Globe} hue="orange" label={name} badge="HTML" description={description} onClick={() => open("html")} />
              ),
            );
          })}
          <ExportCard icon={FileUp} hue="violet" label={t("sd.export.template")} description={t("sd.export.templateDesc")} onClick={() => setTemplateOpen(true)} />
        </div>
        {others > 0 && (
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <span>{t(showAll ? "sd.export.othersShown" : "sd.export.othersHidden").replace("{n}", String(others))}</span>
            <Button variant="link" size="sm" className="h-auto p-0 text-xs" onClick={() => setShowAll(!showAll)}>
              {t(showAll ? "sd.export.hideOthers" : "sd.export.showOthers")}
            </Button>
          </div>
        )}
      </section>

      <section className="space-y-3" aria-labelledby="sd-other-exports-title">
        <SubsectionHeader id="sd-other-exports-title" title={t("sd.export.otherTitle")} description={t("sd.export.otherDesc")} />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <ExportCard icon={FileSpreadsheet} hue="emerald" label="Excel (.xlsx)" description={t("sd.export.excelDesc")} onClick={exportExcel} />
          <ExportCard
            icon={FolderArchive}
            hue="cyan"
            label={t("sd.export.linkr")}
            description={t("sd.export.linkrDesc")}
            badge={t("sd.export.linkrFormat").replace("{version}", LINKR_TARGET_VERSION)}
            onClick={exportLinkr}
          />
        </div>
      </section>

      <ReportOptionsDialog format={paged?.format ?? null} onClose={() => setPaged(null)} project={project} stem={stem} onExport={(format, options) => (paged ? exportPaged(paged.export, format, options) : Promise.resolve(false))} t={t} />

      <TemplateExportDialog open={templateOpen} onOpenChange={setTemplateOpen} onExport={handleTemplateExport} protocolTemplate={template} t={t} locale={locale} />

      <ErrorDialog
        open={error !== null}
        onClose={() => setError(null)}
        title={t("sd.export.errorTitle")}
        message={error?.message}
        detail={error?.detail}
      />
    </div>
  );
}
