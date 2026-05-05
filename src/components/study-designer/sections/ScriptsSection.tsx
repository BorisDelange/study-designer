import { useMemo, useState, useCallback, useEffect, useRef } from "react";
import { useStudyDesigner } from "../context/StudyDesignerContext";
import { buildCohortSql, buildFilteredViewsSql, buildWideSql, type SqlMeta } from "@/lib/study-designer/sql-builder";
import { FileCode, Copy, Check, Download, ClipboardList, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { linkrDark, linkrLight } from "../sql/monaco-themes";
import JSZip from "jszip";

type ScriptKey = "cohort" | "filteredViews" | "wideFormat";

interface ScriptFile {
  key: ScriptKey;
  filename: string;
  label: string;
  sql: string;
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function downloadTextFile(content: string, filename: string) {
  downloadBlob(new Blob([content], { type: "text/plain;charset=utf-8" }), filename);
}

async function copyToClipboard(text: string) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    document.execCommand("copy");
    document.body.removeChild(ta);
  }
}

function useIsDark() {
  const [dark, setDark] = useState(false);
  useEffect(() => {
    const check = () => setDark(document.documentElement.classList.contains("dark"));
    check();
    const observer = new MutationObserver(check);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => observer.disconnect();
  }, []);
  return dark;
}

