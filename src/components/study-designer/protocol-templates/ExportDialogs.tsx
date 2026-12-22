import { useEffect, useState } from "react";
import { Download, Eye, FileText, FileType, Globe, Printer, Upload, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DialogShell } from "@/components/ui/dialog-shell";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { conditionFields, localizedText, type ExportCondition, type ExportTemplate } from "@/lib/study-designer/protocol-template";
import { formatFileSize } from "@/lib/study-designer/template-library";
import type { DocxInspection } from "@/lib/study-designer/template-inspect";
import PlaceholderReport from "../templates/PlaceholderReport";
import { FieldLabel, FormField } from "../ui/FormField";
import { useWorkspace } from "./workspace-context";

/** What an export is made from: a format written from the template, or a Word file of one's own. */
export type ExportKind = "html" | "pdf" | "word" | "md" | "word-file";

export const EXPORT_KINDS: { kind: ExportKind; icon: LucideIcon; tint: string }[] = [
  { kind: "html", icon: Globe, tint: "bg-orange-500/10 text-orange-600 dark:text-orange-400" },
  { kind: "pdf", icon: Printer, tint: "bg-red-500/10 text-red-600 dark:text-red-400" },
  { kind: "word", icon: FileText, tint: "bg-blue-500/10 text-blue-600 dark:text-blue-400" },
  { kind: "md", icon: FileType, tint: "bg-slate-500/10 text-slate-600 dark:text-slate-400" },
  { kind: "word-file", icon: Upload, tint: "bg-blue-500/10 text-blue-600 dark:text-blue-400" },
];

interface ExportFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The export edited; none to add one, its format then chosen here. */
  editing?: ExportTemplate;
  /** Adds the export, or saves the edited one's name and description (in the page's language) and its condition. */
  onSave: (values: { name: string; description: string; kind: ExportKind; when: ExportCondition | undefined }) => void;
}

/** Radix Select forbids an empty value: this one stands for "always offered". */
const ALWAYS = "__always__";

/**
 * An export's name and description, written in the page's language (each language kept), and,
 * when it is added, its format: HTML, PDF, Word or Markdown, written from the template (the
 * app's report and Word document laid out with its placeholders), or a Word file of one's own.
 * And when a protocol is offered it: always, or on the answers of one of the template's choice
 * fields (a single-centre protocol's document, a multicentre one's).
 */
