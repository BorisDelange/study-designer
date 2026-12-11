import { useMemo, useState, useCallback, useEffect, useRef } from "react";
import { useStudyDesigner } from "../context/StudyDesignerContext";
import { Download, FileCode, FilePlus, MoreHorizontal, Pencil, RefreshCw, RotateCcw, Trash2, X } from "lucide-react";
import JSZip from "jszip";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { generateId } from "@/lib/study-designer/defaults";
import {
  addScript,
  deleteScript,
  generatedSql,
  isEditedGenerated,
  nextScriptName,
  protocolScripts,
  renameScript,
  scriptNameError,
  scriptSql,
  scriptsChanged,
  setScriptSql,
} from "@/lib/study-designer/scripts";
import type { ProtocolScript } from "@/lib/study-designer/types";
import ConfirmDialog from "../ui/ConfirmDialog";
import { useConfirmDelete } from "../ui/useConfirmDelete";
import { loadMonacoEditor } from "../sql/load-monaco";
import { linkrDark, linkrLight } from "../sql/monaco-themes";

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

/** The labels of the generated files, shown on hover in the explorer. */
const GENERATED_LABEL_KEYS = {
  cohort: "sd.scripts.cohort",
  filteredViews: "sd.scripts.filteredViews",
  wideFormat: "sd.scripts.wideFormat",
} as const;

/**
 * The protocol's SQL files, laid out as Linkr's SQL scripts editor: an explorer (new file
 * and regenerate at the left of its header, download all at the right; a menu per file,
 * also on right click, to rename in place, download or delete), open files in tabs, and
 * Monaco. The files follow `scripts.ts`: the three generated ones follow the protocol
 * until edited; editing happens in the app's edit mode, the files are read-only otherwise.
 */
