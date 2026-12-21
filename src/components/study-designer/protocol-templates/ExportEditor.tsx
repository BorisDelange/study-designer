import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, Braces, Download, Eye, EyeOff, FileCode2, FileText, Globe, PanelLeft, Paintbrush, Save, Settings2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { useResizableSidebar, RESIZE_HANDLE_ACTIVE, RESIZE_HANDLE_CLASS } from "@/hooks/use-resizable-sidebar";
import { cn } from "@/lib/utils";
import { createExampleProtocol } from "@/lib/study-designer/example-study";
import { downloadFile } from "@/lib/study-designer/persistence";
import { fileSlug } from "@/lib/study-designer/backup";
import { buildExportData, renderHtmlExport, renderMarkdownExport } from "@/lib/study-designer/export-render";
import { HTML_OUTPUTS, localizedText, type ExportTemplate, type HtmlOutput } from "@/lib/study-designer/protocol-template";
import { CodeEditor } from "../ui/CodeEditor";
import ConfirmDialog from "../ui/ConfirmDialog";
import { CodeExplorer, ToolbarIcon, editorTabClass, explorerItemClass } from "../ui/CodeExplorer";
import { FieldLabel } from "../ui/FormField";
import { InfoTip } from "../ui/InfoTip";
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
  paginate: boolean;
}

const draftOf = (e: ExportTemplate, lang: string): Draft => ({
  name: e.name[lang as "fr"] ?? "",
  description: e.description?.[lang as "fr"] ?? "",
  source: e.source ?? "",
  style: e.style ?? "",
  outputs: e.outputs?.length ? [...e.outputs] : [...HTML_OUTPUTS],
  paginate: e.paginate === true,
});

/**
 * An HTML or Markdown export, edited as Linkr edits a plugin: over the whole page but the
 * site's sidebar. At the left its files (an HTML export's body and stylesheet, a Markdown
 * export's text) in the explorer the Scripts page has (resized, hidden), then the one open in
 * the code editor (Monaco, highlighted), and at the right its preview with the example study
 * (downloaded as it is), the placeholders (a click inserts one at the cursor) and its settings.
 * As in Linkr's plugin editor, one toolbar shows the explorer back and shows or hides the editor
 * and the right panel (the eyes), and one tab bar holds the files' tabs and the panel's.
 * Kept on *Save* (or Cmd/Ctrl+S); leaving with changes asks first.
 */
