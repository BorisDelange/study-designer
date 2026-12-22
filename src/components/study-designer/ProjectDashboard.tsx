import { useRef, useState } from "react";
import { adoptProtocolTemplates } from "@/lib/study-designer/protocol-template-library";
import { personAffiliation } from "@/lib/study-designer/person";
import { ErrorDialog } from "@/components/ui/error-dialog";
import ImportDialog from "./catalog/ImportDialog";
import type { AuthorDetails } from "@/lib/user-profile";
import { useStudyDesigner } from "./context/StudyDesignerContext";
import ProjectMenu from "./ProjectMenu";
import ProjectEditDialog from "./ProjectEditDialog";
import { StatusPill } from "./ui/StatusPill";
import { readBackupFile } from "@/lib/study-designer/protocol-backup";
import { localAttachmentIds, storeAttachmentBytes } from "@/lib/study-designer/archive-store";
import type { StudyProtocol } from "@/lib/study-designer/types";
import { ClipboardList, MoreHorizontal, Plus, Search, Upload, UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { CardGrid } from "@/components/ui/card-grid";
import { CardMetaFooter } from "@/components/ui/card-meta-footer";
import { EmptyState } from "@/components/ui/empty-state";
import { PageContainer, PageHeader } from "@/components/ui/page-header";
import { ListPageToolbar } from "@/components/ui/list-page-toolbar";
import { EMPTY_PROJECT_QUERY, filterProjects, type ProjectQuery, type ProjectSortKey } from "@/lib/study-designer/project-filter";
import { useProtocolStatuses } from "@/hooks/use-protocol-statuses";
import { useMemberFunctions } from "@/hooks/use-member-functions";
import { useSession } from "@/hooks/use-session";
import { assigneesOf, functionName } from "@/lib/study-designer/member-functions";
import { statusName, statusStyle } from "@/lib/study-designer/protocol-statuses";
import { BadgeStrip } from "./ui/ProtocolBadges";
import { badgeFilterOptions } from "@/lib/study-designer/badge-categories";
import { useBadgeCategories } from "@/hooks/use-badge-categories";
import { TruncatedText } from "@/components/ui/truncated-text";
import { asCopy, asReplacement, partitionImport } from "@/lib/study-designer/import-merge";
import { ImportConflictDialog } from "@/components/ui/import-conflict-dialog";
import { projectDisplayName as displayName } from "@/lib/study-designer/project-names";
import { cardMenuTriggerClass } from "@/lib/utils";
import { useServerProtocols } from "@/hooks/use-server-protocols";
import { useCan } from "@/hooks/use-session";
import { Users as UsersIcon } from "lucide-react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

/** A protocol shared with the whole instance (server mode). */
function SharedMark({ t }: { t: (key: string) => string }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span tabIndex={0} className="flex items-center text-muted-foreground" aria-label={t("sd.members.sharedInstance")}>
          <UsersIcon size={12} />
        </span>
      </TooltipTrigger>
      <TooltipContent side="top" className="text-xs">{t("sd.members.sharedInstance")}</TooltipContent>
    </Tooltip>
  );
}

/** Who made the protocol, as Linkr's cards show it; a protocol made before authoring shows its first listed author. */
function cardAuthor(project: StudyProtocol, locale: string): { name: string; details?: AuthorDetails } | null {
  if (project.createdBy) return { name: project.createdBy, details: project.createdByDetails };
  const a = project.generalInfo?.authors?.find((x) => x.firstName || x.lastName);
  if (!a) return null;
  return {
    name: [a.firstName, a.lastName].filter(Boolean).join(" "),
    details: { firstName: a.firstName, lastName: a.lastName, affiliation: personAffiliation(a, locale), profession: a.profession, email: a.email, orcid: a.orcid },
  };
}