export default function ScriptsSection({ locale: _locale }: { locale: string }) {
  const { activeProject, dispatch, state, t } = useStudyDesigner();
  const editable = state.editMode;
  const [openTabs, setOpenTabs] = useState<string[]>(["cohort"]);
  const [activeTab, setActiveTab] = useState<string>("cohort");
  const [MonacoEditor, setMonacoEditor] = useState<any>(null);
  const isDark = useIsDark();
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<{ id: string; name: string } | null>(null);
  const [confirmRegenerate, setConfirmRegenerate] = useState(false);
  const { confirmDelete, dialog: deleteDialog } = useConfirmDelete(t);
  const renameRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    loadMonacoEditor().then((Editor) => setMonacoEditor(() => Editor));
  }, []);

  useEffect(() => {
    if (renaming) renameRef.current?.select();
  }, [renaming?.id]);

  const handleBeforeMount = useCallback((monaco: any) => {
    monaco.editor.defineTheme("linkr-dark", linkrDark);
    monaco.editor.defineTheme("linkr-light", linkrLight);
  }, []);

  const generated = useMemo(() => (activeProject ? generatedSql(activeProject) : null), [activeProject]);

  if (!activeProject || !generated) return null;
  const project = activeProject;
  const scripts = protocolScripts(project);
  const byId = new Map(scripts.map((s) => [s.id, s]));
  const tabs = openTabs.filter((id) => byId.has(id));
  const activeScript = byId.get(activeTab) && tabs.includes(activeTab) ? byId.get(activeTab)! : undefined;

  function save(next: ProtocolScript[] | undefined) {
    dispatch({ type: "UPDATE_SECTION", projectId: project.id, section: "scripts", data: next });
  }

  function openFile(id: string) {
    if (!openTabs.includes(id)) setOpenTabs((prev) => [...prev.filter((k) => byId.has(k)), id]);
    setActiveTab(id);
  }

  function closeTab(id: string) {
    const remaining = tabs.filter((k) => k !== id);
    setOpenTabs(remaining);
    if (activeTab === id) {
      const idx = tabs.indexOf(id);
      setActiveTab(remaining[Math.min(idx, remaining.length - 1)] ?? "");
    }
  }

  function createFile() {
    const id = generateId();
    const name = nextScriptName(scripts);
    save(addScript(scripts, { id, name, sql: "" }));
    openFile(id);
    setRenaming({ id, name });
  }

  function commitRename() {
    if (!renaming) return;
    const current = byId.get(renaming.id);
    if (current && !scriptNameError(renaming.name, scripts, renaming.id) && current.name !== renaming.name.trim()) {
      save(renameScript(scripts, renaming.id, renaming.name));
    }
    setRenaming(null);
  }

  function removeFile(script: ProtocolScript) {
    confirmDelete(script.name, () => {
      save(deleteScript(scripts, script.id));
      closeTab(script.id);
    });
  }

  function downloadFile(script: ProtocolScript) {
    downloadBlob(new Blob([scriptSql(script, generated!)], { type: "text/plain;charset=utf-8" }), script.name);
  }

  async function downloadAll() {
    const zip = new JSZip();
    for (const s of scripts) zip.file(s.name, scriptSql(s, generated!));
    const acronym = project.generalInfo.acronym?.replace(/[^a-zA-Z0-9_-]/g, "_") || "study";
    downloadBlob(await zip.generateAsync({ type: "blob" }), `${acronym}_sql_scripts.zip`);
  }

  function regenerate() {
    save(undefined);
    setOpenTabs(["cohort"]);
    setActiveTab("cohort");
    setConfirmRegenerate(false);
  }

  const renameError = renaming ? scriptNameError(renaming.name, scripts, renaming.id) : null;

  const iconButton = (label: string, icon: React.ReactNode, onClick: () => void, disabled = false) => (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button variant="ghost" size="icon-xs" aria-label={label} onClick={onClick} disabled={disabled}>
          {icon}
        </Button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );

  return (
    <TooltipProvider delayDuration={300}>
      <div className="flex h-full overflow-hidden">
        {/* Explorer */}
        <div className="flex w-56 shrink-0 flex-col border-r border-border bg-card">
          <div className="flex items-center justify-between border-b border-border px-2 py-1.5">
            <div className="flex items-center gap-0.5">
              {editable && iconButton(t("sd.scripts.newFile"), <FilePlus size={14} />, createFile)}
              {editable && iconButton(t("sd.scripts.regenerate"), <RefreshCw size={14} />, () => setConfirmRegenerate(true), !scriptsChanged(project))}
            </div>
            {iconButton(t("sd.scripts.download"), <Download size={14} />, downloadAll, scripts.length === 0)}
          </div>

          <ul className="flex-1 overflow-y-auto py-1" aria-label={t("sd.scripts.files")}>
            {scripts.map((s) => {
              const isActive = activeScript?.id === s.id;
              const edited = isEditedGenerated(s);
              if (renaming?.id === s.id) {
                return (
                  <li key={s.id} className="px-2 py-0.5">
                    <input
                      ref={renameRef}
                      aria-label={t("sd.scripts.rename")}
                      value={renaming.name}
                      onChange={(e) => setRenaming({ id: s.id, name: e.target.value })}
                      onBlur={commitRename}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") commitRename();
                        if (e.key === "Escape") setRenaming(null);
                      }}
                      aria-invalid={!!renameError}
                      title={renameError ? t(`sd.scripts.nameError.${renameError}`) : undefined}
                      className={cn(
                        "h-7 w-full rounded border bg-background px-2 font-mono text-xs outline-none",
                        renameError ? "border-destructive" : "border-primary",
                      )}
                    />
                    {renameError && <p className="px-1 pt-0.5 text-[10px] text-destructive">{t(`sd.scripts.nameError.${renameError}`)}</p>}
                  </li>
                );
              }
              return (
                <li
                  key={s.id}
                  data-testid="script-file"
                  onContextMenu={(e) => {
                    e.preventDefault();
                    setMenuFor(s.id);
                  }}
                  className={cn(
                    "group flex items-center pr-1 text-xs transition-colors",
                    isActive
                      ? "bg-violet-100 font-medium text-violet-700 dark:bg-violet-900/30 dark:text-violet-300"
                      : "text-muted-foreground hover:bg-muted/50 hover:text-foreground",
                  )}
                >
                  <button
                    type="button"
                    onClick={() => openFile(s.id)}
                    onDoubleClick={() => editable && setRenaming({ id: s.id, name: s.name })}
                    title={s.generated ? t(GENERATED_LABEL_KEYS[s.generated]) : undefined}
                    className="flex min-w-0 flex-1 items-center gap-2 px-3 py-1.5 text-left"
                  >
                    <FileCode className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">{s.name}</span>
                    {edited && (
                      <span aria-label={t("sd.scripts.edited")} title={t("sd.scripts.edited")} className="size-1.5 shrink-0 rounded-full bg-amber-500" />
                    )}
                  </button>
                  <DropdownMenu open={menuFor === s.id} onOpenChange={(open) => setMenuFor(open ? s.id : null)}>
                    <DropdownMenuTrigger asChild>
                      <Button
                        variant="ghost"
                        size="icon-xs"
                        aria-label={t("sd.scripts.fileActions").replace("{name}", s.name)}
                        className={cn("shrink-0 opacity-0 group-hover:opacity-100 focus-visible:opacity-100", menuFor === s.id && "opacity-100")}
                      >
                        <MoreHorizontal size={14} />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="start" className="min-w-40">
                      {editable && (
                        <DropdownMenuItem className="gap-2 text-xs" onSelect={() => setRenaming({ id: s.id, name: s.name })}>
                          <Pencil size={14} />
                          {t("sd.scripts.rename")}
                        </DropdownMenuItem>
                      )}
                      <DropdownMenuItem className="gap-2 text-xs" onSelect={() => downloadFile(s)}>
                        <Download size={14} />
                        {t("sd.scripts.downloadFile")}
                      </DropdownMenuItem>
                      {editable && (
                        <>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem variant="destructive" className="gap-2 text-xs" onSelect={() => removeFile(s)}>
                            <Trash2 size={14} />
                            {t("sd.scripts.delete")}
                          </DropdownMenuItem>
                        </>
                      )}
                    </DropdownMenuContent>
                  </DropdownMenu>
                </li>
              );
            })}
          </ul>
        </div>

        {/* Editor area */}
        <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
          {tabs.length > 0 && (
            <div className="flex items-center overflow-x-auto border-b border-border bg-muted/30 scrollbar-none">
              {tabs.map((id) => {
                const s = byId.get(id)!;
                const isActive = id === activeScript?.id;
                return (
                  <div
                    key={id}
                    onClick={() => setActiveTab(id)}
                    className={cn(
                      "group flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap border-r border-border px-3 py-1.5 text-xs transition-colors",
                      isActive ? "bg-background text-foreground" : "text-muted-foreground hover:bg-accent/50",
                    )}
                  >
                    <FileCode className="h-3 w-3 shrink-0" />
                    <span className="max-w-[140px] truncate">{s.name}</span>
                    <button
                      type="button"
                      aria-label={t("sd.scripts.closeTab").replace("{name}", s.name)}
                      onClick={(e) => {
                        e.stopPropagation();
                        closeTab(id);
                      }}
                      className="rounded p-0.5 opacity-0 transition-all hover:bg-accent group-hover:opacity-100"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {/* An edited generated file no longer follows the protocol: say so, and offer to go back. */}
          {activeScript && isEditedGenerated(activeScript) && (
            <div className="flex items-center gap-2 border-b border-border bg-amber-500/10 px-3 py-1 text-xs text-amber-800 dark:text-amber-300">
              <span className="size-1.5 shrink-0 rounded-full bg-amber-500" aria-hidden />
              <span className="min-w-0 flex-1 truncate">{t("sd.scripts.edited")}</span>
              {editable && (
                <Button variant="ghost" size="xs" className="h-6 gap-1 text-xs" onClick={() => save(scripts.map((s) => (s.id === activeScript.id ? { ...s, sql: undefined } : s)))}>
                  <RotateCcw size={12} />
                  {t("sd.scripts.restoreGenerated")}
                </Button>
              )}
            </div>
          )}

          <div className="min-h-0 flex-1">
            {activeScript && MonacoEditor ? (
              <MonacoEditor
                height="100%"
                language="sql"
                path={activeScript.id}
                value={scriptSql(activeScript, generated)}
                onChange={(value: string | undefined) => {
                  if (!editable || value === undefined || value === scriptSql(activeScript, generated)) return;
                  save(setScriptSql(scripts, activeScript.id, value));
                }}
                theme={isDark ? "linkr-dark" : "linkr-light"}
                beforeMount={handleBeforeMount}
                options={{
                  readOnly: !editable,
                  domReadOnly: !editable,
                  minimap: { enabled: false },
                  scrollBeyondLastLine: false,
                  fontSize: 12,
                  lineNumbers: "on",
                  renderLineHighlight: editable ? "line" : "none",
                  overviewRulerLanes: 0,
                  hideCursorInOverviewRuler: true,
                  scrollbar: { vertical: "visible", horizontal: "auto", verticalScrollbarSize: 10 },
                  padding: { top: 8, bottom: 8 },
                }}
              />
            ) : activeScript ? (
              <pre className="h-full overflow-auto bg-muted/10 p-4 text-xs leading-relaxed text-foreground/90">
                <code>{scriptSql(activeScript, generated)}</code>
              </pre>
            ) : (
              <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
                <FileCode className="mr-3 h-8 w-8 opacity-30" />
                {t("sd.scripts.noFileOpen")}
              </div>
            )}
          </div>
        </div>

        <ConfirmDialog
          open={confirmRegenerate}
          onClose={() => setConfirmRegenerate(false)}
          onConfirm={regenerate}
          title={t("sd.scripts.regenerateTitle")}
          message={t("sd.scripts.regenerateMessage")}
          confirmLabel={t("sd.scripts.regenerateConfirm")}
          cancelLabel={t("sd.dialog.cancel")}
          variant="destructive"
        />
        {deleteDialog}
      </div>
    </TooltipProvider>
  );
}
