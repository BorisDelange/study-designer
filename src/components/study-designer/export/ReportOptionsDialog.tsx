import { useEffect, useMemo, useState } from "react";
import { ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DialogShell } from "@/components/ui/dialog-shell";
import { Label } from "@/components/ui/label";
import type { StudyProtocol } from "@/lib/study-designer/types";
import {
  FILE_DATE_STAMPS,
  landscapeCandidates,
  loadReportExportOptions,
  reportFileName,
  saveReportExportOptions,
  type ReportExportOptions,
} from "@/lib/study-designer/report/report-options";
import { cn } from "@/lib/utils";
import { useStudyDesigner } from "../context/StudyDesignerContext";

export type ReportFormat = "pdf" | "html";

interface ReportOptionsDialogProps {
  /** The format being exported, or null when the dialog is closed. */
  format: ReportFormat | null;
  onClose: () => void;
  project: StudyProtocol;
  /** The file name without extension or date. */
  stem: string;
  /** Makes the export with these options; resolves false when it failed. */
  onExport: (format: ReportFormat, options: ReportExportOptions) => Promise<boolean>;
  t: (key: string) => string;
}

/**
 * The options of a report export (PDF or HTML), asked before it: sections on new
 * pages, wide elements on landscape pages, the date in the file name. Read and kept
 * per protocol by report-options.ts.
 */
export default function ReportOptionsDialog({ format, onClose, project, stem, onExport, t }: ReportOptionsDialogProps) {
  const open = format !== null;
  const { state } = useStudyDesigner();
  const [options, setOptions] = useState<ReportExportOptions | null>(null);
  const [landscapeOpen, setLandscapeOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const candidates = useMemo(() => (open ? landscapeCandidates(project) : []), [open, project]);

  useEffect(() => {
    if (open) setOptions(loadReportExportOptions(project.id));
  }, [open, project.id]);

  const picked = options ? candidates.filter((c) => options.landscape.includes(c.key)) : [];
  const now = new Date();
  const ext = format === "pdf" ? "pdf" : "html";

  /** Candidates are toggled; a stored key this protocol does not have now is kept as it is. */
  function setLandscape(keys: string[], on: boolean) {
    setOptions((o) => {
      if (!o) return o;
      const rest = o.landscape.filter((k) => !keys.includes(k));
      return { ...o, landscape: on ? [...rest, ...keys] : rest };
    });
  }

  async function handleExport() {
    if (!options || !format) return;
    setBusy(true);
    try {
      saveReportExportOptions(project.id, options, state.projects.map((p) => p.id));
      if (await onExport(format, options)) onClose();
    } finally {
      setBusy(false);
    }
  }

  return (
    <DialogShell
      open={open}
      onOpenChange={(o) => !o && onClose()}
      kind="settings"
      title={t(format === "pdf" ? "sd.reportOptions.titlePdf" : "sd.reportOptions.titleHtml")}
      description={t("sd.reportOptions.desc")}
      onConfirm={handleExport}
      confirmLabel={t("sd.export.exportAction")}
      confirmDisabled={options === null}
      busy={busy}
      cancelLabel={t("sd.cancel")}
    >
      {options && (
        <>
          <div className="flex items-center gap-2">
            <Checkbox
              id="sd-report-section-break"
              checked={options.sectionPageBreak}
              onCheckedChange={(v) => setOptions({ ...options, sectionPageBreak: v === true })}
            />
            <Label htmlFor="sd-report-section-break" className="font-normal">{t("sd.reportOptions.sectionPageBreak")}</Label>
          </div>

          <div className="rounded-lg border">
            <button
              type="button"
              data-no-enter-submit
              aria-expanded={landscapeOpen}
              aria-controls="sd-report-landscape-list"
              onClick={() => setLandscapeOpen((o) => !o)}
              className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <ChevronRight size={14} className={cn("shrink-0 text-muted-foreground transition-transform", landscapeOpen && "rotate-90")} />
              <span className="flex-1 font-medium text-foreground/80">{t("sd.reportOptions.landscape")}</span>
              <span className="text-xs text-muted-foreground tabular-nums">
                {picked.length} / {candidates.length}
              </span>
            </button>
            {landscapeOpen && (
              <div id="sd-report-landscape-list" className="space-y-3 border-t px-3 py-3">
                <p className="text-xs text-muted-foreground">{t(candidates.length ? "sd.reportOptions.landscapeHint" : "sd.reportOptions.landscapeNone")}</p>
                {candidates.length > 0 && (
                  <>
                    <div className="flex gap-1" data-no-enter-submit>
                      <Button variant="ghost" size="sm" onClick={() => setLandscape(candidates.map((c) => c.key), true)}>
                        {t("sd.reportOptions.checkAll")}
                      </Button>
                      <Button variant="ghost" size="sm" onClick={() => setLandscape(candidates.map((c) => c.key), false)}>
                        {t("sd.reportOptions.uncheckAll")}
                      </Button>
                    </div>
                    <ul className="space-y-2">
                      {candidates.map((c) => (
                        <li key={c.key} className="flex items-center gap-2">
                          <Checkbox
                            id={`sd-report-ls-${c.key}`}
                            checked={options.landscape.includes(c.key)}
                            onCheckedChange={(v) => setLandscape([c.key], v === true)}
                          />
                          <Label htmlFor={`sd-report-ls-${c.key}`} className="font-normal">{t(c.label)}</Label>
                        </li>
                      ))}
                    </ul>
                  </>
                )}
              </div>
            )}
          </div>

          <fieldset className="space-y-2">
            <legend className="mb-2 text-sm font-medium text-foreground/80">{t("sd.reportOptions.fileName")}</legend>
            <div role="radiogroup" aria-label={t("sd.reportOptions.fileName")} className="space-y-1">
              {FILE_DATE_STAMPS.map((stamp) => {
                const checked = options.fileDate === stamp;
                return (
                  <button
                    key={stamp}
                    type="button"
                    role="radio"
                    aria-checked={checked}
                    aria-label={t(`sd.reportOptions.fileDate.${stamp}`)}
                    onClick={() => setOptions({ ...options, fileDate: stamp })}
                    className={cn(
                      "flex w-full items-center justify-between gap-3 rounded-lg border px-3 py-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      checked ? "border-primary bg-primary/5" : "hover:bg-accent",
                    )}
                  >
                    <span className="text-sm text-foreground">{t(`sd.reportOptions.fileDate.${stamp}`)}</span>
                    <span className="min-w-0 truncate font-mono text-xs text-muted-foreground">{reportFileName(stem, ext, stamp, now)}</span>
                  </button>
                );
              })}
            </div>
            {format === "pdf" && <p className="text-xs text-muted-foreground">{t("sd.reportOptions.pdfNameHint")}</p>}
          </fieldset>
        </>
      )}
    </DialogShell>
  );
}
