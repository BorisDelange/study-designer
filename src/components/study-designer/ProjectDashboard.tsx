import { useState, useRef, useEffect } from "react";
import { useStudyDesigner } from "./context/StudyDesignerContext";
import { createDefaultProtocol } from "@/lib/study-designer/defaults";
import ConfirmDialog from "./ui/ConfirmDialog";
import { importProjectsJson, exportProjectsJson, exportSingleProjectJson, downloadFile, clearState } from "@/lib/study-designer/persistence";
import { Plus, Copy, Trash2, Search, MoreHorizontal, Upload, Download, RotateCcw, FileDown, TriangleAlert, HardDrive } from "lucide-react";

const STATUS_COLORS: Record<string, string> = {
  draft: "bg-orange-100 text-orange-700 dark:bg-orange-900/40 dark:text-orange-400",
  submitted: "bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-400",
  approved: "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-400",
  archived: "bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400",
};

export default function ProjectDashboard({ locale }: { locale: string }) {
  const { state, dispatch, t } = useStudyDesigner();
  const [search, setSearch] = useState("");
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);
  const [resetOpen, setResetOpen] = useState(false);
  const [importError, setImportError] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  // Close menu on outside click
  useEffect(() => {
    if (!openMenuId) return;
    function handleClick(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOpenMenuId(null);
      }
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [openMenuId]);

  const filtered = state.projects.filter((p) => {
    if (!search) return true;
    const q = search.toLowerCase();
    return (
      (p.generalInfo?.acronym || "").toLowerCase().includes(q) ||
      (p.generalInfo?.title || "").toLowerCase().includes(q) ||
      (p.name || "").toLowerCase().includes(q)
    );
  });

  function handleCreate() {
    const baseName = t("sd.project.untitled");
    const existingNames = new Set(
      state.projects.map((p) => (p.generalInfo?.acronym || p.generalInfo?.title || p.name || "").toLowerCase()),
    );
    let name = baseName;
    let i = 2;
    while (existingNames.has(name.toLowerCase())) {
      name = `${baseName} ${i}`;
      i++;
    }
    const project = createDefaultProtocol();
    project.generalInfo.acronym = name;
    dispatch({ type: "CREATE_PROJECT", project });
  }

  function handleDuplicate(projectId: string) {
    dispatch({ type: "DUPLICATE_PROJECT", projectId });
    setOpenMenuId(null);
  }

  function handleDelete(projectId: string) {
    setDeleteTarget(projectId);
    setOpenMenuId(null);
  }

  function confirmDelete() {
    if (deleteTarget) {
      dispatch({ type: "DELETE_PROJECT", projectId: deleteTarget });
      setDeleteTarget(null);
    }
  }

  function handleExportProject(projectId: string) {
    const project = state.projects.find((p) => p.id === projectId);
    if (!project) return;
    const name = project.generalInfo?.acronym || project.generalInfo?.title || "project";
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
    const json = exportSingleProjectJson(project);
    downloadFile(json, `study-designer-${slug}.json`, "application/json");
    setOpenMenuId(null);
  }

  function handleOpen(projectId: string) {
    dispatch({ type: "SET_ACTIVE_PROJECT", projectId });
  }

  function handleImport() {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".json";
    input.onchange = async (e) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (!file) return;
      try {
        const text = await file.text();
        const projects = importProjectsJson(text);
        dispatch({ type: "IMPORT_PROJECTS", projects, replace: false });
      } catch {
        setImportError(true);
      }
    };
    input.click();
  }

  function handleExportAll() {
    const json = exportProjectsJson(state.projects);
    downloadFile(json, "study-designer-all-projects.json", "application/json");
  }

  function confirmReset() {
    clearState();
    dispatch({ type: "RESET_ALL" });
    setResetOpen(false);
  }

  function formatDate(iso: string) {
    try {
      return new Date(iso).toLocaleDateString(locale, {
        day: "numeric",
        month: "short",
        year: "numeric",
      });
    } catch {
      return iso;
    }
  }

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-5xl px-4 py-8 lg:px-8">
        <div className="flex flex-col gap-4 mb-8">
          <h1 className="text-2xl font-bold text-foreground">
            {t("sd.dashboard.title")}
          </h1>
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t("sd.dashboard.search")}
                className="w-full rounded-md border border-border bg-background pl-9 pr-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/50 focus:border-violet-500 focus:outline-none focus:ring-1 focus:ring-violet-500"
              />
            </div>
            <button
              onClick={handleCreate}
              className="inline-flex items-center gap-1.5 rounded-md bg-gray-900 dark:bg-gray-100 px-3 py-2 text-sm text-white dark:text-gray-900 hover:bg-gray-800 dark:hover:bg-gray-200 transition-colors shrink-0"
              title={t("sd.dashboard.newProject")}
            >
              <Plus className="h-4 w-4" />
              <span className="hidden sm:inline">{t("sd.dashboard.newProject")}</span>
            </button>
            <button
              onClick={handleImport}
              className="inline-flex items-center gap-1.5 rounded-md border border-border px-3 py-2 text-sm text-muted-foreground hover:text-foreground hover:bg-accent transition-colors shrink-0"
              title={t("sd.export.importJson")}
            >
              <Upload className="h-4 w-4" />
              <span className="hidden sm:inline">{t("sd.export.importJson")}</span>
            </button>
            <button
              onClick={handleExportAll}
              className="inline-flex items-center gap-1.5 rounded-md border border-border px-3 py-2 text-sm text-muted-foreground hover:text-foreground hover:bg-accent transition-colors shrink-0"
              title={t("sd.export.exportAll")}
            >
              <Download className="h-4 w-4" />
              <span className="hidden sm:inline">{t("sd.export.exportAll")}</span>
            </button>
            <button
              onClick={() => setResetOpen(true)}
              className="inline-flex items-center rounded-md border border-border p-2 text-muted-foreground hover:text-destructive hover:border-destructive/30 hover:bg-destructive/10 transition-colors shrink-0"
              title={t("sd.resetAll")}
            >
              <RotateCcw className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Beta banner */}
        <div className="mb-3 flex items-start gap-3 rounded-lg border border-orange-200 dark:border-orange-800/50 bg-orange-50/80 dark:bg-orange-950/30 px-4 py-3">
          <TriangleAlert className="h-5 w-5 text-orange-500 dark:text-orange-400 mt-0.5 shrink-0" />
          <div>
            <p className="text-sm font-semibold text-orange-800 dark:text-orange-200">{t("sd.dashboard.betaTitle")}</p>
            <p className="text-sm text-orange-700 dark:text-orange-300/90 mt-0.5">{t("sd.dashboard.betaMessage")}</p>
          </div>
        </div>

        {/* Local storage banner */}
        <div className="mb-6 flex items-start gap-3 rounded-lg border border-blue-200 dark:border-blue-800/50 bg-blue-50/80 dark:bg-blue-950/30 px-4 py-3">
          <HardDrive className="h-5 w-5 text-blue-500 dark:text-blue-400 mt-0.5 shrink-0" />
          <div>
            <p className="text-sm font-semibold text-blue-800 dark:text-blue-200">{t("sd.dashboard.localStorageTitle")}</p>
            <p className="text-sm text-blue-700 dark:text-blue-300/90 mt-0.5">{t("sd.dashboard.localStorageMessage")}</p>
          </div>
        </div>

        {filtered.length === 0 && search && (
          <p className="text-sm text-muted-foreground text-center py-12">
            {t("sd.dashboard.noProjects")}
          </p>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((project) => {
            const displayName =
              project.generalInfo?.acronym ||
              project.generalInfo?.title ||
              t("sd.project.untitled");
            const status = project.generalInfo?.status || "draft";
            const statusLabel = t(`sd.status.${status}`);
            const statusColor = STATUS_COLORS[status] || STATUS_COLORS.draft;
            const version = project.generalInfo?.version || "1.0.0";

            const fullTitle = project.generalInfo?.title || project.name || "";

            return (
              <div
                key={project.id}
                onClick={() => handleOpen(project.id)}
                className="group relative flex flex-col rounded-lg border border-border bg-card hover:border-violet-300 hover:shadow-md transition-all cursor-pointer"
              >
                {/* Tooltip */}
                <div className="pointer-events-none absolute -top-2 left-1/2 -translate-x-1/2 -translate-y-full z-50 opacity-0 group-hover:opacity-100 transition-opacity duration-150">
                  <div className="rounded-lg bg-gray-900 dark:bg-gray-100 px-3 py-2 text-xs shadow-lg whitespace-nowrap">
                    <p className="font-semibold text-white dark:text-gray-900">{displayName}</p>
                    {fullTitle && fullTitle !== displayName && (
                      <p className="text-gray-300 dark:text-gray-600 mt-0.5">{fullTitle}</p>
                    )}
                  </div>
                </div>

                {/* "..." menu button */}
                <div className="absolute top-2 right-2 z-10" ref={openMenuId === project.id ? menuRef : undefined}>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      setOpenMenuId(openMenuId === project.id ? null : project.id);
                    }}
                    className="rounded-md p-1 text-muted-foreground hover:text-foreground hover:bg-accent transition-colors"
                  >
                    <MoreHorizontal className="h-4 w-4" />
                  </button>
                  {openMenuId === project.id && (
                    <div
                      className="absolute right-0 top-full mt-1 w-40 rounded-md border border-border bg-popover shadow-md py-1 z-50"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        onClick={() => handleDuplicate(project.id)}
                        className="flex w-full items-center gap-2 px-3 py-1.5 text-sm text-foreground hover:bg-accent transition-colors"
                      >
                        <Copy className="h-3.5 w-3.5" />
                        {t("sd.dashboard.duplicate")}
                      </button>
                      <button
                        onClick={() => handleExportProject(project.id)}
                        className="flex w-full items-center gap-2 px-3 py-1.5 text-sm text-foreground hover:bg-accent transition-colors"
                      >
                        <FileDown className="h-3.5 w-3.5" />
                        {t("sd.dashboard.export")}
                      </button>
                      <div className="my-1 border-t border-border" />
                      <button
                        onClick={() => handleDelete(project.id)}
                        className="flex w-full items-center gap-2 px-3 py-1.5 text-sm text-destructive hover:bg-destructive/10 transition-colors"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        {t("sd.dashboard.delete")}
                      </button>
                    </div>
                  )}
                </div>

                {/* Card content */}
                <div className="flex-1 p-5 pr-10">
                  <h3 className="text-sm font-semibold text-foreground truncate group-hover:text-violet-600 dark:group-hover:text-violet-400 transition-colors">
                    {displayName}
                  </h3>
                  {project.generalInfo?.title &&
                    project.generalInfo.title !== displayName && (
                      <p className="text-xs text-muted-foreground mt-1 truncate">
                        {project.generalInfo.title}
                      </p>
                    )}
                  <div className="flex items-center gap-2 mt-3">
                    <span
                      className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-medium ${statusColor}`}
                    >
                      {statusLabel}
                    </span>
                    <span className="text-[10px] font-mono text-muted-foreground bg-muted px-1.5 py-0.5 rounded">
                      v{version}
                    </span>
                  </div>
                  <p className="text-[11px] text-muted-foreground mt-3">
                    {t("sd.dashboard.lastModified")}{" "}
                    {formatDate(project.updatedAt)}
                  </p>
                </div>
              </div>
            );
          })}

        </div>
      </div>

      {/* Delete confirmation modal */}
      <ConfirmDialog
        open={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        onConfirm={confirmDelete}
        title={t("sd.dashboard.delete")}
        message={t("sd.dashboard.deleteConfirm")}
        confirmLabel={t("sd.dashboard.delete")}
        cancelLabel={t("sd.dialog.cancel")}
        variant="destructive"
      />

      {/* Reset confirmation modal */}
      <ConfirmDialog
        open={resetOpen}
        onClose={() => setResetOpen(false)}
        onConfirm={confirmReset}
        title={t("sd.resetAll")}
        message={t("sd.resetConfirm")}
        confirmLabel={t("sd.dialog.confirmDelete")}
        cancelLabel={t("sd.dialog.cancel")}
        variant="destructive"
      />

      {/* Import error modal */}
      {importError && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div className="absolute inset-0 bg-black/50" onClick={() => setImportError(false)} />
          <div className="relative z-10 w-full max-w-sm rounded-lg border border-border bg-card p-6 shadow-xl mx-4">
            <div className="flex items-center gap-3 mb-2">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-destructive/10">
                <TriangleAlert className="h-5 w-5 text-destructive" />
              </div>
              <h3 className="text-base font-semibold text-foreground">{t("sd.export.importErrorTitle")}</h3>
            </div>
            <p className="mt-2 text-sm text-muted-foreground">{t("sd.export.importError")}</p>
            <div className="mt-6 flex justify-end">
              <button
                onClick={() => setImportError(false)}
                className="rounded-md px-4 py-1.5 text-sm font-medium text-white bg-violet-600 hover:bg-violet-700 transition-colors"
              >
                OK
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