export default function ScriptsSection({ locale }: { locale: string }) {
  const { activeProject, t } = useStudyDesigner();
  const [openTabs, setOpenTabs] = useState<ScriptKey[]>(["cohort"]);
  const [activeTab, setActiveTab] = useState<ScriptKey>("cohort");
  const [copied, setCopied] = useState(false);
  const [copiedAll, setCopiedAll] = useState(false);
  const [MonacoEditor, setMonacoEditor] = useState<any>(null);
  const isDark = useIsDark();
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number; key: ScriptKey } | null>(null);
  const contextMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    import("@monaco-editor/react").then((mod) => setMonacoEditor(() => mod.default));
  }, []);

  useEffect(() => {
    if (!contextMenu) return;
    const close = () => setContextMenu(null);
    const timer = setTimeout(() => {
      document.addEventListener("click", close);
      document.addEventListener("contextmenu", close);
    }, 0);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("click", close);
      document.removeEventListener("contextmenu", close);
    };
  }, [contextMenu]);

  const handleBeforeMount = useCallback((monaco: any) => {
    monaco.editor.defineTheme("linkr-dark", linkrDark);
    monaco.editor.defineTheme("linkr-light", linkrLight);
  }, []);

  if (!activeProject) return null;

  const gi = activeProject.generalInfo;
  const meta: SqlMeta = { acronym: gi.acronym, title: gi.title, version: gi.version };

  const cohortSql = useMemo(
    () => buildCohortSql(activeProject.criteria, activeProject.schema, activeProject.statisticalUnit, meta),
    [activeProject.criteria, activeProject.schema, activeProject.statisticalUnit, gi.acronym, gi.title, gi.version],
  );

  const filteredViewsSql = useMemo(
    () => buildFilteredViewsSql(activeProject.conceptSets, activeProject.schema, activeProject.statisticalUnit, meta),
    [activeProject.conceptSets, activeProject.schema, activeProject.statisticalUnit, gi.acronym, gi.title, gi.version],
  );

  const wideSql = useMemo(
    () => buildWideSql(activeProject.variables, activeProject.schema, activeProject.statisticalUnit, activeProject.anchors, meta, activeProject.conceptSets),
    [activeProject.variables, activeProject.schema, activeProject.statisticalUnit, activeProject.anchors, activeProject.conceptSets, gi.acronym, gi.title, gi.version],
  );

  const scripts: ScriptFile[] = [
    { key: "cohort", filename: "0_cohort.sql", label: t("sd.scripts.cohort"), sql: cohortSql },
    { key: "filteredViews", filename: "1_filtered_views.sql", label: t("sd.scripts.filteredViews"), sql: filteredViewsSql },
    { key: "wideFormat", filename: "2_wide_format.sql", label: t("sd.scripts.wideFormat"), sql: wideSql },
  ];

  const scriptMap = Object.fromEntries(scripts.map((s) => [s.key, s])) as Record<ScriptKey, ScriptFile>;
  const activeScript = scriptMap[activeTab];

  function openFile(key: ScriptKey) {
    if (!openTabs.includes(key)) {
      setOpenTabs((prev) => [...prev, key]);
    }
    setActiveTab(key);
  }

  function closeTab(key: ScriptKey, e: React.MouseEvent) {
    e.stopPropagation();
    const newTabs = openTabs.filter((k) => k !== key);
    setOpenTabs(newTabs);
    if (activeTab === key) {
      const idx = openTabs.indexOf(key);
      const nextTab = newTabs[Math.min(idx, newTabs.length - 1)];
      if (nextTab) setActiveTab(nextTab);
    }
  }

  async function handleCopy() {
    if (!activeScript) return;
    await copyToClipboard(activeScript.sql);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  async function handleCopyAll() {
    const allSql = scripts.map((s) => s.sql).join("\n\n-- " + "=".repeat(60) + "\n\n");
    await copyToClipboard(allSql);
    setCopiedAll(true);
    setTimeout(() => setCopiedAll(false), 2000);
  }

  async function handleDownload() {
    const zip = new JSZip();
    for (const s of scripts) {
      zip.file(s.filename, s.sql);
    }
    const acronym = gi.acronym?.replace(/[^a-zA-Z0-9_-]/g, "_") || "study";
    const blob = await zip.generateAsync({ type: "blob" });
    downloadBlob(blob, `${acronym}_sql_scripts.zip`);
  }

  function handleDownloadFile(script: ScriptFile) {
    downloadTextFile(script.sql, script.filename);
  }

  return (
    <div className="flex h-full overflow-hidden">
      {/* Explorer sidebar */}
      <div className="w-56 shrink-0 border-r border-border bg-card flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-3 py-2 border-b border-border">
          <span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
            {t("sd.scripts.explorer")}
          </span>
          <div className="flex items-center gap-0.5">
            <button
              onClick={handleCopy}
              title={t("sd.scripts.copy")}
              className="rounded p-1 text-muted-foreground hover:text-foreground hover:bg-accent transition-colors"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-green-500" /> : <Copy className="h-3.5 w-3.5" />}
            </button>
            <button
              onClick={handleCopyAll}
              title={t("sd.scripts.copyAll")}
              className="rounded p-1 text-muted-foreground hover:text-foreground hover:bg-accent transition-colors"
            >
              {copiedAll ? <Check className="h-3.5 w-3.5 text-green-500" /> : <ClipboardList className="h-3.5 w-3.5" />}
            </button>
            <button
              onClick={handleDownload}
              title={t("sd.scripts.download")}
              className="rounded p-1 text-muted-foreground hover:text-foreground hover:bg-accent transition-colors"
            >
              <Download className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* File list */}
        <div className="flex-1 overflow-y-auto py-1">
          {scripts.map((s) => {
            const isActive = openTabs.includes(s.key) && activeTab === s.key;
            return (
              <button
                key={s.key}
                onClick={() => openFile(s.key)}
                onContextMenu={(e) => {
                  e.preventDefault();
                  setContextMenu({ x: e.clientX, y: e.clientY, key: s.key });
                }}
                className={cn(
                  "flex w-full items-center gap-2 px-3 py-1.5 text-xs transition-colors",
                  isActive
                    ? "bg-violet-100 dark:bg-violet-900/30 text-violet-700 dark:text-violet-300 font-medium"
                    : "text-muted-foreground hover:text-foreground hover:bg-muted/50",
                )}
              >
                <FileCode className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{s.filename}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Context menu */}
      {contextMenu && (
        <div
          ref={contextMenuRef}
          style={{ position: "fixed", top: contextMenu.y, left: contextMenu.x, zIndex: 50 }}
          className="min-w-[160px] rounded-md border border-border bg-popover py-1 shadow-md"
        >
          <button
            onClick={() => {
              handleDownloadFile(scriptMap[contextMenu.key]);
              setContextMenu(null);
            }}
            className="flex w-full items-center gap-2 px-3 py-1.5 text-sm text-popover-foreground hover:bg-accent transition-colors"
          >
            <Download className="h-3.5 w-3.5" />
            {t("sd.scripts.downloadFile")}
          </button>
        </div>
      )}

      {/* Editor area */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Tab bar */}
        {openTabs.length > 0 && (
          <div className="flex items-center border-b border-border bg-muted/30 overflow-x-auto scrollbar-none">
            {openTabs.map((key) => {
              const s = scriptMap[key];
              if (!s) return null;
              const isActive = key === activeTab;
              return (
                <div
                  key={key}
                  onClick={() => setActiveTab(key)}
                  className={cn(
                    "group flex items-center gap-1.5 border-r border-border px-3 py-1.5 text-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer",
                    isActive
                      ? "bg-background text-foreground"
                      : "text-muted-foreground hover:bg-accent/50",
                  )}
                >
                  <FileCode className="h-3 w-3 shrink-0" />
                  <span className="max-w-[140px] truncate">{s.filename}</span>
                  <button
                    onClick={(e) => closeTab(key, e)}
                    className="rounded p-0.5 opacity-0 group-hover:opacity-100 hover:bg-accent transition-all"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              );
            })}
          </div>
        )}

        {/* Monaco editor */}
        <div className="flex-1 min-h-0">
          {activeScript && MonacoEditor ? (
            <MonacoEditor
              height="100%"
              language="sql"
              value={activeScript.sql}
              theme={isDark ? "linkr-dark" : "linkr-light"}
              beforeMount={handleBeforeMount}
              options={{
                readOnly: true,
                minimap: { enabled: false },
                scrollBeyondLastLine: false,
                fontSize: 12,
                lineNumbers: "on",
                renderLineHighlight: "none",
                overviewRulerLanes: 0,
                hideCursorInOverviewRuler: true,
                scrollbar: { vertical: "visible", horizontal: "auto", verticalScrollbarSize: 10 },
                padding: { top: 8, bottom: 8 },
                domReadOnly: true,
              }}
            />
          ) : activeScript ? (
            <pre className="p-4 overflow-auto h-full text-xs leading-relaxed text-foreground/90 bg-muted/10">
              <code>{activeScript.sql}</code>
            </pre>
          ) : (
            <div className="flex items-center justify-center h-full text-muted-foreground text-sm">
              <FileCode className="h-8 w-8 mr-3 opacity-30" />
              {t("sd.scripts.noFileOpen")}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
