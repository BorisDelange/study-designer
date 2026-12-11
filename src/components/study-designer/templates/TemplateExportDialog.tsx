import { useEffect, useId, useState } from "react";
import { stampAuthored } from "@/lib/user-profile";
import { FileText, Settings2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DialogShell } from "@/components/ui/dialog-shell";
import { FileDropZone } from "@/components/ui/file-drop-zone";
import { Label } from "@/components/ui/label";
import { useTemplateLibrary } from "@/hooks/use-template-library";
import { getLocalizedPath, languages, type Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import type { DocxInspection } from "@/lib/study-designer/template-inspect";
import { newTemplate } from "@/lib/study-designer/template-library";
import { TEMPLATE_PLACEHOLDERS } from "@/lib/study-designer/template-placeholders";
import { getLastUsedTemplateId, setLastUsedTemplateId } from "@/lib/study-designer/template-store";
import PlaceholderReport from "./PlaceholderReport";
import { DOCX_ACCEPT, pickFiles } from "./pick-files";

type Source = "library" | "file";

interface TemplateExportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Fills the template with the protocol and downloads it; resolves false when that failed. */
  onExport: (template: ArrayBuffer) => Promise<boolean>;
  t: (key: string) => string;
}

function templatesPageHref(): string {
  const lang = document.documentElement.lang;
  return getLocalizedPath("/templates", (lang in languages ? lang : "fr") as Locale);
}

/**
 * Export from a Word template: one of the user's templates (the last used one
 * preselected), or a one-off file, which can be kept in the library on the way.
 */
export default function TemplateExportDialog({ open, onOpenChange, onExport, t }: TemplateExportDialogProps) {
  const ids = useId();
  const { templates, save } = useTemplateLibrary(open);
  const [source, setSource] = useState<Source>("library");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [file, setFile] = useState<{ name: string; data: ArrayBuffer; inspection: DocxInspection } | null>(null);
  const [keep, setKeep] = useState(false);
  const [busy, setBusy] = useState(false);
  const [lastUsedId, setLastUsedId] = useState<string | null>(null);

  // Each opening starts from the library and the last used template, once the library is read.
  useEffect(() => {
    if (!open) {
      setFile(null);
      setKeep(false);
      return;
    }
    if (templates === null) return;
    const last = getLastUsedTemplateId();
    setLastUsedId(last);
    setSource(templates.length ? "library" : "file");
    setSelectedId(templates.find((tpl) => tpl.id === last)?.id ?? templates[0]?.id ?? null);
  }, [open, templates]);

  const selected = templates?.find((tpl) => tpl.id === selectedId) ?? null;
  const ready = source === "library" ? selected !== null : file !== null && file.inspection.ok;

  async function chooseFile(files?: File[]) {
    const [picked] = files ?? (await pickFiles({ accept: DOCX_ACCEPT }));
    if (!picked) return;
    const data = await picked.arrayBuffer();
    const { inspectDocx } = await import("@/lib/study-designer/template-inspect");
    setFile({ name: picked.name, data, inspection: inspectDocx(data) });
  }

  async function handleExport() {
    const data = source === "library" ? selected?.data : file?.data;
    if (!data) return;
    setBusy(true);
    try {
      if (!(await onExport(data))) return;
      if (source === "library" && selected) setLastUsedTemplateId(selected.id);
      if (source === "file" && file && keep) {
        const kept = newTemplate(file.data, file.name, { authored: stampAuthored() });
        try {
          await save([kept]);
          setLastUsedTemplateId(kept.id);
        } catch (err) {
          console.error("Saving the template failed:", err);
        }
      }
      onOpenChange(false);
    } finally {
      setBusy(false);
    }
  }

  return (
    <DialogShell
      open={open}
      onOpenChange={onOpenChange}
      kind="settings"
      title={t("sd.export.templateTitle")}
      onConfirm={handleExport}
      confirmLabel={t("sd.export.exportAction")}
      confirmDisabled={!ready}
      busy={busy}
      cancelLabel={t("sd.cancel")}
      footerExtra={
        <Button asChild variant="ghost" size="sm" className="gap-1.5 text-muted-foreground">
          <a href={open ? templatesPageHref() : "#"}>
            <Settings2 size={14} />
            {t("sd.export.templateManage")}
          </a>
        </Button>
      }
    >
      <div role="radiogroup" aria-label={t("sd.export.templateSource")} className="flex gap-1.5">
        {(["library", "file"] as const).map((value) => (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={source === value}
            onClick={() => setSource(value)}
            className={cn(
              "rounded-full border px-2.5 py-0.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              source === value ? "border-transparent bg-violet-500/10 text-violet-700 dark:text-violet-300" : "text-muted-foreground hover:bg-accent hover:text-foreground",
            )}
          >
            {t(value === "library" ? "sd.export.templateSourceLibrary" : "sd.export.templateSourceFile")}
          </button>
        ))}
      </div>

      {source === "library" ? (
        templates !== null && templates.length === 0 ? (
          <p className="rounded-lg border border-dashed p-4 text-center text-xs text-muted-foreground">{t("sd.export.templateLibraryEmpty")}</p>
        ) : (
          <div role="radiogroup" aria-label={t("sd.export.templateSourceLibrary")} className="max-h-56 space-y-1 overflow-y-auto">
            {(templates ?? []).map((tpl) => {
              const checked = tpl.id === selectedId;
              return (
                <button
                  key={tpl.id}
                  type="button"
                  role="radio"
                  aria-checked={checked}
                  aria-label={tpl.name}
                  onClick={() => setSelectedId(tpl.id)}
                  className={cn(
                    "flex w-full items-center gap-3 rounded-lg border px-3 py-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    checked ? "border-primary bg-primary/5" : "hover:bg-accent",
                  )}
                >
                  <FileText size={16} className="shrink-0 text-blue-600 dark:text-blue-400" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm text-foreground">{tpl.name}</span>
                    <span className="block truncate text-xs text-muted-foreground">{tpl.description || tpl.fileName}</span>
                  </span>
                  {tpl.id === lastUsedId && <span className="shrink-0 text-[10px] text-muted-foreground">{t("sd.export.templateLastUsed")}</span>}
                </button>
              );
            })}
          </div>
        )
      ) : (
        <div className="space-y-3">
          <FileDropZone
            icon={<Upload size={20} className="text-muted-foreground" />}
            label={file ? file.name : t("sd.export.templateDragOrClick")}
            onClick={() => void chooseFile()}
            onDropFiles={(files) => void chooseFile(files)}
          />
          {file && <PlaceholderReport inspection={file.inspection} t={t} />}
          <div className="flex items-center gap-2">
            <Checkbox id={`${ids}-keep`} checked={keep} onCheckedChange={(v) => setKeep(v === true)} />
            <Label htmlFor={`${ids}-keep`} className="font-normal">{t("sd.export.templateSave")}</Label>
          </div>
        </div>
      )}

      <details className="group">
        <summary className="cursor-pointer text-xs font-medium text-muted-foreground hover:text-foreground">{t("sd.export.templatePlaceholders")}</summary>
        <div className="mt-2 max-h-48 overflow-y-auto rounded-lg border bg-muted/30 p-3">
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
      </details>
    </DialogShell>
  );
}
