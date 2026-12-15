import { useMemo, useState, useCallback, useEffect, useRef } from "react";
import { useStudyDesigner } from "../context/StudyDesignerContext";
import { Download, FileCode, FilePlus, MoreHorizontal, PanelLeft, Pencil, RefreshCw, RotateCcw, Save, Trash2, X } from "lucide-react";
import JSZip from "jszip";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { cn } from "@/lib/utils";
import { generateId } from "@/lib/study-designer/defaults";
import {
  addScript,
  deleteScript,
  generatedSql,
  isEditedGenerated,
  isScriptDirty,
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
import { useIsDark } from "@/hooks/use-is-dark";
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

/**
 * The unsaved SQL of each file, per protocol, as Linkr's editor keeps its buffers: kept
 * while the page is open, so a file left for another page of the protocol keeps its edits
 * until it is saved, or closed without saving.
 */
const draftsByProtocol = new Map<string, Record<string, string>>();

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
 * Monaco, with a toolbar above the tabs to save the open file (also Cmd/Ctrl+S). The
 * files follow `scripts.ts`: the three generated ones follow the protocol until edited.
 * As in Linkr's editor, the files are edited whatever the app's mode: an edit is kept
 * as a draft (an orange dot on its tab) until it is saved, and closing its tab asks.
 */
export default function ScriptsSection({ locale: _locale }: { locale: string }) {
  const { activeProject, dispatch, t } = useStudyDesigner();
  const [openTabs, setOpenTabs] = useState<string[]>(["cohort"]);
  const [activeTab, setActiveTab] = useState<string>("cohort");
  const [MonacoEditor, setMonacoEditor] = useState<any>(null);
  const isDark = useIsDark();
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<{ id: string; name: string } | null>(null);
  const [confirmRegenerate, setConfirmRegenerate] = useState(false);
  const [explorerVisible, setExplorerVisible] = useState(true);
  const [closing, setClosing] = useState<string | null>(null);
  const projectId = activeProject?.id ?? "";
  const [drafts, setDraftsState] = useState<Record<string, string>>(() => draftsByProtocol.get(projectId) ?? {});
  const setDrafts = useCallback(
    (change: (prev: Record<string, string>) => Record<string, string>) =>
      setDraftsState((prev) => {
        const next = change(prev);
        draftsByProtocol.set(projectId, next);
        return next;
      }),
    [projectId],
  );
  // Cmd/Ctrl+S in Monaco saves the file open at that moment.
  const saveActiveRef = useRef<() => void>(() => {});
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

  const handleMount = useCallback((editor: any, monaco: any) => {
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS, () => saveActiveRef.current());
  }, []);

  // Leaving the site with a file unsaved asks first, as the browser does.
  const anyDraft = Object.keys(drafts).length > 0;
  useEffect(() => {
    if (!anyDraft) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [anyDraft]);

  const generated = useMemo(() => (activeProject ? generatedSql(activeProject) : null), [activeProject]);

  if (!activeProject || !generated) return null;
  const project = activeProject;
  const scripts = protocolScripts(project);
  const byId = new Map(scripts.map((s) => [s.id, s]));
  const tabs = openTabs.filter((id) => byId.has(id));
  const activeScript = byId.get(activeTab) && tabs.includes(activeTab) ? byId.get(activeTab)! : undefined;
  const dirty = (s: ProtocolScript) => isScriptDirty(drafts[s.id], s, generated);
  const shownSql = (s: ProtocolScript) => drafts[s.id] ?? scriptSql(s, generated);
  const dropDraft = (id: string) =>
    setDrafts((prev) => {
      if (!(id in prev)) return prev;
      const { [id]: _, ...rest } = prev;
      return rest;
    });

  function save(next: ProtocolScript[] | undefined) {
    dispatch({ type: "UPDATE_SECTION", projectId: project.id, section: "scripts", data: next });
  }

  function openFile(id: string) {
    if (!openTabs.includes(id)) setOpenTabs((prev) => [...prev.filter((k) => byId.has(k)), id]);
    setActiveTab(id);
  }

  function saveFile(id: string) {
    const script = byId.get(id);
    if (!script || !dirty(script)) return;
    save(setScriptSql(scripts, id, drafts[id]));
    dropDraft(id);
  }
  saveActiveRef.current = () => {
    if (activeScript) saveFile(activeScript.id);
  };

  /** Closing a tab with unsaved edits asks whether to save them. */
  function requestClose(id: string) {
    const script = byId.get(id);
    if (script && dirty(script)) setClosing(id);
    else closeTab(id);
  }

  function closeTab(id: string) {
    dropDraft(id);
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
    downloadBlob(new Blob([shownSql(script)], { type: "text/plain;charset=utf-8" }), script.name);
  }

  async function downloadAll() {
    const zip = new JSZip();
    for (const s of scripts) zip.file(s.name, scriptSql(s, generated!));
    const acronym = project.generalInfo.acronym?.replace(/[^a-zA-Z0-9_-]/g, "_") || "study";
    downloadBlob(await zip.generateAsync({ type: "blob" }), `${acronym}_sql_scripts.zip`);
  }

  function regenerate() {
    save(undefined);
    setDrafts(() => ({}));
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
        {explorerVisible && (
        <div className="flex w-56 shrink-0 flex-col border-r border-border bg-card">
          <div className="flex items-center justify-between border-b border-border px-2 py-1.5">
            <div className="flex items-center gap-0.5">
              {iconButton(t("sd.scripts.newFile"), <FilePlus size={14} />, createFile)}
              {iconButton(t("sd.scripts.regenerate"), <RefreshCw size={14} />, () => setConfirmRegenerate(true), !scriptsChanged(project) && !anyDraft)}
            </div>
            <div className="flex items-center gap-0.5">
              {iconButton(t("sd.scripts.download"), <Download size={14} />, downloadAll, scripts.length === 0)}
              {iconButton(t("sd.scripts.collapseExplorer"), <PanelLeft size={14} />, () => setExplorerVisible(false))}
            </div>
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
                      ? "bg-accent font-medium text-foreground"
                      : "text-muted-foreground hover:bg-muted/50 hover:text-foreground",
                  )}
                >
                  <button
                    type="button"
                    onClick={() => openFile(s.id)}
                    onDoubleClick={() => setRenaming({ id: s.id, name: s.name })}
                    title={s.generated ? t(GENERATED_LABEL_KEYS[s.generated]) : undefined}
                    className="flex min-w-0 flex-1 items-center gap-2 px-3 py-1.5 text-left"
                  >
                    <FileCode className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">{s.name}</span>
                    {edited && (
                      <span aria-label={t("sd.scripts.edited")} title={t("sd.scripts.edited")} className="size-1.5 shrink-0 rounded-full bg-amber-500" />
                    )}
                    {dirty(s) && (
                      <span aria-label={t("sd.scripts.unsaved")} title={t("sd.scripts.unsaved")} className="size-1.5 shrink-0 rounded-full bg-orange-400" />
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
                      <DropdownMenuItem className="gap-2 text-xs" onSelect={() => setRenaming({ id: s.id, name: s.name })}>
                        <Pencil size={14} />
                        {t("sd.scripts.rename")}
                      </DropdownMenuItem>
                      <DropdownMenuItem className="gap-2 text-xs" onSelect={() => downloadFile(s)}>
                        <Download size={14} />
                        {t("sd.scripts.downloadFile")}
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem variant="destructive" className="gap-2 text-xs" onSelect={() => removeFile(s)}>
                        <Trash2 size={14} />
                        {t("sd.scripts.delete")}
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </li>
              );
            })}
          </ul>
        </div>
        )}

        {/* Editor area */}
        <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
          {/* Toolbar, above the tabs, as Linkr's: the explorer when hidden, then the open file's actions. */}
          <div className="flex items-center gap-1 border-b border-border px-3 py-1.5" data-testid="scripts-toolbar">
            {!explorerVisible && (
              <>
                {iconButton(t("sd.scripts.expandExplorer"), <PanelLeft size={14} />, () => setExplorerVisible(true))}
                <div className="mx-1 h-4 w-px bg-border" />
              </>
            )}
            {iconButton(`${t("sd.scripts.save")} (⌘S)`, <Save size={14} />, () => activeScript && saveFile(activeScript.id), !activeScript || !dirty(activeScript))}
            {iconButton(t("sd.scripts.downloadFile"), <Download size={14} />, () => activeScript && downloadFile(activeScript), !activeScript)}
            {activeScript && dirty(activeScript) && <span className="ml-1 text-xs text-muted-foreground">{t("sd.scripts.unsaved")}</span>}
          </div>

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
                    {dirty(s) && <span aria-label={t("sd.scripts.unsaved")} className="size-1.5 shrink-0 rounded-full bg-orange-400" />}
                    <button
                      type="button"
                      aria-label={t("sd.scripts.closeTab").replace("{name}", s.name)}
                      onClick={(e) => {
                        e.stopPropagation();
                        requestClose(id);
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
              <Button
                variant="ghost"
                size="xs"
                className="h-6 gap-1 text-xs"
                onClick={() => {
                  save(scripts.map((s) => (s.id === activeScript.id ? { ...s, sql: undefined } : s)));
                  dropDraft(activeScript.id);
                }}
              >
                <RotateCcw size={12} />
                {t("sd.scripts.restoreGenerated")}
              </Button>
            </div>
          )}

          <div className="min-h-0 flex-1">
            {activeScript && MonacoEditor ? (
              <MonacoEditor
                height="100%"
                language="sql"
                path={activeScript.id}
                value={shownSql(activeScript)}
                onChange={(value: string | undefined) => {
                  if (value === undefined) return;
                  const id = activeScript.id;
                  if (value === scriptSql(activeScript, generated)) dropDraft(id);
                  else setDrafts((prev) => ({ ...prev, [id]: value }));
                }}
                theme={isDark ? "linkr-dark" : "linkr-light"}
                beforeMount={handleBeforeMount}
                onMount={handleMount}
                options={{
                  minimap: { enabled: false },
                  scrollBeyondLastLine: false,
                  fontSize: 12,
                  lineNumbers: "on",
                  renderLineHighlight: "line",
                  overviewRulerLanes: 0,
                  hideCursorInOverviewRuler: true,
                  scrollbar: { vertical: "visible", horizontal: "auto", verticalScrollbarSize: 10 },
                  padding: { top: 8, bottom: 8 },
                }}
              />
            ) : activeScript ? (
              <pre className="h-full overflow-auto bg-muted/10 p-4 text-xs leading-relaxed text-foreground/90">
                <code>{shownSql(activeScript)}</code>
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

        {/* Closing a tab with unsaved edits: save them, drop them, or keep the tab. */}
        <AlertDialog open={closing !== null} onOpenChange={(open) => { if (!open) setClosing(null); }}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>{t("sd.scripts.unsavedTitle")}</AlertDialogTitle>
              <AlertDialogDescription>{t("sd.scripts.unsavedMessage").replace("{name}", (closing && byId.get(closing)?.name) || "")}</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>{t("sd.dialog.cancel")}</AlertDialogCancel>
              <Button
                variant="outline"
                onClick={() => {
                  if (closing) closeTab(closing);
                  setClosing(null);
                }}
              >
                {t("sd.scripts.dontSave")}
              </Button>
              <Button
                onClick={() => {
                  if (closing) {
                    saveFile(closing);
                    closeTab(closing);
                  }
                  setClosing(null);
                }}
              >
                {t("sd.scripts.save")}
              </Button>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </TooltipProvider>
  );
}
