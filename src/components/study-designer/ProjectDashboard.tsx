import { useState } from "react";
import { stampAuthored, type AuthorDetails } from "@/lib/user-profile";
import { useStudyDesigner } from "./context/StudyDesignerContext";
import { createDefaultProtocol } from "@/lib/study-designer/defaults";
import ConfirmDialog from "./ui/ConfirmDialog";
import ProjectEditDialog from "./ProjectEditDialog";
import { StatusPill } from "./ui/StatusPill";
import { importProjectsJson, exportSingleProjectJson, downloadFile } from "@/lib/study-designer/persistence";
import type { StudyProtocol } from "@/lib/study-designer/types";
import { ClipboardList, Copy, Download, HardDrive, MoreHorizontal, Pencil, Plus, Search, Trash2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { CardGrid } from "@/components/ui/card-grid";
import { CardMetaFooter } from "@/components/ui/card-meta-footer";
import { EmptyState } from "@/components/ui/empty-state";
import { PageContainer, PageHeader } from "@/components/ui/page-header";
import { ListPageToolbar } from "@/components/ui/list-page-toolbar";
import { EMPTY_PROJECT_QUERY, filterProjects, type ProjectQuery, type ProjectSortKey } from "@/lib/study-designer/project-filter";
import { STATUS_STYLE } from "./ui/StatusPill";
import { BadgeStrip } from "./ui/ProtocolBadges";
import { badgeLabelsInUse } from "@/lib/study-designer/badges";
import { TruncatedText } from "@/components/ui/truncated-text";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { backupFileName } from "@/lib/study-designer/backup";
import { asCopy, asReplacement, partitionImport } from "@/lib/study-designer/import-merge";
import { ImportConflictDialog } from "@/components/ui/import-conflict-dialog";
import { projectDisplayName as displayName } from "@/lib/study-designer/project-names";
import { cardMenuTriggerClass } from "@/lib/utils";
import { STUDY_DESIGNER_EVENTS } from "@/lib/study-designer/app-events";

/** Who made the protocol, as Linkr's cards show it; a protocol made before authoring shows its first listed author. */
function cardAuthor(project: StudyProtocol): { name: string; details?: AuthorDetails } | null {
  if (project.createdBy) return { name: project.createdBy, details: project.createdByDetails };
  const a = project.generalInfo?.authors?.find((x) => x.firstName || x.lastName);
  if (!a) return null;
  return {
    name: [a.firstName, a.lastName].filter(Boolean).join(" "),
    details: { firstName: a.firstName, lastName: a.lastName, affiliation: a.institution, profession: a.profession, email: a.email, orcid: a.orcid },
  };
}

export default function ProjectDashboard({ locale }: { locale: string }) {
  const { state, dispatch, t } = useStudyDesigner();
  const professionLabel = (p: string | undefined) => (p ? (t(`sd.profession.${p}`).startsWith("sd.") ? p : t(`sd.profession.${p}`)) : undefined);
  const [query, setQuery] = useState<ProjectQuery>(EMPTY_PROJECT_QUERY);
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);
  const [editTarget, setEditTarget] = useState<string | null>(null);
  const [importError, setImportError] = useState(false);
  // Imported protocols already here, asked about one at a time.
  const [conflicts, setConflicts] = useState<{ incoming: StudyProtocol; existing: StudyProtocol }[]>([]);
  const conflict = conflicts[0];

  const filtered = filterProjects(state.projects, query, locale);
  // Only the values some protocol has are offered as filters.
  const statusesHere = new Set(state.projects.map((p) => p.generalInfo?.status ?? ""));
  const typesHere = new Set(state.projects.map((p) => p.generalInfo?.studyType ?? "").filter(Boolean));

  function handleCreate() {
    const baseName = t("sd.project.untitled");
    const existingNames = new Set(state.projects.map((p) => displayName(p, "").toLowerCase()));
    let name = baseName;
    let i = 2;
    while (existingNames.has(name.toLowerCase())) {
      name = `${baseName} ${i}`;
      i++;
    }
    const project = { ...createDefaultProtocol(), ...stampAuthored() };
    project.generalInfo.acronym = name;
    dispatch({ type: "CREATE_PROJECT", project });
  }

  function conflictDescription(c: (typeof conflicts)[number] | undefined): string {
    if (!c) return "";
    const fileName = displayName(c.incoming, t("sd.project.untitled"));
    const localName = displayName(c.existing, t("sd.project.untitled"));
    const text = t("sd.import.conflictDesc").replace("{name}", fileName);
    return localName === fileName ? text : `${text} ${t("sd.import.conflictRenamed").replace("{name}", localName)}`;
  }

  function handleBackup(project: StudyProtocol) {
    downloadFile(exportSingleProjectJson(project), backupFileName(displayName(project, "protocol")), "application/json");
  }

  function handleImport() {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".json";
    input.onchange = async (e) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (!file) return;
      try {
        const { fresh, conflicts } = partitionImport(state.projects, importProjectsJson(await file.text()));
        if (fresh.length) dispatch({ type: "IMPORT_PROJECTS", projects: fresh, replace: false });
        setConflicts(conflicts);
      } catch {
        setImportError(true);
      }
    };
    input.click();
  }

  return (
    <PageContainer width="wide">
      <PageHeader
        title={t("sd.dashboard.title")}
        description={t("sd.dashboard.description")}
        actions={
          <>
            <Button variant="outline" size="sm" className="gap-1 text-xs" onClick={handleImport}>
              <Upload size={14} />
              {t("sd.export.importJson")}
            </Button>
            <Button size="sm" className="gap-1 text-xs" onClick={handleCreate}>
              <Plus size={14} />
              {t("sd.dashboard.newProject")}
            </Button>
          </>
        }
      />

      {/* Where the data lives. Not a warning (nothing is wrong), so it is a quiet
          muted band rather than Linkr's NoticeBanner, which is for problems. */}
      <div className="mt-6 flex flex-wrap items-start gap-x-3 gap-y-2 rounded-lg border bg-muted/40 px-4 py-3">
        <HardDrive size={16} className="mt-0.5 shrink-0 text-muted-foreground" />
        <div className="min-w-0 flex-1 basis-56">
          <p className="text-sm font-medium text-foreground">{t("sd.dashboard.localStorageTitle")}</p>
          <p className="mt-0.5 text-xs text-muted-foreground">{t("sd.dashboard.localStorageMessage")}</p>
        </div>
        {state.projects.length > 0 && (
          <Button
            variant="outline"
            size="sm"
            className="ml-7 shrink-0 gap-1 self-center text-xs sm:ml-0"
            onClick={() => window.dispatchEvent(new Event(STUDY_DESIGNER_EVENTS.backupAll))}
          >
            <Download size={14} />
            {t("sd.dashboard.downloadAll")}
          </Button>
        )}
      </div>

      {state.projects.length > 0 && (
        <ListPageToolbar
          searchQuery={query.search}
          onSearchChange={(search) => setQuery((q) => ({ ...q, search }))}
          searchPlaceholder={t("sd.dashboard.search")}
          labels={{ filters: t("sd.common.filters"), sortBy: t("sd.common.sortBy"), clear: t("sd.common.clear") }}
          filterGroups={[
            {
              key: "status",
              label: t("sd.dashboard.filterStatus"),
              options: (["draft", "submitted", "approved", "archived", ""] as const)
                .filter((s) => statusesHere.has(s))
                .map((s) => ({ value: s, label: s ? t(`sd.status.${s}`) : t("sd.dashboard.noStatus"), dotClass: s ? STATUS_STYLE[s].dot : "bg-muted-foreground/30" })),
              selected: query.statuses,
              onChange: (statuses) => setQuery((q) => ({ ...q, statuses })),
            },
            {
              key: "studyType",
              label: t("sd.dashboard.filterStudyType"),
              options: [...typesHere].map((v) => ({ value: v, label: t(`sd.studyType.${v}`) })),
              selected: query.studyTypes,
              onChange: (studyTypes) => setQuery((q) => ({ ...q, studyTypes })),
            },
            {
              key: "badges",
              label: t("sd.badges.title"),
              options: badgeLabelsInUse(state.projects).map((label) => ({ value: label, label })),
              selected: query.badges,
              onChange: (badges) => setQuery((q) => ({ ...q, badges })),
            },
          ]}
          sort={{
            options: [
              { key: "name", label: t("sd.dashboard.sortName") },
              { key: "updatedAt", label: t("sd.dashboard.sortUpdated") },
              { key: "createdAt", label: t("sd.dashboard.sortCreated") },
            ],
            value: query.sort,
            onChange: (sort) => setQuery((q) => ({ ...q, sort: sort as { key: ProjectSortKey; dir: "asc" | "desc" } | null })),
          }}
        />
      )}

      {state.projects.length === 0 ? (
        <Card className="mt-6">
          <EmptyState icon={ClipboardList} title={t("sd.dashboard.empty")} description={t("sd.dashboard.emptyDesc")} />
        </Card>
      ) : filtered.length === 0 ? (
        <EmptyState icon={Search} title={t("sd.dashboard.noProjects")} variant="filtered" />
      ) : (
        <CardGrid className="mt-4">
          {filtered.map((project) => {
            const name = displayName(project, t("sd.project.untitled"));
            const status = project.generalInfo?.status || "draft";
            const title = project.generalInfo?.title;
            const description = project.generalInfo?.description;
            const author = cardAuthor(project);

            return (
              <Card
                key={project.id}
                data-testid="protocol-card"
                role="button"
                tabIndex={0}
                aria-label={name}
                className="relative flex min-h-44 cursor-pointer flex-col gap-0 py-0 transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                onClick={() => dispatch({ type: "SET_ACTIVE_PROJECT", projectId: project.id })}
                onKeyDown={(e) => {
                  if (e.target !== e.currentTarget) return;
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    dispatch({ type: "SET_ACTIVE_PROJECT", projectId: project.id });
                  }
                }}
              >
                <div className="flex flex-1 flex-col px-4 pt-5">
                  <div className="flex flex-1 flex-col justify-center">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-violet-500/10">
                          <ClipboardList size={20} className="text-violet-600 dark:text-violet-400" />
                        </div>
                        <TruncatedText text={name} className="min-w-0 flex-1 text-sm font-medium text-card-foreground" />
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <StatusPill status={status} label={t(`sd.status.${status}`)} />
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              className={cardMenuTriggerClass}
                              aria-label={t("sd.common.actions")}
                              onClick={(e) => e.stopPropagation()}
                              onKeyDown={(e) => e.stopPropagation()}
                            >
                              <MoreHorizontal size={14} />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end" onClick={(e) => e.stopPropagation()}>
                            <DropdownMenuItem onClick={() => setEditTarget(project.id)}>
                              <Pencil size={14} />
                              {t("sd.project.edit")}
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => handleBackup(project)}>
                              <Download size={14} />
                              {t("sd.backup.download")}
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => dispatch({ type: "DUPLICATE_PROJECT", projectId: project.id, copyLabel: t("sd.project.copyLabel"), authored: stampAuthored() })}>
                              <Copy size={14} />
                              {t("sd.dashboard.duplicate")}
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem
                              onClick={() => setDeleteTarget(project.id)}
                              className="text-destructive focus:text-destructive"
                            >
                              <Trash2 size={14} className="text-destructive" />
                              {t("sd.dashboard.delete")}
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                    </div>
                    <div className="mt-2 h-4">
                      {title && title !== name && (
                        <TruncatedText text={title} className="text-xs font-medium text-foreground/80" />
                      )}
                    </div>
                    <p className="mt-1 line-clamp-2 h-8 text-xs leading-4 text-muted-foreground">{description}</p>
                    <div className="mt-1.5 flex h-5 min-w-0 items-center gap-1.5">
                      <Badge variant="outline" className="shrink-0 font-mono">v{project.generalInfo?.version || "1.0.0"}</Badge>
                      <BadgeStrip badges={project.badges ?? []} />
                    </div>
                  </div>
                  <CardMetaFooter
                    author={author?.name}
                    authorRows={[
                      [t("sd.profile.affiliation"), author?.details?.affiliation],
                      [t("sd.generalInfo.authorProfession"), professionLabel(author?.details?.profession)],
                      [t("sd.generalInfo.authorEmail"), author?.details?.email],
                      [t("sd.generalInfo.authorOrcid"), author?.details?.orcid],
                    ]}
                    createdAt={project.createdAt}
                    updatedAt={project.updatedAt}
                    locale={locale}
                    labels={{ created: t("sd.common.created"), modified: t("sd.common.modified") }}
                  />
                </div>
              </Card>
            );
          })}
        </CardGrid>
      )}

      <ProjectEditDialog
        project={state.projects.find((p) => p.id === editTarget) ?? null}
        open={editTarget !== null}
        onOpenChange={(open) => { if (!open) setEditTarget(null); }}
      />

      <ConfirmDialog
        open={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) dispatch({ type: "DELETE_PROJECT", projectId: deleteTarget });
        }}
        title={t("sd.dashboard.delete")}
        message={t("sd.dashboard.deleteConfirm")}
        confirmLabel={t("sd.dashboard.delete")}
        cancelLabel={t("sd.dialog.cancel")}
        variant="destructive"
      />

      <ImportConflictDialog
        open={conflict !== undefined}
        onOpenChange={(open) => { if (!open) setConflicts((c) => c.slice(1)); }}
        title={t("sd.import.conflictTitle")}
        description={conflictDescription(conflict)}
        cancelLabel={t("sd.dialog.cancel")}
        duplicateLabel={t("sd.import.keepBoth")}
        overwriteLabel={t("sd.import.overwrite")}
        onDuplicate={() => {
          if (conflict) dispatch({ type: "IMPORT_PROJECTS", projects: [asCopy(conflict.incoming, state.projects, t("sd.project.copyLabel"))], replace: false });
        }}
        onOverwrite={() => {
          if (conflict) dispatch({ type: "REPLACE_PROJECT", project: asReplacement(conflict.incoming, conflict.existing) });
        }}
      />

      <AlertDialog open={importError} onOpenChange={setImportError}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("sd.export.importErrorTitle")}</AlertDialogTitle>
            <AlertDialogDescription>{t("sd.export.importError")}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogAction>OK</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </PageContainer>
  );
}
