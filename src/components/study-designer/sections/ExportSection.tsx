import { useState } from "react";
import { ErrorDialog } from "@/components/ui/error-dialog";
import { useStudyDesigner } from "../context/StudyDesignerContext";
import { SectionHeader, SubsectionHeader } from "../ui/SectionHeader";
import { exportToMarkdown } from "@/lib/study-designer/export-markdown";
import { exportToWord } from "@/lib/study-designer/export-word";
import { exportToExcel } from "@/lib/study-designer/export-excel";
import { downloadFile, downloadBlob } from "@/lib/study-designer/persistence";
import { fileSlug } from "@/lib/study-designer/backup";
import { downloadProtocolBackup } from "@/lib/study-designer/backup-download";
import { loadAttachmentBytes } from "@/lib/study-designer/archive-store";
import { ATTACHMENTS_FOLDER, isImageAttachment, protocolAttachments } from "@/lib/study-designer/attachments";
import { APP_VERSION } from "@/lib/version";
import { Button } from "@/components/ui/button";
import TemplateExportDialog from "../templates/TemplateExportDialog";
import ReportOptionsDialog, { type ReportFormat } from "../export/ReportOptionsDialog";
import { datedFileStem, type ReportExportOptions } from "@/lib/study-designer/report/report-options";
import { exportToLinkrZip } from "@/lib/study-designer/export-linkr";
import { LINKR_TARGET_VERSION } from "@/lib/study-designer/linkr-format";
import { Badge } from "@/components/ui/badge";
import { BUILTIN_EXPORTS, htmlOutputs, localizedText, protocolTemplate, type BuiltinExport, type ExportTemplate } from "@/lib/study-designer/protocol-template";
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
  sky: "bg-sky-500/10 text-sky-600 dark:text-sky-400",
  blue: "bg-blue-500/10 text-blue-600 dark:text-blue-400",
  emerald: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
  slate: "bg-slate-500/10 text-slate-600 dark:text-slate-400",
  violet: "bg-violet-500/10 text-violet-600 dark:text-violet-400",
  cyan: "bg-cyan-500/10 text-cyan-600 dark:text-cyan-400",
} as const;
type Hue = keyof typeof HUES;

/**
 * One export. Every card has the same height, in both sections: the description
 * keeps room for two lines (the longest are two lines on a half-width card), and a
 * grid row stretches its cards. A badge sits at the top right, as on Linkr's cards.
 */
/** The page's language, which the exports write the labels written in each language in. */
const pageLang = () => document.documentElement.lang || "fr";

function ExportCard({ icon: Icon, hue, label, description, badge, onClick }: { icon: LucideIcon; hue: Hue; label: string; description: string; badge?: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      data-testid="export-card"
      className="flex h-full min-h-[88px] w-full items-center gap-3 rounded-xl border bg-card p-4 text-left shadow-sm transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <span className={cn("flex size-10 shrink-0 items-center justify-center rounded-lg", HUES[hue])}>
        <Icon size={20} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-start justify-between gap-2">
          <span className="min-w-0 text-sm font-medium text-foreground">{label}</span>
          {badge && <Badge variant="outline" className="shrink-0 py-0 leading-4">{badge}</Badge>}
        </span>
        <span className="mt-0.5 block text-xs text-muted-foreground">{description}</span>
      </span>
    </button>
  );
}