export default function ProjectDashboard({ locale }: { locale: string }) {
  const { state, dispatch, t } = useStudyDesigner();
  const server = useServerProtocols();
  const can = useCan();
  const professionLabel = (p: string | undefined) => (p ? (t(`sd.profession.${p}`).startsWith("sd.") ? p : t(`sd.profession.${p}`)) : undefined);
  const [query, setQuery] = useState<ProjectQuery>(EMPTY_PROJECT_QUERY);
  const { categories } = useBadgeCategories();
  const [importError, setImportError] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  // A new protocol is named in a dialog before it is created.
  const [createOpen, setCreateOpen] = useState(false);
  // Imported protocols already here, asked about one at a time.
  const [conflicts, setConflicts] = useState<{ incoming: StudyProtocol; existing: StudyProtocol }[]>([]);
  const conflict = conflicts[0];
  // The attachments' bytes of the file being imported, written as each protocol is taken.
  const importedFiles = useRef<Map<string, Uint8Array>>(new Map());

  const { functions: memberFunctions } = useMemberFunctions();
  const me = useSession()?.user;
  const assigned = (p: StudyProtocol) => assigneesOf(server.meta.get(p.id)?.functions ?? [], memberFunctions);
  const filtered = filterProjects(state.projects, query, locale, (p) => assigned(p).map((a) => a.userId));
  // The accounts some protocol is assigned to, the signed-in one first as *Me*.
  const assigneesHere = new Map<number, string>();
  for (const p of state.projects) for (const a of assigned(p)) assigneesHere.set(a.userId, a.displayName);
  // Only the values some protocol has are offered as filters.
  const statusesHere = new Set(state.projects.map((p) => p.generalInfo?.status ?? ""));
  const { statuses } = useProtocolStatuses();
  // The instance's statuses in their order, then any a protocol keeps that the instance no longer has.
  const statusOptions = [...statuses.map((s) => s.id), ...[...statusesHere].filter((s) => s && !statuses.some((d) => d.id === s)), ""];
  const typesHere = new Set(state.projects.map((p) => p.generalInfo?.studyType ?? "").filter(Boolean));

  function conflictDescription(c: (typeof conflicts)[number] | undefined): string {
    if (!c) return "";
    const fileName = displayName(c.incoming, t("sd.project.untitled"));
    const localName = displayName(c.existing, t("sd.project.untitled"));
    const text = t("sd.import.conflictDesc").replace("{name}", fileName);
    return localName === fileName ? text : `${text} ${t("sd.import.conflictRenamed").replace("{name}", localName)}`;
  }

  /** A backup: picked, dropped, or a repository's files (`protocol.json` and its attachments). */
  async function importFile(file: File) {
    try {
      const { projects, files } = await readBackupFile(await file.arrayBuffer(), t, await localAttachmentIds(state.projects));
      importedFiles.current = files;
      // A protocol's template the library lacks joins it, so new protocols can use it.
      await adoptProtocolTemplates(projects);
      const { fresh, conflicts } = partitionImport(state.projects, projects);
      if (fresh.length) {
        await storeAttachmentBytes(fresh, files);
        dispatch({ type: "IMPORT_PROJECTS", projects: fresh, replace: false });
      }
      setConflicts(conflicts);
    } catch {
      setImportError(true);
    }
  }

  return (
    <PageContainer width="wide">
      <PageHeader
        title={t("sd.dashboard.title")}
        description={t("sd.dashboard.description")}
        actions={
          <>
            {can("protocol:create") && (
              <>
                <Button variant="outline" size="sm" className="gap-1 text-xs" onClick={() => setImportOpen(true)}>
                  <Upload size={14} />
                  {t("sd.export.importJson")}
                </Button>
                <Button size="sm" className="gap-1 text-xs" onClick={() => setCreateOpen(true)}>
                  <Plus size={14} />
                  {t("sd.dashboard.newProject")}
                </Button>
              </>
            )}
          </>
        }
      />

      {state.projects.length > 0 && (
        <ListPageToolbar
          className="mt-6"
          searchQuery={query.search}
          onSearchChange={(search) => setQuery((q) => ({ ...q, search }))}
          searchPlaceholder={t("sd.dashboard.search")}
          labels={{ filters: t("sd.common.filters"), sortBy: t("sd.common.sortBy"), clear: t("sd.common.clear") }}
          filterGroups={[
            {
              key: "status",
              label: t("sd.dashboard.filterStatus"),
              options: statusOptions
                .filter((s) => statusesHere.has(s))
                .map((s) => ({ value: s, label: s ? statusName(s, locale, statuses) : t("sd.dashboard.noStatus"), dotClass: s ? statusStyle(s, statuses).dot : "bg-muted-foreground/30" })),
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
              options: badgeFilterOptions(state.projects, categories, locale, t("sd.badges.noCategory")),
              selected: query.badges,
              onChange: (badges) => setQuery((q) => ({ ...q, badges })),
            },
            ...(assigneesHere.size
              ? [
                  {
                    key: "assignees",
                    label: t("sd.dashboard.filterAssignee"),
                    options: [...assigneesHere]
                      .sort(([a], [b]) => (a === me?.id ? -1 : b === me?.id ? 1 : 0))
                      .map(([id, name]) => ({ value: String(id), label: id === me?.id ? `${t("sd.dashboard.assignedToMe")} (${name})` : name })),
                    selected: query.assignees,
                    onChange: (assignees: string[]) => setQuery((q) => ({ ...q, assignees })),
                  },
                ]
              : []),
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
            const author = cardAuthor(project, locale);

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
                        <StatusPill status={status} />
                        {/* The menu's dialogs are portals: their clicks must not bubble to the card and open it. */}
                        <div className="contents" onClick={(e) => e.stopPropagation()}>
                          <ProjectMenu
                            project={project}
                            trigger={
                              <Button
                                variant="ghost"
                                size="icon-sm"
                                className={cardMenuTriggerClass}
                                aria-label={t("sd.common.actions")}
                                onKeyDown={(e) => e.stopPropagation()}
                              >
                                <MoreHorizontal size={14} />
                              </Button>
                            }
                          />
                        </div>
                      </div>
                    </div>
                    <div className="mt-2 h-4">
                      {title && title !== name && (
                        <TruncatedText text={title} className="text-xs font-medium text-foreground/80" />
                      )}
                    </div>
                    <TruncatedText text={description} lines={2} className="mt-1 h-8 text-xs leading-4 text-muted-foreground" />
                    <div className="mt-1.5 flex h-5 min-w-0 items-center gap-1.5">
                      <Badge variant="outline" className="shrink-0 font-mono">v{project.generalInfo?.version || "1.0.0"}</Badge>
                      <BadgeStrip badges={project.badges ?? []} locale={locale} />
                      {assigned(project).length > 0 && (
                        <span className="ml-auto flex shrink-0 items-center gap-2">
                          {assigned(project).map((a) => (
                            <span
                              key={a.userId}
                              data-testid="card-assignee"
                              title={a.functions.map((f) => functionName(f, locale, memberFunctions)).join(", ")}
                              className="inline-flex items-center gap-1 text-[11px] text-muted-foreground"
                            >
                              <UserRound size={12} aria-hidden />
                              {a.displayName}
                            </span>
                          ))}
                        </span>
                      )}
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
                    updatedBy={server.meta.get(project.id)?.updatedBy ?? undefined}
                    locale={locale}
                    labels={{ created: t("sd.common.created"), modified: t("sd.common.modified"), modifiedBy: t("sd.common.modifiedBy") }}
                    trailing={server.meta.get(project.id)?.visibility === "instance" ? <SharedMark t={t} /> : undefined}
                  />
                </div>
              </Card>
            );
          })}
        </CardGrid>
      )}

      <ProjectEditDialog project={null} open={createOpen} onOpenChange={setCreateOpen} />

      <ImportConflictDialog
        open={conflict !== undefined}
        onOpenChange={(open) => { if (!open) setConflicts((c) => c.slice(1)); }}
        title={t("sd.import.conflictTitle")}
        description={conflictDescription(conflict)}
        cancelLabel={t("sd.dialog.cancel")}
        duplicateLabel={t("sd.import.keepBoth")}
        overwriteLabel={t("sd.import.overwrite")}
        onDuplicate={() => {
          if (!conflict) return;
          const copy = asCopy(conflict.incoming, state.projects, t("sd.project.copyLabel"));
          void storeAttachmentBytes([copy], importedFiles.current)
            .then(() => dispatch({ type: "IMPORT_PROJECTS", projects: [copy], replace: false }))
            .catch(() => setImportError(true));
        }}
        onOverwrite={() => {
          if (!conflict) return;
          const replacement = asReplacement(conflict.incoming, conflict.existing);
          void storeAttachmentBytes([replacement], importedFiles.current)
            .then(() => dispatch({ type: "REPLACE_PROJECT", project: replacement, asStored: true }))
            .catch(() => setImportError(true));
        }}
      />

      <ImportDialog
        open={importOpen}
        onOpenChange={setImportOpen}
        title={t("sd.dashboard.importTitle")}
        accept=".zip,.json"
        hint={t("sd.dashboard.importHint")}
        onFile={importFile}
        t={t}
        locale={locale}
      />

      <ErrorDialog
        open={importError}
        onClose={() => setImportError(false)}
        title={t("sd.export.importErrorTitle")}
        message={t("sd.export.importError")}
      />
    </PageContainer>
  );
}
