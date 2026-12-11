import { useState } from "react";
import { useStudyDesigner } from "../context/StudyDesignerContext";
import { exportToMarkdown } from "@/lib/study-designer/export-markdown";
import { exportToWord } from "@/lib/study-designer/export-word";
import { exportToExcel } from "@/lib/study-designer/export-excel";
import type { DataCollectionColumn } from "@/lib/study-designer/export-excel";
import {
  exportSingleProjectJson,
  downloadFile,
  downloadBlob,
} from "@/lib/study-designer/persistence";
import { backupFileName, fileSlug } from "@/lib/study-designer/backup";
import { APP_VERSION } from "@/lib/version";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DialogShell } from "@/components/ui/dialog-shell";
import { TEMPLATE_PLACEHOLDERS } from "@/lib/study-designer/export-template";
import { exportToLinkrZip } from "@/lib/study-designer/export-linkr";
import {
  FileText,
  FileSpreadsheet,
  FileDown,
  FileUp,
  FolderArchive,
  Upload,
  Trash2,
  Plus,
  GripVertical,
  Globe,
  Printer,
  Download,
  ShieldCheck,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import {
  DndContext,
  closestCenter,
  PointerSensor,
  KeyboardSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
  arrayMove,
} from "@dnd-kit/sortable";
import { restrictToVerticalAxis } from "@dnd-kit/modifiers";
import { CSS } from "@dnd-kit/utilities";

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

function ExportCard({ icon: Icon, hue, label, description, onClick }: { icon: LucideIcon; hue: Hue; label: string; description: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-start gap-3 rounded-xl border bg-card p-4 text-left shadow-sm transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <span className={cn("flex size-10 shrink-0 items-center justify-center rounded-lg", HUES[hue])}>
        <Icon size={20} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium text-foreground">{label}</span>
        <span className="mt-0.5 block text-xs text-muted-foreground">{description}</span>
      </span>
    </button>
  );
}

interface DcColumnEditable {
  id: string;
  label: string;
  name: string;
}

let nextId = 0;
function uid() { return `dc-${++nextId}`; }

function SortableColumnRow({
  col,
  onUpdate,
  onDelete,
  t,
}: {
  col: DcColumnEditable;
  onUpdate: (id: string, field: "label" | "name", value: string) => void;
  onDelete: (id: string) => void;
  t: (key: string) => string;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: col.id });
  const style = { transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? 0.5 : 1 };

  return (
    <div ref={setNodeRef} style={style} className="flex items-center gap-2">
      <button
        type="button"
        {...attributes}
        {...listeners}
        className="cursor-grab active:cursor-grabbing text-muted-foreground/50 hover:text-muted-foreground touch-none shrink-0"
      >
        <GripVertical className="h-3.5 w-3.5" />
      </button>
      <div className="flex-1 min-w-0">
        <Input
          value={col.label}
          onChange={(e) => onUpdate(col.id, "label", e.target.value)}
          placeholder={t("sd.export.columnLabel")}
          aria-label={t("sd.export.columnLabel")}
        />
      </div>
      <div className="w-48 shrink-0">
        <Input
          value={col.name}
          onChange={(e) => onUpdate(col.id, "name", e.target.value)}
          placeholder={t("sd.export.columnName")}
          aria-label={t("sd.export.columnName")}
          className="font-mono"
        />
      </div>
      <Button variant="ghost" size="icon-sm" onClick={() => onDelete(col.id)} aria-label={t("sd.dashboard.delete")} className="text-muted-foreground hover:text-destructive">
        <Trash2 size={14} />
      </Button>
    </div>
  );
}

function getDefaultColumns(t: (key: string) => string): DcColumnEditable[] {
  return [
    { id: uid(), label: t("sd.export.col.patientId"), name: "patient_id" },
    { id: uid(), label: t("sd.export.col.visitId"), name: "hospitalization_id" },
    { id: uid(), label: t("sd.export.col.visitDetailId"), name: "unit_stay_id" },
    { id: uid(), label: t("sd.export.col.birthDate"), name: "birth_date" },
    { id: uid(), label: t("sd.export.col.admissionDatetime"), name: "hosp_admission_dt" },
    { id: uid(), label: t("sd.export.col.dischargeDatetime"), name: "hosp_discharge_dt" },
    { id: uid(), label: t("sd.export.col.unitAdmissionDatetime"), name: "unit_admission_dt" },
    { id: uid(), label: t("sd.export.col.unitDischargeDatetime"), name: "unit_discharge_dt" },
  ];
}