export default function ExportEditor({ exportId, onClose }: { exportId: string; onClose: () => void }) {
  const ws = useWorkspace();
  const { template, t, locale, lang } = ws;
  const saved = template.exports?.find((e) => e.id === exportId);
  const [draft, setDraft] = useState<Draft>(() => (saved ? draftOf(saved, lang) : draftOf({ id: exportId, format: "md", name: {} }, lang)));
  const [file, setFile] = useState<FileKey>("source");
  const [pane, setPane] = useState<Pane>("preview");
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [explorerVisible, setExplorerVisible] = useState(true);
  const [editorVisible, setEditorVisible] = useState(true);
  const [panelVisible, setPanelVisible] = useState(true);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const editorRef = useRef<any>(null);
  const { width, handleProps, resizing } = useResizableSidebar({ defaultWidth: 520, minWidth: 320, maxWidth: 1100, storageKey: "linkr-sd-export-editor-preview-width", anchor: "right" });

  const html = saved?.format === "html";
  const dirty = !!saved && JSON.stringify(draft) !== JSON.stringify(draftOf(saved, lang));
  const rendered = useRenderedExport(html, draft);

  function save() {
    if (!saved || !dirty) return;
    const next: ExportTemplate = {
      ...saved,
      name: { ...saved.name, [lang]: draft.name },
      source: draft.source,
      ...(html ? { style: draft.style || undefined, outputs: draft.outputs.length && draft.outputs.length < HTML_OUTPUTS.length ? draft.outputs : undefined, paginate: draft.paginate || undefined } : {}),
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
  // A tab shows what it opens, hidden or not.
  const openFile = (key: FileKey) => {
    setFile(key);
    setEditorVisible(true);
  };
  const openPane = (id: Pane) => {
    setPane(id);
    setPanelVisible(true);
  };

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
    openFile("source");
  }

  const name = draft.name || localizedText(saved.name, locale);
  const PANES: { id: Pane; label: string; icon: typeof Eye }[] = [
    { id: "preview", label: t("sd.ptpl.editor.preview"), icon: Eye },
    { id: "placeholders", label: t("sd.ptpl.editor.placeholders"), icon: Braces },
    { id: "settings", label: t("sd.ptpl.editor.settings"), icon: Settings2 },
  ];

  return (
    <TooltipProvider delayDuration={300}>
    <div role="region" aria-label={t("sd.ptpl.editor.title").replace("{name}", name)} className="absolute inset-0 z-30 flex flex-col bg-background animate-in fade-in-0 slide-in-from-left-8 duration-200">
      {/* Header: back, the export's name, Save. */}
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
        <span className="flex-1" />
        {dirty && <span className="text-xs text-muted-foreground">{t("sd.ptpl.editor.unsaved")}</span>}
        <Button size="sm" className="h-7 gap-1.5" onClick={save} disabled={!dirty} title={`${t("sd.readme.save")} (⌘S)`}>
          <Save size={13} />
          {t("sd.readme.save")}
        </Button>
      </div>

      <div className="flex min-h-0 flex-1">
        {/* Files, as the Scripts page's explorer. */}
        <CodeExplorer
          visible={explorerVisible}
          onHide={() => setExplorerVisible(false)}
          hideLabel={t("sd.scripts.collapseExplorer")}
          resizeLabel={t("sd.scripts.resizeExplorer")}
          storageKey="linkr-sd-export-editor-explorer-width"
        >
          <ul className="py-1" aria-label={t("sd.ptpl.editor.files")}>
            {files.map((f) => (
              <li key={f.key}>
                <button type="button" aria-current={f.key === current.key ? "true" : undefined} onClick={() => openFile(f.key)} className={explorerItemClass(f.key === current.key)}>
                  <f.icon size={14} className="shrink-0" />
                  <span className="truncate">{f.name}</span>
                </button>
              </li>
            ))}
          </ul>
        </CodeExplorer>

        <div className="flex min-w-0 flex-1 flex-col">
          {/* Linkr's toolbar: the explorer back, the editor's eye; the preview's download, the panel's eye. */}
          <div className="flex items-center gap-1 border-b border-border px-2 py-1.5">
            {!explorerVisible && <ToolbarIcon label={t("sd.scripts.expandExplorer")} icon={<PanelLeft size={14} />} onClick={() => setExplorerVisible(true)} />}
            <EyeToggle label={t("sd.ptpl.editor.toggleEditor")} on={editorVisible} onClick={() => setEditorVisible((v) => !v)} />
            <span className="flex-1" />
            <ToolbarIcon label={t("sd.ptpl.editor.downloadPreview")} icon={<Download size={14} />} disabled={!rendered} onClick={() => downloadFile(rendered, `${fileSlug(name) || "export"}-preview.${html ? "html" : "md"}`, html ? "text/html" : "text/markdown")} />
            <EyeToggle label={t("sd.ptpl.editor.togglePanel")} on={panelVisible} onClick={() => setPanelVisible((v) => !v)} />
          </div>

          {/* One tab bar: the files' tabs, then the panel's. */}
          <div className="flex items-center overflow-x-auto border-b border-border bg-muted/30 scrollbar-none">
            <div role="tablist" aria-label={t("sd.ptpl.editor.files")} className="flex items-center">
              {files.map((f) => (
                <button key={f.key} type="button" role="tab" aria-selected={editorVisible && f.key === current.key} onClick={() => openFile(f.key)} className={editorTabClass(editorVisible && f.key === current.key)}>
                  <f.icon className="h-3 w-3 shrink-0" />
                  <span className="max-w-[140px] truncate">{f.name}</span>
                </button>
              ))}
            </div>
            <div className="mx-0.5 h-4 w-px shrink-0 bg-border" />
            <div role="tablist" aria-label={t("sd.ptpl.editor.preview")} className="flex items-center">
              {PANES.map((p) => (
                <button key={p.id} type="button" role="tab" aria-selected={panelVisible && pane === p.id} onClick={() => openPane(p.id)} className={editorTabClass(panelVisible && pane === p.id)}>
                  <p.icon className="h-3 w-3 shrink-0" />
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex min-h-0 flex-1">
            {editorVisible && (
              <CodeEditor
                key={current.key}
                label={current.name}
                language={current.language}
                value={draft[current.key]}
                onChange={(v) => setDraft((d) => ({ ...d, [current.key]: v }))}
                onMount={(editor) => (editorRef.current = editor)}
                bare
                className="min-h-0 min-w-0 flex-1"
              />
            )}
            {/* Preview, placeholders, settings: beside the editor at their width, else the whole place. */}
            {panelVisible && (
              <div style={editorVisible ? { width } : undefined} className={cn("relative flex min-w-0 flex-col", editorVisible ? "shrink-0 border-l" : "flex-1")}>
                {editorVisible && <div {...handleProps} role="separator" aria-orientation="vertical" aria-label={t("sd.ptpl.editor.resize")} className={cn(RESIZE_HANDLE_CLASS, "left-0", resizing && RESIZE_HANDLE_ACTIVE)} />}
                <div className={cn("min-h-0 flex-1", resizing && "pointer-events-none")}>
                  {pane === "preview" && <Preview html={html} rendered={rendered} paginated={html && draft.paginate} />}
                  {pane === "placeholders" && <PlaceholderPanel template={template} t={t} locale={locale} onInsert={insert} format={html ? "html" : "md"} className="h-full bg-card" />}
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
                        <fieldset className="space-y-2.5">
                          <legend className="mb-2 text-sm font-medium text-foreground/80">{t("sd.ptpl.outputs")}</legend>
                          {HTML_OUTPUTS.map((o) => (
                            <div key={o} className="flex items-center gap-2">
                              <Checkbox
                                id={`sd-export-output-${o}`}
                                checked={draft.outputs.includes(o)}
                                // At least one: an export offered as nothing would be no export.
                                disabled={draft.outputs.length === 1 && draft.outputs.includes(o)}
                                onCheckedChange={(checked) => setDraft((d) => ({ ...d, outputs: checked === true ? HTML_OUTPUTS.filter((x) => x === o || d.outputs.includes(x)) : d.outputs.filter((x) => x !== o) }))}
                              />
                              <Label htmlFor={`sd-export-output-${o}`} className="text-sm font-normal">{t(`sd.ptpl.output.${o}`)}</Label>
                            </div>
                          ))}
                        </fieldset>
                      )}
                      {html && (
                        <div className="flex items-center gap-2">
                          <Checkbox id="sd-export-paginate" checked={draft.paginate} onCheckedChange={(checked) => setDraft((d) => ({ ...d, paginate: checked === true }))} />
                          <Label htmlFor="sd-export-paginate" className="text-sm font-normal">{t("sd.ptpl.paginate")}</Label>
                          <InfoTip label={t("sd.ptpl.paginate")}>{t("sd.ptpl.paginateInfo")}</InfoTip>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}
            {!editorVisible && !panelVisible && <div className="flex-1 bg-muted/30" />}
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
    </TooltipProvider>
  );
}

/** An eye that shows or hides a part of the editor, as Linkr's: on, it stands out. */
function EyeToggle({ label, on, onClick }: { label: string; on: boolean; onClick: () => void }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button variant={on ? "secondary" : "ghost"} size="icon-xs" aria-label={label} aria-pressed={on} onClick={onClick}>
          {on ? <Eye size={14} /> : <EyeOff size={14} />}
        </Button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}

/** The export filled with the example study, as a protocol will write it; redrawn as it is typed. */
function useRenderedExport(html: boolean, draft: Draft): string {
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
      const page = await renderHtmlExport(draft.source, draft.style, data, { title: "IMPACT", lang: locale, renderMarkdown: (md) => markdownToHtml(md), paginate: draft.paginate });
      if (alive) setRendered(page);
    }, 250);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [html, draft.source, draft.style, draft.paginate, data, locale]);
  return rendered;
}

/**
 * The page in the preview's frame: a link to a part of it goes there (its address is the frame's
 * own, not the app's, which the frame would otherwise load), a link elsewhere opens a new tab.
 */
function framedPreview(page: string): string {
  const doc = new DOMParser().parseFromString(page, "text/html");
  const base = doc.createElement("base");
  base.setAttribute("href", "about:srcdoc");
  doc.head.prepend(base);
  for (const a of Array.from(doc.querySelectorAll("a[href]"))) {
    if ((a.getAttribute("href") ?? "").trim().startsWith("#")) continue;
    a.setAttribute("target", "_blank");
    a.setAttribute("rel", "noopener noreferrer");
  }
  return `<!DOCTYPE html>\n${doc.documentElement.outerHTML}`;
}

function Preview({ html, rendered, paginated }: { html: boolean; rendered: string; paginated: boolean }) {
  const { t } = useWorkspace();
  const framed = useMemo(() => (html && rendered ? framedPreview(rendered) : ""), [html, rendered]);
  return (
    <div className="flex h-full flex-col">
      <p className="shrink-0 border-b px-3 py-1.5 text-[11px] text-muted-foreground">{t("sd.ptpl.editor.previewNote")}</p>
      {html ? (
        // No script of the export's runs in it: its HTML and CSS are sanitized (html-sanitize.ts)
        // and its Content-Security-Policy runs only the app's own scripts, by hash. Paginated,
        // those lay it out, in a frame of no origin (no allow-same-origin): nothing in it reaches
        // the app. A link elsewhere may open a tab of its own, out of the sandbox.
        // Drawn as a page on a grey desk, as it will print.
        <div className="min-h-0 flex-1 bg-muted/60 p-4">
          <iframe title={t("sd.ptpl.editor.preview")} sandbox={paginated ? "allow-scripts allow-popups allow-popups-to-escape-sandbox" : "allow-popups allow-popups-to-escape-sandbox"} srcDoc={framed} className={cn("h-full w-full rounded-sm shadow-md", paginated ? "bg-transparent" : "bg-white px-6")} data-testid="export-preview" />
        </div>
      ) : (
        <div className="min-h-0 flex-1 overflow-y-auto p-4" data-testid="export-preview">
          <MarkdownPreview content={rendered} className="px-0" />
        </div>
      )}
    </div>
  );
}
