import { useEffect, useMemo, useState } from "react";
import { FileText, Settings2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DialogShell } from "@/components/ui/dialog-shell";
import { useTemplateLibrary } from "@/hooks/use-template-library";
import { useProtocolTemplates } from "@/hooks/use-protocol-templates";
import { getLocalizedPath, languages, type Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { localizedText, type ProtocolTemplate } from "@/lib/study-designer/protocol-template";
import { currentVersion } from "@/lib/study-designer/protocol-template-library";
import { getLastUsedTemplateId, setLastUsedTemplateId } from "@/lib/study-designer/template-store";

interface TemplateExportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Fills the template with the protocol and downloads it; resolves false when that failed. */
  onExport: (template: ArrayBuffer) => Promise<boolean>;
  /** The protocol's template: its Word exports come first. */
  protocolTemplate: ProtocolTemplate;
  t: (key: string) => string;
  locale: string;
}

function templatesPageHref(): string {
  const lang = document.documentElement.lang;
  return getLocalizedPath("/templates", (lang in languages ? lang : "fr") as Locale);
}

interface WordChoice {
  id: string;
  name: string;
  detail: string;
  data?: ArrayBuffer;
}

/**
 * Export from a Word template: the protocol's template's Word exports, then those of the
 * other templates of this browser (a Word layout can serve another structure), the last used
 * one preselected. They are added on the Templates page, in a template's Exports tab.
 */
export default function TemplateExportDialog({ open, onOpenChange, onExport, protocolTemplate, t, locale }: TemplateExportDialogProps) {
  const { templates: files } = useTemplateLibrary(open);
  const { templates: library } = useProtocolTemplates();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [lastUsedId, setLastUsedId] = useState<string | null>(null);

  const groups = useMemo(() => {
    const bytes = new Map((files ?? []).map((f) => [f.id, f.data]));
    const seen = new Set<string>();
    const choices = (template: ProtocolTemplate): WordChoice[] =>
      (template.exports ?? [])
        .filter((e) => e.format === "docx" && !e.builtin && !seen.has(e.id))
        .map((e) => {
          seen.add(e.id);
          return { id: e.id, name: localizedText(e.name, locale) || e.fileName || e.id, detail: localizedText(e.description, locale) || e.fileName || "", data: bytes.get(e.id) };
        });
    const own = { title: t("sd.export.templateOwn").replace("{name}", localizedText(protocolTemplate.name, locale)), choices: choices(protocolTemplate) };
    const others = library
      .filter((e) => e.template.lineageId !== protocolTemplate.lineageId)
      .map((e) => ({ title: localizedText(e.template.name, locale), choices: choices(currentVersion(e)) }));
    return [own, ...others].filter((g) => g.choices.length > 0);
  }, [files, library, protocolTemplate, locale, t]);
  const all = groups.flatMap((g) => g.choices);

  // Each opening preselects the last used template, once the files are read.
  useEffect(() => {
    if (!open || files === null) return;
    const last = getLastUsedTemplateId();
    setLastUsedId(last);
    const usable = all.filter((c) => c.data);
    setSelectedId(usable.find((c) => c.id === last)?.id ?? usable[0]?.id ?? null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, files]);

  const selected = all.find((c) => c.id === selectedId && c.data) ?? null;
  const empty = files !== null && all.length === 0;

  async function handleExport() {
    if (!selected?.data) return;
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
        <div role="radiogroup" aria-label={t("sd.export.templateSourceLibrary")} className="max-h-80 space-y-3 overflow-y-auto">
          {groups.map((g, gi) => (
            <div key={gi} className="space-y-1">
              <p className="text-xs font-medium text-muted-foreground">{g.title}</p>
              {g.choices.map((c) => {
                const checked = c.id === selectedId;
                return (
                  <button
                    key={c.id}
                    type="button"
                    role="radio"
                    aria-checked={checked}
                    aria-label={c.name}
                    disabled={!c.data}
                    onClick={() => setSelectedId(c.id)}
                    className={cn(
                      "flex w-full items-center gap-3 rounded-lg border px-3 py-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50",
                      checked ? "border-primary bg-primary/5" : "hover:bg-accent",
                    )}
                  >
                    <FileText size={16} className="shrink-0 text-blue-600 dark:text-blue-400" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm text-foreground">{c.name}</span>
                      <span className="block truncate text-xs text-muted-foreground">{c.data ? c.detail : t("sd.ptpl.fileMissing")}</span>
                    </span>
                    {c.id === lastUsedId && <span className="shrink-0 text-[10px] text-muted-foreground">{t("sd.export.templateLastUsed")}</span>}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      )}
    </DialogShell>
  );
}
