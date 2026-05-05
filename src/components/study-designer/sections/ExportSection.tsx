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
import { TEMPLATE_PLACEHOLDERS } from "@/lib/study-designer/export-template";
import { exportToLinkrZip } from "@/lib/study-designer/export-linkr";
import {
  FileText,
  FileSpreadsheet,
  FileDown,
  FileJson,
  FileUp,
  FolderArchive,
  X,
  Upload,
  Trash2,
  Plus,
  GripVertical,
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

type IconColor = "blue" | "indigo" | "emerald" | "amber" | "violet";

const iconColorClasses: Record<IconColor, { bg: string; text: string }> = {
  blue: { bg: "bg-blue-100 dark:bg-blue-900/50", text: "text-blue-600 dark:text-blue-400" },
  indigo: { bg: "bg-indigo-100 dark:bg-indigo-900/50", text: "text-indigo-600 dark:text-indigo-400" },
  emerald: { bg: "bg-emerald-100 dark:bg-emerald-900/50", text: "text-emerald-600 dark:text-emerald-400" },
  amber: { bg: "bg-amber-100 dark:bg-amber-900/50", text: "text-amber-600 dark:text-amber-400" },
  violet: { bg: "bg-violet-100 dark:bg-violet-900/50", text: "text-violet-600 dark:text-violet-400" },
};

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
        <input
          type="text"
          value={col.label}
          onChange={(e) => onUpdate(col.id, "label", e.target.value)}
          placeholder={t("sd.export.columnLabel")}
          className="w-full rounded-md border border-border bg-background px-2 py-1.5 text-xs text-foreground placeholder:text-muted-foreground focus:border-violet-500 focus:outline-none focus:ring-1 focus:ring-violet-500"
        />
      </div>
      <div className="w-48 shrink-0">
        <input
          type="text"
          value={col.name}
          onChange={(e) => onUpdate(col.id, "name", e.target.value)}
          placeholder={t("sd.export.columnName")}
          className="w-full rounded-md border border-border bg-background px-2 py-1.5 text-xs font-mono text-foreground placeholder:text-muted-foreground focus:border-violet-500 focus:outline-none focus:ring-1 focus:ring-violet-500"
        />
      </div>
      <button
        onClick={() => onDelete(col.id)}
        className="rounded p-1.5 text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors shrink-0"
      >
        <Trash2 className="h-3.5 w-3.5" />
      </button>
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

  if (!activeProject) return null;

  async function handleExport(format: string) {
    if (!activeProject) return;
    try {
      const filename = (activeProject.name || "protocol").replace(/[—–]/g, "-").replace(/[^\w\s\-().]/g, "").replace(/\s+/g, " ").trim();
      switch (format) {
        case "json": {
          const json = exportSingleProjectJson(activeProject);
          downloadFile(json, `${filename}.json`, "application/json");
          break;
        }
        case "markdown": {
          const md = exportToMarkdown(activeProject, t);
          downloadFile(md, `${filename}.md`, "text/markdown");
          break;
        }
        case "word": {
          const blob = await exportToWord(activeProject, t);
          downloadBlob(blob, `${filename}.docx`);
          break;
        }
      }
    } catch (err) {
      console.error("Export failed:", err);
      alert(t("sd.export.error"));
    }
  }

  async function handleExcelExport() {
    if (!activeProject) return;
    try {
      const filename = (activeProject.name || "protocol").replace(/[—–]/g, "-").replace(/[^\w\s\-().]/g, "").replace(/\s+/g, " ").trim();
      const columns: DataCollectionColumn[] = dcColumns
        .filter((c) => c.name.trim())
        .map((c) => ({ label: c.label, name: c.name.trim() }));
      const blob = await exportToExcel(activeProject, t, columns);
      downloadBlob(blob, `${filename}.xlsx`);
      setExcelModalOpen(false);
    } catch (err) {
      console.error("Export failed:", err);
      alert(t("sd.export.error"));
    }
  }

  async function handleTemplateExport() {
    if (!activeProject || !templateFile) return;
    setTemplateExporting(true);
    try {
      const { exportFromTemplate } = await import("@/lib/study-designer/export-template");
      const arrayBuffer = await templateFile.arrayBuffer();
      const blob = await exportFromTemplate(activeProject, t, arrayBuffer);
      const filename = (activeProject.name || "protocol")
        .replace(/[—–]/g, "-")
        .replace(/[^\w\s\-().]/g, "")
        .replace(/\s+/g, " ")
        .trim();
      downloadBlob(blob, `${filename}.docx`);
      setTemplateOpen(false);
      setTemplateFile(null);
    } catch (err) {
      console.error("Template export failed:", err);
      alert(t("sd.export.templateError"));
    } finally {
      setTemplateExporting(false);
    }
  }

  async function handleLinkrExport() {
    if (!activeProject) return;
    try {
      const { blob, filename } = await exportToLinkrZip(activeProject, t);
      downloadBlob(blob, filename);
    } catch (err) {
      console.error("Export failed:", err);
      alert(t("sd.export.error"));
    }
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

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor),
  );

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

  const ExportButton = ({
    format,
    icon: Icon,
    label,
    description,
    color,
    onClick,
  }: {
    format?: string;
    icon: React.ComponentType<{ className?: string }>;
    label: string;
    description: string;
    color: IconColor;
    onClick?: () => void;
  }) => {
    const colors = iconColorClasses[color];
    return (
      <button
        onClick={onClick ?? (() => format && handleExport(format))}
        className="flex items-start gap-3 w-full rounded-lg border border-border bg-card p-4 hover:border-violet-300 hover:shadow-md transition-all text-left"
      >
        <div className={cn("rounded-lg p-2", colors.bg)}>
          <Icon className={cn("h-5 w-5", colors.text)} />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-medium text-foreground">
            {label}
          </p>
          <p className="text-xs text-muted-foreground mt-0.5">{description}</p>
        </div>
      </button>
    );
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-foreground">
          {t("sd.export.title")}
        </h2>
        <p className="text-sm text-muted-foreground mt-1">
          {t("sd.export.desc")}
        </p>
      </div>

      {/* Export current project */}
      <div className="space-y-3">
        <h3 className="text-sm font-semibold text-foreground">
          {t("sd.export.currentProject")}
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <ExportButton
            format="json"
            icon={FileJson}
            label="JSON"
            description={t("sd.export.jsonDesc")}
            color="blue"
          />
          <ExportButton
            format="word"
            icon={FileDown}
            label="Word (.docx)"
            description={t("sd.export.wordDesc")}
            color="indigo"
          />
          <ExportButton
            icon={FileSpreadsheet}
            label="Excel (.xlsx)"
            description={t("sd.export.excelDesc")}
            color="emerald"
            onClick={() => setExcelModalOpen(true)}
          />
          <ExportButton
            format="markdown"
            icon={FileText}
            label="Markdown"
            description={t("sd.export.markdownDesc")}
            color="amber"
          />
          <ExportButton
            icon={FileUp}
            label={t("sd.export.template")}
            description={t("sd.export.templateDesc")}
            color="violet"
            onClick={() => setTemplateOpen(true)}
          />
          <ExportButton
            icon={FolderArchive}
            label={t("sd.export.linkr")}
            description={t("sd.export.linkrDesc")}
            color="blue"
            onClick={handleLinkrExport}
          />
        </div>
      </div>

      {/* Excel data collection modal */}
      {excelModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50" onClick={() => setExcelModalOpen(false)}>
          <div
            className="w-full max-w-xl mx-4 max-h-[85vh] flex flex-col rounded-xl border border-border bg-card shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-border shrink-0">
              <h3 className="text-lg font-semibold text-foreground">
                {t("sd.export.dataCollectionTitle")}
              </h3>
              <button
                onClick={() => setExcelModalOpen(false)}
                className="rounded p-1 text-muted-foreground hover:text-foreground hover:bg-accent transition-colors"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto px-6 py-4 space-y-3">
              <p className="text-xs text-muted-foreground">
                {t("sd.export.dataCollectionDesc")}
              </p>

              {/* Column list */}
              <DndContext
                sensors={sensors}
                collisionDetection={closestCenter}
                modifiers={[restrictToVerticalAxis]}
                onDragEnd={handleDragEnd}
              >
                <SortableContext items={dcColumns.map((c) => c.id)} strategy={verticalListSortingStrategy}>
                  <div className="space-y-2">
                    {dcColumns.map((col) => (
                      <SortableColumnRow
                        key={col.id}
                        col={col}
                        onUpdate={updateColumn}
                        onDelete={deleteColumn}
                        t={t}
                      />
                    ))}
                  </div>
                </SortableContext>
              </DndContext>

              {/* Add column */}
              <button
                onClick={addColumn}
                className="flex items-center gap-1.5 text-xs text-violet-600 dark:text-violet-400 hover:text-violet-700 dark:hover:text-violet-300 transition-colors"
              >
                <Plus className="h-3.5 w-3.5" />
                {t("sd.export.addColumn")}
              </button>
            </div>

            {/* Footer */}
            <div className="flex justify-end gap-2 px-6 py-4 border-t border-border shrink-0">
              <button
                onClick={() => setExcelModalOpen(false)}
                className="rounded-lg px-4 py-2 text-sm text-muted-foreground hover:text-foreground hover:bg-accent transition-colors"
              >
                {t("sd.cancel")}
              </button>
              <button
                onClick={handleExcelExport}
                className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700 transition-colors"
              >
                {t("sd.export.excel")}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Template modal */}
      {templateOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50" onClick={() => { setTemplateOpen(false); setTemplateFile(null); }}>
          <div
            className="w-full max-w-lg mx-4 max-h-[85vh] flex flex-col rounded-xl border border-border bg-card shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-border shrink-0">
              <h3 className="text-lg font-semibold text-foreground">
                {t("sd.export.templateTitle")}
              </h3>
              <button
                onClick={() => { setTemplateOpen(false); setTemplateFile(null); }}
                className="rounded p-1 text-muted-foreground hover:text-foreground hover:bg-accent transition-colors"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4">
              {/* Upload zone */}
              <div>
                <p className="text-sm font-medium text-foreground mb-1.5">
                  {t("sd.export.templateUpload")}
                </p>
                <label className="flex flex-col items-center justify-center w-full h-28 border-2 border-dashed border-border rounded-lg cursor-pointer hover:border-violet-400 hover:bg-violet-50/50 dark:hover:bg-violet-900/10 transition-colors">
                  <Upload className="h-6 w-6 text-muted-foreground mb-1.5" />
                  <span className="text-xs text-muted-foreground">
                    {templateFile ? templateFile.name : t("sd.export.templateDragOrClick")}
                  </span>
                  <input
                    type="file"
                    accept=".docx"
                    className="hidden"
                    onChange={(e) => setTemplateFile(e.target.files?.[0] || null)}
                  />
                </label>
              </div>

              {/* Placeholder reference */}
              <div>
                <p className="text-xs font-medium text-foreground mb-1.5">
                  {t("sd.export.templatePlaceholders")}
                </p>
                <div className="max-h-48 overflow-y-auto rounded-lg border border-border bg-muted/30 p-3">
                  <table className="w-full text-xs">
                    <tbody>
                      {TEMPLATE_PLACEHOLDERS.map((p) => (
                        <tr key={p.tag}>
                          <td className="pr-3 py-0.5 align-baseline whitespace-nowrap font-mono text-violet-600 dark:text-violet-400">
                            [[{p.tag}]]
                          </td>
                          <td className="py-0.5 align-baseline text-muted-foreground">
                            {t(p.descKey)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            {/* Footer */}
            <div className="flex justify-end gap-2 px-6 py-4 border-t border-border shrink-0">
              <button
                onClick={() => { setTemplateOpen(false); setTemplateFile(null); }}
                className="rounded-lg px-4 py-2 text-sm text-muted-foreground hover:text-foreground hover:bg-accent transition-colors"
              >
                {t("sd.cancel")}
              </button>
              <button
                onClick={handleTemplateExport}
                disabled={!templateFile || templateExporting}
                className="rounded-lg bg-violet-600 px-4 py-2 text-sm font-medium text-white hover:bg-violet-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              >
                {templateExporting ? t("sd.export.exporting") : t("sd.export.exportAction")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