export default function ExportSection() {
  const { activeProject, t, locale } = useStudyDesigner();
  const [templateOpen, setTemplateOpen] = useState(false);
  const [reportFormat, setReportFormat] = useState<ReportFormat | null>(null);
  const [error, setError] = useState<{ message: string; detail: string } | null>(null);

  if (!activeProject) return null;
  const project = activeProject;
  const displayName = project.generalInfo.acronym || project.generalInfo.title || project.name || "protocol";
  const stem = fileSlug(displayName);
  // The documents the protocol's template offers: the app's own it keeps, and its own texts.
  const template = protocolTemplate(project);
  const exportsOf = template.exports ?? BUILTIN_EXPORTS;
  const offers = (builtin: BuiltinExport) => exportsOf.some((e) => e.builtin === builtin);
  const textExports = exportsOf.filter((e) => !e.builtin && (e.format === "html" || e.format === "md"));

  /** Runs an export; a failure is shown in a dialog rather than lost in the console. */
  async function run(action: () => Promise<void> | void, message = t("sd.export.error")) {
    try {
      await action();
    } catch (err) {
      console.error("Export failed:", err);
      setError({ message, detail: err instanceof Error ? err.message : String(err) });
    }
  }

  async function reportHtml(options: ReportExportOptions, now: Date): Promise<string> {
    const { renderProtocolHtml } = await import("@/lib/study-designer/report/render-html");
    const locale = document.documentElement.lang || "fr";
    const { loadBadgeCategories } = await import("@/lib/study-designer/badge-categories");
    return renderProtocolHtml(project, t, { locale, generatedAt: now, appVersion: APP_VERSION, layout: options, badgeCategories: loadBadgeCategories(), attachmentUrls: await imageDataUrls() });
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
      const missing = await downloadProtocolBackup(project);
      if (missing.length) setError({ message: t("sd.backup.missingAttachments"), detail: missing.join(", ") });
    });

  /** The PDF (printed) or HTML report, with the options of the dialog that asked for it. */
  async function exportReport(format: ReportFormat, options: ReportExportOptions): Promise<boolean> {
    let ok = false;
    await run(async () => {
      const now = new Date();
      const name = datedFileStem(stem, options.fileDate, now);
      if (format === "pdf") {
        const [{ printHtml }, html] = await Promise.all([import("@/lib/study-designer/report/print"), reportHtml(options, now)]);
        // Not awaited: the options dialog closes while the print dialog is open.
        void printHtml(html, { fileName: name });
        ok = true;
      } else {
        downloadFile(await reportHtml(options, now), `${name}.html`, "text/html");
        ok = true;
      }
    });
    return ok;
  }

  const exportWord = () => run(async () => downloadBlob(await exportToWord(project, t, pageLang()), `${stem}.docx`));

  // With attachments, a ZIP: the text and its attachments/ folder, so its links and images work.
  const exportMarkdown = () =>
    run(async () => {
      const text = exportToMarkdown(project, t, pageLang());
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
    });

  const exportLinkr = () =>
    run(async () => {
      const { blob, filename } = await exportToLinkrZip(project, t, { locale: document.documentElement.lang || "fr" });
      downloadBlob(blob, filename);
    });

  const exportExcel = () => run(async () => downloadBlob(await exportToExcel(project, t, pageLang()), `${stem}.xlsx`));

  /** A template's own HTML export, filled: the page to download, or to print as PDF. */
  async function templateHtml(e: ExportTemplate): Promise<string> {
    const [{ buildExportData, renderHtmlExport }, { markdownToHtml }] = await Promise.all([import("@/lib/study-designer/export-render"), import("@/lib/study-designer/report/markdown-html")]);
    const images = await imageDataUrls();
    return renderHtmlExport(e.source ?? "", e.style ?? "", buildExportData(project, t, pageLang()), {
      title: displayName,
      lang: pageLang(),
      renderMarkdown: (md) => markdownToHtml(md, (name) => images[name]),
    });
  }

  const exportTemplateText = (e: ExportTemplate, as: "html" | "pdf" | "md") =>
    run(async () => {
      if (e.format === "md") {
        const { buildExportData, renderMarkdownExport } = await import("@/lib/study-designer/export-render");
        downloadFile(renderMarkdownExport(e.source ?? "", buildExportData(project, t, pageLang())), `${stem}.md`, "text/markdown");
        return;
      }
      const html = await templateHtml(e);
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
        <div className="grid auto-rows-fr grid-cols-1 gap-3 sm:grid-cols-2">
          {offers("report-pdf") && <ExportCard icon={Printer} hue="red" label={t("sd.export.pdf")} description={t("sd.export.pdfDesc")} onClick={() => setReportFormat("pdf")} />}
          {offers("report-html") && <ExportCard icon={Globe} hue="sky" label={t("sd.export.html")} description={t("sd.export.htmlDesc")} onClick={() => setReportFormat("html")} />}
          {offers("word") && <ExportCard icon={FileDown} hue="blue" label="Word (.docx)" description={t("sd.export.wordDesc")} onClick={exportWord} />}
          <ExportCard icon={FileUp} hue="violet" label={t("sd.export.template")} description={t("sd.export.templateDesc")} onClick={() => setTemplateOpen(true)} />
          {offers("markdown") && <ExportCard icon={FileText} hue="slate" label="Markdown" description={t("sd.export.markdownDesc")} onClick={exportMarkdown} />}
          {textExports.flatMap((e) => {
            const name = localizedText(e.name, locale);
            const description = localizedText(e.description, locale) || t("sd.export.templateTextDesc").replace("{template}", localizedText(template.name, locale));
            return e.format === "md"
              ? [<ExportCard key={e.id} icon={FileText} hue="slate" label={`${name} (Markdown)`} description={description} onClick={() => exportTemplateText(e, "md")} />]
              : htmlOutputs(e).map((as) =>
                  as === "pdf" ? (
                    <ExportCard key={`${e.id}-pdf`} icon={Printer} hue="red" label={`${name} (PDF)`} description={description} onClick={() => exportTemplateText(e, "pdf")} />
                  ) : (
                    <ExportCard key={`${e.id}-html`} icon={Globe} hue="sky" label={`${name} (HTML)`} description={description} onClick={() => exportTemplateText(e, "html")} />
                  ),
                );
          })}
        </div>
      </section>

      <section className="space-y-3" aria-labelledby="sd-other-exports-title">
        <SubsectionHeader id="sd-other-exports-title" title={t("sd.export.otherTitle")} description={t("sd.export.otherDesc")} />
        <div className="grid auto-rows-fr grid-cols-1 gap-3 sm:grid-cols-2">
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

      <ReportOptionsDialog format={reportFormat} onClose={() => setReportFormat(null)} project={project} stem={stem} onExport={exportReport} t={t} />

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
