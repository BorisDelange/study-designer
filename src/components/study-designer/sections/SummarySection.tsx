import { useState } from "react";
import { ArrowUpRight, Calendar, CheckCircle2, Circle, GripVertical, LayoutTemplate, Plus, Trash2, User } from "lucide-react";
import { DndContext, closestCenter, KeyboardSensor, PointerSensor, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { SortableContext, arrayMove, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { restrictToVerticalAxis } from "@dnd-kit/modifiers";
import { CSS } from "@dnd-kit/utilities";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useUrlTab } from "@/hooks/use-url-tab";
import { cn } from "@/lib/utils";
import { generateId } from "@/lib/study-designer/defaults";
import { localizedText, protocolTemplate, templateCompletion, protocolFieldValues } from "@/lib/study-designer/protocol-template";
import { taskProgress } from "@/lib/study-designer/protocol-summary";
import type { ProtocolTask, StudyProtocol } from "@/lib/study-designer/types";
import { useStudyDesigner } from "../context/StudyDesignerContext";
import { StatusPill } from "../ui/StatusPill";
import { BadgeStrip } from "../ui/ProtocolBadges";
import { MarkdownEditor } from "../ui/MarkdownEditor";
import { useConfirmDelete } from "../ui/useConfirmDelete";
import { LicensePanel } from "../ui/LicensePanel";
import ChangeTemplateDialog from "../ChangeTemplateDialog";
import { useProtocolTemplates } from "@/hooks/use-protocol-templates";
import { newerVersion, orphanFieldIds } from "@/lib/study-designer/protocol-template-library";

const SUMMARY_TABS = ["overview", "readme", "license", "tasks"] as const;
type SummaryTab = (typeof SUMMARY_TABS)[number];

function formatDate(iso: string | undefined, locale: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString(locale === "en" ? "en-GB" : "fr-FR", { day: "numeric", month: "long", year: "numeric" });
}

/**
 * Where a protocol opens, laid out as a Linkr project's Summary: its name, status, badges and
 * description on top, then tabs. Overview: the README and the to-do list side by side. README,
 * Licence, Tasks (the to-do list and notes, working material kept out of the documents). The
 * page takes the window's full width and height (`wide`).
 */
export default function SummarySection() {
  const { activeProject, dispatch, state, t, locale } = useStudyDesigner();
  const [tab, setTab] = useUrlTab({ key: `summary:${activeProject?.id}`, tabs: SUMMARY_TABS, defaultTab: "overview" });
  const { templates } = useProtocolTemplates();
  const [changeOpen, setChangeOpen] = useState(false);
  if (!activeProject) return null;
  const project = activeProject;
  const info = project.generalInfo;
  const status = info.status || "draft";
  const template = protocolTemplate(project);
  const newer = newerVersion(project.template, templates);
  const orphans = orphanFieldIds(template, project.fields);
  const name = info.acronym || info.title || t("sd.project.untitled");

  const update = (section: "readme" | "license" | "tasks" | "notes", data: unknown) => dispatch({ type: "UPDATE_SECTION", projectId: project.id, section, data });

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* The protocol, as a Linkr project heads its Summary. */}
      <div className="shrink-0 pb-2">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="text-2xl font-bold text-foreground">{name}</h2>
          <StatusPill status={status} label={t(`sd.status.${status}`)} />
          {info.version && <Badge variant="outline">v{info.version}</Badge>}
          <BadgeStrip badges={project.badges ?? []} locale={locale} className="flex-wrap" />
        </div>
        {info.acronym && info.title && <p className="mt-1 text-sm font-medium text-foreground/80">{info.title}</p>}
        {info.description && <p className="mt-1 whitespace-pre-line text-sm text-muted-foreground">{info.description}</p>}
        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
          <span className="flex items-center gap-1">
            <Calendar size={11} />
            {t("sd.summary.createdAt")} {formatDate(project.createdAt, locale) || "—"}
          </span>
          {project.createdBy && (
            <span className="flex items-center gap-1">
              <User size={11} />
              {t("sd.summary.createdBy")} {project.createdBy}
            </span>
          )}
          <span className="flex items-center gap-1">
            <LayoutTemplate size={11} />
            {localizedText(template.name, locale)} · v{template.version}
            {newer && (
              <button type="button" onClick={() => setChangeOpen(true)} className="ml-1 rounded-full bg-amber-500/10 px-1.5 py-px font-medium text-amber-700 hover:bg-amber-500/20 dark:text-amber-400">
                {t("sd.summary.newerTemplate").replace("{version}", newer.version)}
              </button>
            )}
            {state.editMode && !newer && (
              <button type="button" onClick={() => setChangeOpen(true)} className="ml-1 underline-offset-2 hover:underline">
                {t("sd.summary.changeTemplateShort")}
              </button>
            )}
          </span>
        </div>
      </div>

      <Tabs value={tab} onValueChange={(v) => setTab(v as SummaryTab)} className="flex min-h-0 flex-1 flex-col">
        <TabsList variant="line" className="shrink-0 self-start!">
          <TabsTrigger value="overview">{t("sd.summary.tabOverview")}</TabsTrigger>
          <TabsTrigger value="readme">{t("sd.summary.tabReadme")}</TabsTrigger>
          <TabsTrigger value="license">{t("sd.summary.tabLicense")}</TabsTrigger>
          <TabsTrigger value="tasks">{t("sd.summary.tabTasks")}</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="flex min-h-0 flex-1 flex-col gap-4">
          <div className="grid min-h-[24rem] flex-1 grid-cols-1 gap-4 lg:grid-cols-2">
            <ReadmePreview project={project} onViewFull={() => setTab("readme")} />
            <TodoPreview tasks={project.tasks ?? []} onChange={(tasks) => update("tasks", tasks)} onViewFull={() => setTab("tasks")} />
          </div>
          <CompletionCard project={project} />
          {orphans.length > 0 && <OrphanValues ids={orphans} values={project.fields ?? {}} />}
        </TabsContent>

        <TabsContent value="readme" className="flex min-h-0 flex-1 flex-col">
          <ReadmeTab project={project} onChange={(v) => update("readme", v)} />
        </TabsContent>

        <TabsContent value="license" className="min-h-0 flex-1">
          <LicensePanel license={project.license} onChange={(l) => update("license", l)} editable={state.editMode} t={t} locale={locale} />
        </TabsContent>

        <TabsContent value="tasks" className="min-h-0 flex-1">
          <div className="grid h-full min-h-[24rem] grid-cols-1 gap-4 lg:grid-cols-2">
            <TaskList tasks={project.tasks ?? []} onChange={(tasks) => update("tasks", tasks)} />
            <NotesPanel notes={project.notes ?? ""} onChange={(v) => update("notes", v)} />
          </div>
        </TabsContent>
      </Tabs>
      <ChangeTemplateDialog project={project} open={changeOpen} onOpenChange={setChangeOpen} />
    </div>
  );
}

