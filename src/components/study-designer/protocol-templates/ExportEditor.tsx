import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, Braces, Eye, FileCode2, FileText, Globe, Paintbrush, Save, Settings2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useResizableSidebar, RESIZE_HANDLE_ACTIVE, RESIZE_HANDLE_CLASS } from "@/hooks/use-resizable-sidebar";
import { cn } from "@/lib/utils";
import { createExampleProtocol } from "@/lib/study-designer/example-study";
import { buildExportData, renderHtmlExport, renderMarkdownExport } from "@/lib/study-designer/export-render";
import { HTML_OUTPUTS, localizedText, type ExportTemplate, type HtmlOutput } from "@/lib/study-designer/protocol-template";
import { CodeEditor } from "../ui/CodeEditor";
import ConfirmDialog from "../ui/ConfirmDialog";
import { FieldLabel } from "../ui/FormField";
import { MarkdownPreview } from "../ui/MarkdownEditor";
import PlaceholderPanel from "./PlaceholderPanel";
import { useWorkspace } from "./workspace-context";

type FileKey = "source" | "style";
type Pane = "preview" | "placeholders" | "settings";

interface Draft {
  name: string;
  description: string;
  source: string;
  style: string;
  outputs: HtmlOutput[];
}

const draftOf = (e: ExportTemplate, lang: string): Draft => ({
  name: e.name[lang as "fr"] ?? "",
  description: e.description?.[lang as "fr"] ?? "",
  source: e.source ?? "",
  style: e.style ?? "",
  outputs: e.outputs?.length ? [...e.outputs] : [...HTML_OUTPUTS],
});

/**
 * An HTML or Markdown export, edited as Linkr edits a plugin: over the whole page but the
 * site's sidebar. At the left its files (an HTML export's body and stylesheet, a Markdown
 * export's text), then the one open in the code editor (Monaco, highlighted), and at the right
 * its preview with the example study, the placeholders (a click inserts one at the cursor) and
 * its settings. Kept on *Save* (or Cmd/Ctrl+S); leaving with changes asks first.
 */