export function ExportFormDialog({ open, onOpenChange, editing, onSave }: ExportFormDialogProps) {
  const { t, lang, locale, template } = useWorkspace();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [kind, setKind] = useState<ExportKind>("html");
  const [whenField, setWhenField] = useState("");
  const [whenValues, setWhenValues] = useState<string[]>([]);
  const fields = conditionFields(template);
  const field = fields.find((f) => f.id === whenField);

  useEffect(() => {
    if (!open) return;
    setName(editing ? (editing.name[lang] ?? "") : "");
    setDescription(editing?.description?.[lang] ?? "");
    setKind("html");
    setWhenField(editing?.when?.field ?? "");
    setWhenValues(editing?.when?.values ?? []);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const fallbackName = editing ? localizedText(editing.name, locale) : t(`sd.ptpl.newExport.${kind === "word-file" ? "word" : kind}`);
  // Only the answers the field still offers; a field and no answer ticked is no condition.
  const values = (field?.options ?? []).map((o) => o.id).filter((id) => whenValues.includes(id));
  const when: ExportCondition | undefined = field && values.length ? { field: field.id, values } : undefined;
  const unchanged =
    !!editing && name === (editing.name[lang] ?? "") && description === (editing.description?.[lang] ?? "") && JSON.stringify(when ?? null) === JSON.stringify(editing.when ?? null);

  return (
    <DialogShell
      open={open}
      onOpenChange={onOpenChange}
      kind="form"
      title={t(editing ? "sd.ptpl.exportEditTitle" : "sd.ptpl.addExport")}
      onConfirm={() => {
        onSave({ name: name.trim() || fallbackName, description: description.trim(), kind, when });
        onOpenChange(false);
      }}
      confirmLabel={editing ? undefined : kind === "word-file" ? t("sd.ptpl.exportPickFile") : t("sd.ptpl.exportCreate")}
      confirmDisabled={unchanged}
      dirtyTracked={!!editing}
    >
      <FormField label={t("sd.ptpl.exportName")} value={name} onChange={setName} placeholder={fallbackName} info={t("sd.labels.inPageLanguage")} />
      <FormField label={t("sd.ptpl.exportDescription")} value={description} onChange={setDescription} info={`${t("sd.ptpl.exportDescriptionInfo")} ${t("sd.labels.inPageLanguage")}`} />
      {fields.length > 0 && (
        <div className="space-y-2">
          <FieldLabel label={t("sd.ptpl.exportWhen")} htmlFor="sd-export-when" info={t("sd.ptpl.exportWhenInfo")} />
          <Select
            value={whenField || ALWAYS}
            onValueChange={(v) => {
              setWhenField(v === ALWAYS ? "" : v);
              setWhenValues([]);
            }}
          >
            <SelectTrigger id="sd-export-when" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALWAYS}>{t("sd.ptpl.exportWhenAlways")}</SelectItem>
              {fields.map((f) => (
                <SelectItem key={f.id} value={f.id}>
                  {t("sd.ptpl.exportWhenField").replace("{field}", localizedText(f.label, locale))}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {field && (
            <div className="space-y-1.5 rounded-md border p-2.5" role="group" aria-label={t("sd.ptpl.exportWhenAnswers")}>
              <p className="text-xs text-muted-foreground">{t("sd.ptpl.exportWhenAnswers")}</p>
              {(field.options ?? []).map((o) => (
                <div key={o.id} className="flex items-center gap-2">
                  <Checkbox
                    id={`sd-export-when-${o.id}`}
                    checked={whenValues.includes(o.id)}
                    onCheckedChange={(v) => setWhenValues((list) => (v === true ? [...list, o.id] : list.filter((x) => x !== o.id)))}
                  />
                  <Label htmlFor={`sd-export-when-${o.id}`} className="text-sm font-normal text-foreground">
                    {localizedText(o.label, locale)}
                  </Label>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
      {!editing && (
        <fieldset className="space-y-1.5">
          <legend className="mb-1.5">
            <FieldLabel label={t("sd.ptpl.exportFormat")} />
          </legend>
          <div className="grid gap-2" role="radiogroup" aria-label={t("sd.ptpl.exportFormat")}>
            {EXPORT_KINDS.map(({ kind: k, icon: Icon, tint }) => (
              <button
                key={k}
                type="button"
                role="radio"
                aria-checked={kind === k}
                onClick={() => setKind(k)}
                className={cn(
                  "flex cursor-pointer items-start gap-3 rounded-lg border p-2.5 text-left transition-colors",
                  kind === k ? "border-primary bg-primary/5" : "border-border hover:bg-accent",
                )}
              >
                <span className={cn("flex size-8 shrink-0 items-center justify-center rounded-md", tint)}>
                  <Icon size={16} />
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-medium text-foreground">{t(`sd.ptpl.addExport.${k === "word-file" ? "wordFile" : k}`)}</span>
                  <span className="block text-xs text-muted-foreground">{t(`sd.ptpl.addExport.${k === "word-file" ? "wordFile" : k}Desc`)}</span>
                </span>
              </button>
            ))}
          </div>
        </fieldset>
      )}
    </DialogShell>
  );
}

interface WordExportDialogProps {
  exp: ExportTemplate | null;
  onOpenChange: (open: boolean) => void;
  inspection: DocxInspection | null;
  onDownload: () => void;
  /** The file filled with the example study, as a protocol will write it. */
  onDownloadPreview: () => void;
  onReplace: () => void;
}

/** A Word export opened: its file, the placeholders it uses (and the unknown ones), download (as it is, or filled with the example study) and replace. */
export function WordExportDialog({ exp, onOpenChange, inspection, onDownload, onDownloadPreview, onReplace }: WordExportDialogProps) {
  const { t, locale } = useWorkspace();
  const name = exp ? localizedText(exp.name, locale) : "";
  return (
    <DialogShell open={exp !== null} onOpenChange={onOpenChange} kind="settings" title={name} description={exp ? [exp.fileName, exp.size !== undefined ? formatFileSize(exp.size, locale) : ""].filter(Boolean).join(" · ") : undefined}>
      {exp && (
        <div className="space-y-4">
          {localizedText(exp.description, locale) && <p className="text-sm text-muted-foreground">{localizedText(exp.description, locale)}</p>}
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" className="gap-1" onClick={onDownload} disabled={!inspection}>
              <Download size={14} />
              {t("sd.ptpl.download")}
            </Button>
            <TooltipProvider delayDuration={300}>
              <Tooltip>
                {/* A disabled button gets no pointer events: its wrapper takes the hover. */}
                <TooltipTrigger asChild>
                  <span tabIndex={inspection ? undefined : 0}>
                    <Button variant="outline" size="sm" className="gap-1" onClick={onDownloadPreview} disabled={!inspection}>
                      <Eye size={14} />
                      {t("sd.ptpl.downloadPreview")}
                    </Button>
                  </span>
                </TooltipTrigger>
                <TooltipContent className="max-w-64 text-pretty">{t("sd.ptpl.downloadPreviewHint")}</TooltipContent>
              </Tooltip>
            </TooltipProvider>
            <Button variant="outline" size="sm" className="gap-1" onClick={onReplace}>
              <Upload size={14} />
              {t("sd.ptpl.replaceFile")}
            </Button>
          </div>
          {inspection ? <PlaceholderReport inspection={inspection} t={t} /> : <p className="text-sm text-destructive">{t("sd.ptpl.fileMissing")}</p>}
        </div>
      )}
    </DialogShell>
  );
}
