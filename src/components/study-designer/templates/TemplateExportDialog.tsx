import { useEffect, useState } from "react";
import { FileText, Settings2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DialogShell } from "@/components/ui/dialog-shell";
import { useTemplateLibrary } from "@/hooks/use-template-library";
import { getLocalizedPath, languages, type Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { getLastUsedTemplateId, setLastUsedTemplateId } from "@/lib/study-designer/template-store";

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
 * Export from a Word template: one of the user's templates, the last used one
 * preselected. Templates are added and checked on the templates page, which the
 * dialog links to.
 */
export default function TemplateExportDialog({ open, onOpenChange, onExport, t }: TemplateExportDialogProps) {
  const { templates } = useTemplateLibrary(open);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [lastUsedId, setLastUsedId] = useState<string | null>(null);

  // Each opening preselects the last used template, once the library is read.
  useEffect(() => {
    if (!open || templates === null) return;
    const last = getLastUsedTemplateId();
    setLastUsedId(last);
    setSelectedId(templates.find((tpl) => tpl.id === last)?.id ?? templates[0]?.id ?? null);
  }, [open, templates]);

  const selected = templates?.find((tpl) => tpl.id === selectedId) ?? null;
  const empty = templates !== null && templates.length === 0;

  async function handleExport() {
    if (!selected) return;
    setBusy(true);
    try {
      if (!(await onExport(selected.data))) return;
      setLastUsedTemplateId(selected.id);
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
      confirmDisabled={selected === null}
      busy={busy}
      cancelLabel={t("sd.cancel")}
      footerExtra={
        empty ? undefined : (
          <Button asChild variant="ghost" size="sm" className="gap-1.5 text-muted-foreground">
            <a href={open ? templatesPageHref() : "#"}>
              <Settings2 size={14} />
              {t("sd.export.templateManage")}
            </a>
          </Button>
        )
      }
    >
      {empty ? (
        <div className="space-y-3 rounded-lg border border-dashed p-4 text-center">
          <p className="text-xs text-muted-foreground">{t("sd.export.templateLibraryEmpty")}</p>
          <Button asChild size="sm" variant="outline" className="gap-1.5">
            <a href={open ? templatesPageHref() : "#"}>
              <Settings2 size={14} />
              {t("sd.export.templateGoToLibrary")}
            </a>
          </Button>
        </div>
      ) : (
        <div role="radiogroup" aria-label={t("sd.export.templateSourceLibrary")} className="max-h-72 space-y-1 overflow-y-auto">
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
      )}
    </DialogShell>
  );
}