export default function ExportEditor({ exportId, onClose }: { exportId: string; onClose: () => void }) {
  const ws = useWorkspace();
  const { template, t, locale, lang } = ws;
  const saved = template.exports?.find((e) => e.id === exportId);
  const [draft, setDraft] = useState<Draft>(() => (saved ? draftOf(saved, lang) : draftOf({ id: exportId, format: "md", name: {} }, lang)));
  const [file, setFile] = useState<FileKey>("source");
  const [pane, setPane] = useState<Pane>("preview");
  const [confirmLeave, setConfirmLeave] = useState(false);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const editorRef = useRef<any>(null);
  const { width, handleProps, resizing } = useResizableSidebar({ defaultWidth: 520, minWidth: 320, maxWidth: 1100, storageKey: "linkr-sd-export-editor-preview-width", anchor: "right" });

  const html = saved?.format === "html";
  const dirty = !!saved && JSON.stringify(draft) !== JSON.stringify(draftOf(saved, lang));

  function save() {
    if (!saved || !dirty) return;
    const next: ExportTemplate = {
      ...saved,
      name: { ...saved.name, [lang]: draft.name },
      source: draft.source,
      ...(html ? { style: draft.style || undefined, outputs: draft.outputs.length && draft.outputs.length < HTML_OUTPUTS.length ? draft.outputs : undefined } : {}),
    };
    const description = { ...(saved.description ?? {}), [lang]: draft.description.trim() };
    next.description = Object.values(description).some((v) => v?.trim()) ? description : undefined;
    ws.change({ ...template, exports: (template.exports ?? []).map((e) => (e.id === saved.id ? next : e)) });
  }
  const leave = () => (dirty ? setConfirmLeave(true) : onClose());

  // Cmd/Ctrl+S saves.
  const saveRef = useRef(save);
  saveRef.current = save;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        saveRef.current();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  if (!saved || (saved.format !== "html" && saved.format !== "md")) return null;

  const files: { key: FileKey; name: string; language: string; icon: typeof FileCode2 }[] = html
    ? [
        { key: "source", name: "index.html", language: "html", icon: FileCode2 },
        { key: "style", name: "style.css", language: "css", icon: Paintbrush },
      ]
    : [{ key: "source", name: "document.md", language: "markdown", icon: FileText }];
  const current = files.find((f) => f.key === file) ?? files[0];

  /** A placeholder at the cursor of the file open, as if typed (Cmd/Ctrl+Z undoes it). */
  function insert(snippet: string) {
    const editor = editorRef.current;
    if (editor && current.key === "source") {
      const selection = editor.getSelection();
      editor.executeEdits("placeholder", [{ range: selection, text: snippet, forceMoveMarkers: true }]);
      editor.focus();
      return;
    }
    // The stylesheet takes no placeholder: it goes at the end of the body.
    setDraft((d) => ({ ...d, source: `${d.source}${d.source.endsWith("\n") || !d.source ? "" : "\n"}${snippet}` }));
    setFile("source");
  }

  const name = draft.name || localizedText(saved.name, locale);
  const PANES: { id: Pane; label: string; icon: typeof Eye }[] = [
    { id: "preview", label: t("sd.ptpl.editor.preview"), icon: Eye },
    { id: "placeholders", label: t("sd.ptpl.editor.placeholders"), icon: Braces },
    { id: "settings", label: t("sd.ptpl.editor.settings"), icon: Settings2 },
  ];

  return (
    <div role="region" aria-label={t("sd.ptpl.editor.title").replace("{name}", name)} className="absolute inset-0 z-30 flex flex-col bg-background animate-in fade-in-0 slide-in-from-left-8 duration-200">
      {/* Header: back, the export's name and format, Save. */}
      <div className="flex h-11 shrink-0 items-center gap-2 border-b px-3">
        <Button variant="ghost" size="icon-sm" onClick={leave} aria-label={t("sd.ptpl.editor.back")} title={t("sd.ptpl.editor.back")}>
          <ArrowLeft size={15} />
        </Button>
        <span className={cn("flex size-6 shrink-0 items-center justify-center rounded-md", html ? "bg-violet-500/10 text-violet-600" : "bg-slate-500/10 text-slate-600")}>
          {html ? <Globe size={13} /> : <FileText size={13} />}
        </span>
        <input
          value={draft.name}
          placeholder={localizedText(saved.name, locale)}
          onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))}
          aria-label={t("sd.ptpl.exportName")}
          className="h-7 min-w-0 max-w-80 flex-1 rounded border border-transparent bg-transparent px-1.5 text-sm font-medium text-foreground hover:border-input focus:border-input focus:outline-none"
        />
        <Badge variant="outline" className="font-mono text-[10px]">
          {html ? "HTML" : "Markdown"}
        </Badge>
        <span className="flex-1" />
        {dirty && <span className="text-xs text-muted-foreground">{t("sd.ptpl.editor.unsaved")}</span>}
        <Button size="sm" className="h-7 gap-1.5" onClick={save} disabled={!dirty} title={`${t("sd.readme.save")} (⌘S)`}>
          <Save size={13} />
          {t("sd.readme.save")}
        </Button>
      </div>

      <div className="flex min-h-0 flex-1">
        {/* Files */}
        <nav aria-label={t("sd.ptpl.editor.files")} className="flex w-48 shrink-0 flex-col border-r bg-muted/20">
          <p className="px-3 pt-3 pb-1 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">{t("sd.ptpl.editor.files")}</p>
          <ul className="px-1.5">
            {files.map((f) => (
              <li key={f.key}>
                <button
                  type="button"
                  aria-current={f.key === current.key ? "true" : undefined}
                  onClick={() => setFile(f.key)}
                  className={cn("flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left font-mono text-xs transition-colors", f.key === current.key ? "bg-accent font-medium text-foreground" : "text-muted-foreground hover:bg-accent/50")}
                >
                  <f.icon size={13} className="shrink-0" />
                  {f.name}
                </button>
              </li>
            ))}
          </ul>
          <p className="mt-auto p-3 text-[11px] leading-4 text-muted-foreground">{t(html ? "sd.ptpl.htmlHelp" : "sd.ptpl.mdHelp")}</p>
        </nav>

        {/* Code */}
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="flex h-8 shrink-0 items-center border-b bg-muted/30 px-1">
            <span className="flex h-full items-center gap-1.5 border-b-2 border-primary px-3 font-mono text-xs text-foreground">
              <current.icon size={12} />
              {current.name}
            </span>
          </div>
          <CodeEditor
            key={current.key}
            label={current.name}
            language={current.language}
            value={draft[current.key]}
            onChange={(v) => setDraft((d) => ({ ...d, [current.key]: v }))}
            onMount={(editor) => (editorRef.current = editor)}
            bare
            className="min-h-0 flex-1"
          />
        </div>

        {/* Preview, placeholders, settings */}
        <div style={{ width }} className="relative flex shrink-0 flex-col border-l">
          <div {...handleProps} role="separator" aria-orientation="vertical" aria-label={t("sd.ptpl.editor.resize")} className={cn(RESIZE_HANDLE_CLASS, "left-0", resizing && RESIZE_HANDLE_ACTIVE)} />
          <div role="tablist" className="flex h-8 shrink-0 items-center gap-0.5 border-b bg-muted/30 px-1">
            {PANES.map((p) => (
              <button
                key={p.id}
                type="button"
                role="tab"
                aria-selected={pane === p.id}
                onClick={() => setPane(p.id)}
                className={cn("flex h-full items-center gap-1.5 border-b-2 px-3 text-xs transition-colors", pane === p.id ? "border-primary font-medium text-foreground" : "border-transparent text-muted-foreground hover:text-foreground")}
              >
                <p.icon size={12} />
                {p.label}
              </button>
            ))}
          </div>
          <div className={cn("min-h-0 flex-1", resizing && "pointer-events-none")}>
            {pane === "preview" && <Preview html={html} draft={draft} />}
            {pane === "placeholders" && <PlaceholderPanel template={template} t={t} locale={locale} onInsert={insert} className="h-full bg-card" />}
            {pane === "settings" && (
              <div className="space-y-4 overflow-y-auto p-4">
                <div className="space-y-1.5">
                  <FieldLabel label={t("sd.ptpl.exportDescription")} htmlFor="sd-export-description" info={`${t("sd.ptpl.exportDescriptionInfo")} ${t("sd.labels.inPageLanguage")}`} />
                  <input
                    id="sd-export-description"
                    value={draft.description}
                    onChange={(e) => setDraft((d) => ({ ...d, description: e.target.value }))}
                    className="h-9 w-full rounded-md border border-input bg-transparent px-3 text-[13px]"
                  />
                </div>
                {html && (
                  <fieldset className="space-y-2">
                    <legend className="text-sm font-medium text-foreground/80">{t("sd.ptpl.outputs")}</legend>
                    {HTML_OUTPUTS.map((o) => (
                      <label key={o} className="flex items-center gap-2 text-sm">
                        <input
                          type="checkbox"
                          checked={draft.outputs.includes(o)}
                          // At least one: an export offered as nothing would be no export.
                          disabled={draft.outputs.length === 1 && draft.outputs.includes(o)}
                          onChange={(e) => setDraft((d) => ({ ...d, outputs: e.target.checked ? HTML_OUTPUTS.filter((x) => x === o || d.outputs.includes(x)) : d.outputs.filter((x) => x !== o) }))}
                        />
                        {t(`sd.ptpl.output.${o}`)}
                      </label>
                    ))}
                  </fieldset>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={confirmLeave}
        onClose={() => setConfirmLeave(false)}
        onConfirm={() => {
          setConfirmLeave(false);
          onClose();
        }}
        title={t("sd.ptpl.editor.leaveTitle")}
        message={t("sd.ptpl.editor.leaveDesc")}
        confirmLabel={t("sd.ptpl.editor.leave")}
        cancelLabel={t("sd.dialog.cancel")}
        variant="destructive"
      />
    </div>
  );
}

/** The export filled with the example study, as a protocol will write it; redrawn as it is typed. */
function Preview({ html, draft }: { html: boolean; draft: Draft }) {
  const ws = useWorkspace();
  const { template, t, locale } = ws;
  // The example study on this template, so its own fields' placeholders are known.
  const data = useMemo(() => buildExportData({ ...createExampleProtocol(), template }, t, locale), [template, t, locale]);
  const [rendered, setRendered] = useState("");

  useEffect(() => {
    let alive = true;
    const timer = setTimeout(async () => {
      if (!html) return alive && setRendered(renderMarkdownExport(draft.source, data));
      const { markdownToHtml } = await import("@/lib/study-designer/report/markdown-html");
      if (alive) setRendered(renderHtmlExport(draft.source, draft.style, data, { title: "IMPACT", lang: locale, renderMarkdown: (md) => markdownToHtml(md) }));
    }, 250);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [html, draft.source, draft.style, data, locale]);

  return (
    <div className="flex h-full flex-col">
      <p className="shrink-0 border-b px-3 py-1.5 text-[11px] text-muted-foreground">{t("sd.ptpl.editor.previewNote")}</p>
      {html ? (
        // No script runs in it: the page is sanitized, and the frame sandboxed.
        // Drawn as a page on a grey desk, as it will print.
        <div className="min-h-0 flex-1 bg-muted/60 p-4">
          <iframe title={t("sd.ptpl.editor.preview")} sandbox="" srcDoc={rendered} className="h-full w-full rounded-sm bg-white px-6 shadow-md" data-testid="export-preview" />
        </div>
      ) : (
        <div className="min-h-0 flex-1 overflow-y-auto p-4" data-testid="export-preview">
          <MarkdownPreview content={rendered} className="px-0" />
        </div>
      )}
    </div>
  );
}