const CARD = "flex min-h-0 flex-col rounded-xl border bg-card p-5 shadow-sm";

/**
 * What is left to do on the template's own pages (a call's required fields, its limits), each
 * page a link. Shown when the template asks for something.
 */
function CompletionCard({ project }: { project: StudyProtocol }) {
  const { dispatch, t, locale } = useStudyDesigner();
  const pages = templateCompletion(protocolTemplate(project), protocolFieldValues(protocolTemplate(project), project)).filter(({ completion }) => completion.required > 0 || completion.problems.length > 0);
  if (!pages.length) return null;
  const done = pages.every(({ completion }) => completion.problems.length === 0);
  return (
    <section className={cn(CARD, "shrink-0")} aria-label={t("sd.fields.completion")}>
      <CardTitle title={t("sd.fields.completion")} extra={done ? <CheckCircle2 size={14} className="text-emerald-600" /> : undefined} />
      <ul className="mt-3 space-y-1.5 text-sm">
        {pages.map(({ page, completion }) => (
          <li key={page.id} className="flex items-center gap-2">
            <span className={cn("size-1.5 shrink-0 rounded-full", completion.problems.length ? "bg-amber-500" : "bg-emerald-500")} />
            <button type="button" className="truncate text-left hover:underline" onClick={() => dispatch({ type: "SET_ACTIVE_SECTION", sectionId: page.id })}>
              {localizedText(page.label, locale) || page.id}
            </button>
            <span className="ml-auto shrink-0 text-xs text-muted-foreground">
              {completion.required > 0 && t("sd.fields.requiredFilled").replace("{filled}", String(completion.filled)).replace("{required}", String(completion.required))}
              {completion.problems.length > 0 && ` · ${t("sd.fields.pageToDo").replace("{n}", String(completion.problems.length))}`}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** A value written in a field the template no longer has, as text. */
function orphanText(value: unknown): string {
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  if (Array.isArray(value)) return value.map((v) => (v && typeof v === "object" && "cells" in v ? Object.values((v as { cells: Record<string, string> }).cells).join(" | ") : String(v))).join("; ");
  return JSON.stringify(value);
}

/** The protocol's values for fields its template does not have: kept, shown here, never dropped. */
function OrphanValues({ ids, values }: { ids: string[]; values: Record<string, unknown> }) {
  const { t } = useStudyDesigner();
  return (
    <section className={cn(CARD, "shrink-0 border-amber-500/30")} aria-label={t("sd.summary.orphans")}>
      <CardTitle title={t("sd.summary.orphans")} />
      <p className="mt-1 text-xs text-muted-foreground">{t("sd.summary.orphansDesc")}</p>
      <dl className="mt-3 space-y-2 text-sm">
        {ids.map((id) => (
          <div key={id}>
            <dt className="font-mono text-xs text-muted-foreground">{id}</dt>
            <dd className="whitespace-pre-wrap text-foreground">{orphanText(values[id])}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function CardTitle({ title, extra, onViewFull }: { title: string; extra?: React.ReactNode; onViewFull?: () => void }) {
  const { t } = useStudyDesigner();
  return (
    <div className="flex shrink-0 items-center justify-between gap-2">
      <div className="flex items-center gap-2">
        <h3 className="text-sm font-semibold text-foreground">{title}</h3>
        {extra}
      </div>
      {onViewFull && (
        <Button variant="ghost" className="h-6 gap-1 px-2 text-xs" onClick={onViewFull}>
          {t("sd.summary.viewFull")}
          <ArrowUpRight size={12} />
        </Button>
      )}
    </div>
  );
}

function ReadmePreview({ project, onViewFull }: { project: StudyProtocol; onViewFull: () => void }) {
  const { t } = useStudyDesigner();
  const readme = project.readme?.trim() ?? "";
  return (
    <section className={CARD} aria-label={t("sd.summary.tabReadme")}>
      <CardTitle title={t("sd.summary.tabReadme")} onViewFull={onViewFull} />
      <div className="mt-3 min-h-0 flex-1 overflow-y-auto">
        {readme ? (
          <MarkdownEditor label={t("sd.summary.tabReadme")} hideLabel value={readme} onChange={() => {}} readOnly />
        ) : (
          <p className="text-xs text-muted-foreground">{t("sd.summary.readmeEmpty")}</p>
        )}
      </div>
    </section>
  );
}

function Progress({ tasks }: { tasks: readonly ProtocolTask[] }) {
  const { done, total, percent } = taskProgress(tasks);
  if (!total) return null;
  return (
    <span className="text-[11px] tabular-nums text-muted-foreground">
      {done}/{total} ({percent} %)
    </span>
  );
}

function ProgressBar({ tasks }: { tasks: readonly ProtocolTask[] }) {
  const { total, percent } = taskProgress(tasks);
  if (!total) return null;
  return (
    <div className="mt-3 h-1.5 shrink-0 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}>
      <div className="h-full rounded-full bg-primary transition-all duration-300" style={{ width: `${percent}%` }} />
    </div>
  );
}

/** A task's box: checked or not, in read mode too (ticking a task is not editing the protocol). */
function TaskCheck({ task, onToggle }: { task: ProtocolTask; onToggle: () => void }) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={task.done}
      aria-label={task.text}
      onClick={onToggle}
      className="shrink-0 text-muted-foreground hover:text-foreground"
    >
      {task.done ? <CheckCircle2 size={14} className="text-primary" /> : <Circle size={14} />}
    </button>
  );
}

const toggle = (tasks: ProtocolTask[], id: string) => tasks.map((x) => (x.id === id ? { ...x, done: !x.done } : x));

function TodoPreview({ tasks, onChange, onViewFull }: { tasks: ProtocolTask[]; onChange: (tasks: ProtocolTask[]) => void; onViewFull: () => void }) {
  const { t } = useStudyDesigner();
  return (
    <section className={CARD} aria-label={t("sd.summary.todo")}>
      <CardTitle title={t("sd.summary.todo")} extra={<Progress tasks={tasks} />} onViewFull={onViewFull} />
      <ProgressBar tasks={tasks} />
      <div className="mt-3 min-h-0 flex-1 space-y-1 overflow-y-auto">
        {tasks.length ? (
          tasks.map((task) => (
            <div key={task.id} className="flex items-center gap-2">
              <TaskCheck task={task} onToggle={() => onChange(toggle(tasks, task.id))} />
              <span className={cn("truncate text-xs", task.done ? "text-muted-foreground line-through" : "text-foreground")}>{task.text}</span>
            </div>
          ))
        ) : (
          <p className="text-xs text-muted-foreground">{t("sd.summary.todoEmpty")}</p>
        )}
      </div>
    </section>
  );
}

function ReadmeTab({ project, onChange }: { project: StudyProtocol; onChange: (v: string) => void }) {
  const { state, t } = useStudyDesigner();
  if (!state.editMode && !project.readme?.trim()) {
    return <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">{t("sd.summary.readmeEmpty")}</p>;
  }
  return (
    <div className={cn("rounded-xl border bg-card p-5 shadow-sm", state.editMode && "flex min-h-0 flex-1 flex-col")}>
      <MarkdownEditor
        label={t("sd.summary.tabReadme")}
        hideLabel
        value={project.readme ?? ""}
        onChange={onChange}
        readOnly={!state.editMode}
        placeholder={t("sd.summary.readmePlaceholder")}
        references={project.references}
        fill={state.editMode}
      />
    </div>
  );
}

function SortableTask({
  task,
  editable,
  onToggle,
  onRename,
  onRemove,
}: {
  task: ProtocolTask;
  editable: boolean;
  onToggle: () => void;
  onRename: (text: string) => void;
  onRemove: () => void;
}) {
  const { t } = useStudyDesigner();
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: task.id, disabled: !editable });
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? 0.5 : 1 }}
      className="group flex items-center gap-2 rounded-md px-1 py-1 hover:bg-muted/50"
    >
      {editable && (
        <button type="button" aria-label={t("sd.summary.moveTask")} className="shrink-0 cursor-grab text-muted-foreground/40 hover:text-muted-foreground active:cursor-grabbing" {...attributes} {...listeners}>
          <GripVertical size={14} />
        </button>
      )}
      <TaskCheck task={task} onToggle={onToggle} />
      {editable ? (
        <input
          value={task.text}
          onChange={(e) => onRename(e.target.value)}
          aria-label={t("sd.summary.taskText")}
          className={cn("min-w-0 flex-1 rounded bg-transparent px-1 text-sm outline-none focus:bg-background focus:ring-1 focus:ring-ring", task.done && "text-muted-foreground line-through")}
        />
      ) : (
        <span className={cn("min-w-0 flex-1 text-sm", task.done ? "text-muted-foreground line-through" : "text-foreground")}>{task.text}</span>
      )}
      {editable && (
        <Button variant="ghost" size="icon-xs" aria-label={`${t("sd.summary.deleteTask")} ${task.text}`} onClick={onRemove} className="text-muted-foreground opacity-0 hover:text-destructive group-hover:opacity-100 focus-visible:opacity-100">
          <Trash2 size={14} />
        </Button>
      )}
    </li>
  );
}

function TaskList({ tasks, onChange }: { tasks: ProtocolTask[]; onChange: (tasks: ProtocolTask[]) => void }) {
  const { state, t } = useStudyDesigner();
  const editable = state.editMode;
  const [draft, setDraft] = useState("");
  const { confirmDelete, dialog } = useConfirmDelete(t);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }), useSensor(KeyboardSensor));

  const add = () => {
    const text = draft.trim();
    if (!text) return;
    onChange([...tasks, { id: generateId(), text, done: false }]);
    setDraft("");
  };
  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    const from = tasks.findIndex((x) => x.id === active.id);
    const to = tasks.findIndex((x) => x.id === over.id);
    if (from >= 0 && to >= 0) onChange(arrayMove(tasks, from, to));
  };

  return (
    <section className={CARD} aria-label={t("sd.summary.todo")}>
      <CardTitle title={t("sd.summary.todo")} extra={<Progress tasks={tasks} />} />
      <ProgressBar tasks={tasks} />
      <div className="mt-3 min-h-0 flex-1 overflow-y-auto">
        {tasks.length ? (
          <DndContext sensors={sensors} collisionDetection={closestCenter} modifiers={[restrictToVerticalAxis]} onDragEnd={onDragEnd}>
            <SortableContext items={tasks.map((x) => x.id)} strategy={verticalListSortingStrategy}>
              <ul className="space-y-0.5">
                {tasks.map((task) => (
                  <SortableTask
                    key={task.id}
                    task={task}
                    editable={editable}
                    onToggle={() => onChange(toggle(tasks, task.id))}
                    onRename={(text) => onChange(tasks.map((x) => (x.id === task.id ? { ...x, text } : x)))}
                    onRemove={() => confirmDelete(task.text, () => onChange(tasks.filter((x) => x.id !== task.id)))}
                  />
                ))}
              </ul>
            </SortableContext>
          </DndContext>
        ) : (
          <p className="text-xs text-muted-foreground">{t("sd.summary.todoEmpty")}</p>
        )}
      </div>
      {editable && (
        <div className="mt-3 flex shrink-0 items-center gap-2">
          <Input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                add();
              }
            }}
            placeholder={t("sd.summary.addTaskPlaceholder")}
            aria-label={t("sd.summary.addTaskPlaceholder")}
            data-no-enter-submit
          />
          <Button onClick={add} disabled={!draft.trim()} className="gap-1">
            <Plus size={14} />
            {t("sd.summary.addTask")}
          </Button>
        </div>
      )}
      {dialog}
    </section>
  );
}

function NotesPanel({ notes, onChange }: { notes: string; onChange: (v: string) => void }) {
  const { state, t } = useStudyDesigner();
  return (
    <section className={CARD} aria-label={t("sd.summary.notes")}>
      <CardTitle title={t("sd.summary.notes")} />
      <div className={cn("mt-3 min-h-0 flex-1 overflow-y-auto", state.editMode && "flex flex-col")}>
        {!state.editMode && !notes.trim() ? (
          <p className="text-xs text-muted-foreground">{t("sd.summary.notesEmpty")}</p>
        ) : (
          <MarkdownEditor label={t("sd.summary.notes")} hideLabel value={notes} onChange={onChange} readOnly={!state.editMode} placeholder={t("sd.summary.notesPlaceholder")} fill={state.editMode} />
        )}
      </div>
    </section>
  );
}