export default function ExportSection() {
  const { activeProject, t } = useStudyDesigner();
  const [templateOpen, setTemplateOpen] = useState(false);
  const [templateFile, setTemplateFile] = useState<File | null>(null);
  const [templateExporting, setTemplateExporting] = useState(false);
  const [excelModalOpen, setExcelModalOpen] = useState(false);
  const [dcColumns, setDcColumns] = useState<DcColumnEditable[]>(() => getDefaultColumns(t));
  const [error, setError] = useState<string | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor),
  );

  if (!activeProject) return null;
  const project = activeProject;
  const displayName = project.generalInfo.acronym || project.generalInfo.title || project.name || "protocol";
  const stem = fileSlug(displayName);

  /** Runs an export; a failure is shown in a dialog rather than lost in the console. */
  async function run(action: () => Promise<void> | void, message = t("sd.export.error")) {
    try {
      await action();
    } catch (err) {
      console.error("Export failed:", err);
      setError(message);
    }
  }

  async function reportHtml(): Promise<string> {
    const { renderProtocolHtml } = await import("@/lib/study-designer/report/render-html");
    const locale = document.documentElement.lang || "fr";
    return renderProtocolHtml(project, t, { locale, generatedAt: new Date(), appVersion: APP_VERSION });
  }

  const backup = () => downloadFile(exportSingleProjectJson(project), backupFileName(displayName), "application/json");

  const exportPdf = () =>
    run(async () => {
      const [{ printHtml }, html] = await Promise.all([import("@/lib/study-designer/report/print"), reportHtml()]);
      await printHtml(html);
    });

  const exportHtml = () => run(async () => downloadFile(await reportHtml(), `${stem}.html`, "text/html"));

  const exportWord = () => run(async () => downloadBlob(await exportToWord(project, t), `${stem}.docx`));

  const exportMarkdown = () => run(() => downloadFile(exportToMarkdown(project, t), `${stem}.md`, "text/markdown"));

  const exportLinkr = () =>
    run(async () => {
      const { blob, filename } = await exportToLinkrZip(project, t);
      downloadBlob(blob, filename);
    });

  async function handleExcelExport() {
    await run(async () => {
      const columns: DataCollectionColumn[] = dcColumns
        .filter((c) => c.name.trim())
        .map((c) => ({ label: c.label, name: c.name.trim() }));
      downloadBlob(await exportToExcel(project, t, columns), `${stem}.xlsx`);
      setExcelModalOpen(false);
    });
  }

  async function handleTemplateExport() {
    if (!templateFile) return;
    setTemplateExporting(true);
    await run(async () => {
      const { exportFromTemplate } = await import("@/lib/study-designer/export-template");
      const blob = await exportFromTemplate(project, t, await templateFile.arrayBuffer());
      downloadBlob(blob, `${stem}.docx`);
      setTemplateOpen(false);
      setTemplateFile(null);
    }, t("sd.export.templateError"));
    setTemplateExporting(false);
  }

  function updateColumn(id: string, field: "label" | "name", value: string) {
    setDcColumns((prev) => prev.map((c) => c.id === id ? { ...c, [field]: value } : c));
  }

  function deleteColumn(id: string) {
    setDcColumns((prev) => prev.filter((c) => c.id !== id));
  }

  function addColumn() {
    setDcColumns((prev) => [...prev, { id: uid(), label: "", name: "" }]);
  }

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (over && active.id !== over.id) {
      setDcColumns((prev) => {
        const oldIndex = prev.findIndex((c) => c.id === active.id);
        const newIndex = prev.findIndex((c) => c.id === over.id);
        return arrayMove(prev, oldIndex, newIndex);
      });
    }
  }

  return (
    <div className="space-y-8">
      <div>
        <h2 className="text-xl font-bold text-foreground">{t("sd.export.title")}</h2>
        <p className="text-sm text-muted-foreground mt-1">{t("sd.export.desc")}</p>
      </div>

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

      <section className="space-y-3" aria-labelledby="sd-export-title">
        <div>
          <h3 id="sd-export-title" className="text-sm font-semibold text-foreground">{t("sd.export.documentsTitle")}</h3>
          <p className="mt-0.5 text-xs text-muted-foreground">{t("sd.export.documentsDesc")}</p>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <ExportCard icon={Printer} hue="red" label={t("sd.export.pdf")} description={t("sd.export.pdfDesc")} onClick={exportPdf} />
          <ExportCard icon={Globe} hue="sky" label={t("sd.export.html")} description={t("sd.export.htmlDesc")} onClick={exportHtml} />
          <ExportCard icon={FileDown} hue="blue" label="Word (.docx)" description={t("sd.export.wordDesc")} onClick={exportWord} />
          <ExportCard icon={FileSpreadsheet} hue="emerald" label="Excel (.xlsx)" description={t("sd.export.excelDesc")} onClick={() => setExcelModalOpen(true)} />
          <ExportCard icon={FileUp} hue="violet" label={t("sd.export.template")} description={t("sd.export.templateDesc")} onClick={() => setTemplateOpen(true)} />
          <ExportCard icon={FileText} hue="slate" label="Markdown" description={t("sd.export.markdownDesc")} onClick={exportMarkdown} />
          <ExportCard icon={FolderArchive} hue="cyan" label={t("sd.export.linkr")} description={t("sd.export.linkrDesc")} onClick={exportLinkr} />
        </div>
      </section>

      <DialogShell
        open={excelModalOpen}
        onOpenChange={setExcelModalOpen}
        kind="settings"
        title={t("sd.export.dataCollectionTitle")}
        description={t("sd.export.dataCollectionDesc")}
        onConfirm={handleExcelExport}
        confirmLabel={t("sd.export.exportAction")}
        cancelLabel={t("sd.cancel")}
        noEnterSubmit
      >
        <div className="max-h-[50vh] space-y-2 overflow-y-auto pr-1">
          <DndContext sensors={sensors} collisionDetection={closestCenter} modifiers={[restrictToVerticalAxis]} onDragEnd={handleDragEnd}>
            <SortableContext items={dcColumns.map((c) => c.id)} strategy={verticalListSortingStrategy}>
              <div className="space-y-2">
                {dcColumns.map((col) => (
                  <SortableColumnRow key={col.id} col={col} onUpdate={updateColumn} onDelete={deleteColumn} t={t} />
                ))}
              </div>
            </SortableContext>
          </DndContext>
          <Button variant="ghost" size="sm" className="gap-1.5" onClick={addColumn}>
            <Plus size={14} />
            {t("sd.export.addColumn")}
          </Button>
        </div>
      </DialogShell>

      <DialogShell
        open={templateOpen}
        onOpenChange={(open) => { setTemplateOpen(open); if (!open) setTemplateFile(null); }}
        kind="form"
        title={t("sd.export.templateTitle")}
        onConfirm={handleTemplateExport}
        confirmLabel={t("sd.export.exportAction")}
        confirmDisabled={!templateFile}
        busy={templateExporting}
        cancelLabel={t("sd.cancel")}
      >
        <div className="space-y-4">
          <div>
            <p className="mb-1.5 text-xs font-medium text-foreground">{t("sd.export.templateUpload")}</p>
            <label className="flex h-28 w-full cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed transition-colors hover:bg-accent/50">
              <Upload size={20} className="mb-1.5 text-muted-foreground" />
              <span className="text-xs text-muted-foreground">
                {templateFile ? templateFile.name : t("sd.export.templateDragOrClick")}
              </span>
              <input type="file" accept=".docx" className="hidden" onChange={(e) => setTemplateFile(e.target.files?.[0] || null)} />
            </label>
          </div>
          <div>
            <p className="mb-1.5 text-xs font-medium text-foreground">{t("sd.export.templatePlaceholders")}</p>
            <div className="max-h-48 overflow-y-auto rounded-lg border bg-muted/30 p-3">
              <table className="w-full text-xs">
                <tbody>
                  {TEMPLATE_PLACEHOLDERS.map((p) => (
                    <tr key={p.tag}>
                      <td className="whitespace-nowrap py-0.5 pr-3 align-baseline font-mono text-violet-600 dark:text-violet-400">[[{p.tag}]]</td>
                      <td className="py-0.5 align-baseline text-muted-foreground">{t(p.descKey)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </DialogShell>

      {/* No confirm action: the footer is a single Close button. */}
      <DialogShell
        open={error !== null}
        onOpenChange={(open) => { if (!open) setError(null); }}
        title={t("sd.export.errorTitle")}
        description={error ?? ""}
      >
        {null}
      </DialogShell>
    </div>
  );
}
