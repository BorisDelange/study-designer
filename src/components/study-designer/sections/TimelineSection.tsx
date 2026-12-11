import { useStudyDesigner } from "../context/StudyDesignerContext";
import { SectionHeader } from "../ui/SectionHeader";
import { FieldLabel, FormField } from "../ui/FormField";
import { DateStepField } from "../ui/DateStepField";
import { useConfirmDelete } from "../ui/useConfirmDelete";
import { Button } from "@/components/ui/button";
import { ColorButton } from "@/components/ui/color-button";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { todayIso } from "@/lib/study-designer/date-shift";
import { MarkdownEditor } from "../ui/MarkdownEditor";
import { generateId } from "@/lib/study-designer/defaults";
import type { TimelinePhase, TimelineData, ReferenceItem } from "@/lib/study-designer/types";
import { CalendarRange, ListOrdered, Plus, Trash2, GripVertical } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useUrlTab } from "@/hooks/use-url-tab";

const TIMELINE_TABS = ["calendar", "phases"] as const;
import {
  DndContext,
  closestCenter,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  verticalListSortingStrategy,
  useSortable,
  arrayMove,
} from "@dnd-kit/sortable";
import { restrictToVerticalAxis } from "@dnd-kit/modifiers";
import { CSS } from "@dnd-kit/utilities";
import { cn } from "@/lib/utils";
import { useState } from "react";
import { LanguageSwitch } from "../ui/LanguageSwitch";
import { asLabelLanguage, labelInLanguage, localizedLabel, withLabel, type LabelLanguage } from "@/lib/study-designer/localized-labels";

const PHASE_COLORS = [
  "#3b82f6", // blue
  "#8b5cf6", // violet
  "#06b6d4", // cyan
  "#10b981", // emerald
  "#f59e0b", // amber
  "#ef4444", // red
  "#ec4899", // pink
  "#6366f1", // indigo
];

interface SortablePhaseProps {
  phase: TimelinePhase;
  readOnly: boolean;
  locale: string;
  /** The language its name and description are written in. */
  lang: LabelLanguage;
  t: (key: string) => string;
  refs: ReferenceItem[];
  onUpdate: (id: string, changes: Partial<TimelinePhase>) => void;
  onRemove: (id: string) => void;
}

function SortablePhase({ phase, readOnly, locale, lang, t, refs, onUpdate, onRemove }: SortablePhaseProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: phase.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  };

  return (
    <div ref={setNodeRef} style={style} className="rounded-lg border border-border bg-background p-4 space-y-5">
      <div className="flex items-start gap-2">
        {!readOnly && (
          <button {...attributes} {...listeners} className="mt-[38px] cursor-grab text-muted-foreground hover:text-foreground active:cursor-grabbing">
            <GripVertical className="h-4 w-4" />
          </button>
        )}
        <div className="grid flex-1 grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)_auto]">
          <FormField label={t("sd.timeline.phaseName")} info={t("sd.timeline.phaseNameInfo")} value={labelInLanguage(phase, "name", lang)} onChange={(v) => onUpdate(phase.id, withLabel(phase, "name", lang, v))} readOnly={readOnly} placeholder={localizedLabel(phase, "name", lang) || undefined} />
          <DateStepField label={t("sd.timeline.phaseStart")} value={phase.startDate} onChange={(v) => onUpdate(phase.id, { startDate: v })} readOnly={readOnly} t={t} locale={locale} />
          <DateStepField label={t("sd.timeline.phaseEnd")} value={phase.endDate} onChange={(v) => onUpdate(phase.id, { endDate: v })} readOnly={readOnly} t={t} locale={locale} />
          {!readOnly && (
            <div className="space-y-2">
              <FieldLabel label={t("sd.timeline.color")} />
              <ColorButton
                className="size-[38px]"
                value={phase.color || PHASE_COLORS[0]}
                onChange={(c) => onUpdate(phase.id, { color: c })}
                palette={PHASE_COLORS}
                label={t("sd.timeline.color")}
                customLabel={t("sd.timeline.customColor")}
              />
            </div>
          )}
        </div>
        {!readOnly && (
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={() => onRemove(phase.id)}
            aria-label={t("sd.timeline.deletePhase")}
            title={t("sd.timeline.deletePhase")}
            className="mt-8 text-muted-foreground hover:text-destructive"
          >
            <Trash2 size={14} />
          </Button>
        )}
      </div>
      <MarkdownEditor
        label={t("sd.timeline.phaseDescription")}
        info={t("sd.timeline.phaseDescriptionInfo")}
        value={labelInLanguage(phase, "description", lang)}
        onChange={(v) => onUpdate(phase.id, withLabel(phase, "description", lang, v))}
        readOnly={readOnly}
        references={refs}
      />
    </div>
  );
}

/* ── Gantt chart ── */

const LABEL_COL = "11rem";

/**
 * The phases as bars on the study's time span, in HTML with positions in percent: it takes the
 * whole width of its card at any size. Months are drawn as faint lines with a label every few
 * months, the project's start and end as dashed lines, and today as a red line when it falls
 * inside the span.
 */
function GanttChart({ phases, projectStart, projectEnd, locale, t }: {
  phases: TimelinePhase[];
  projectStart: string;
  projectEnd: string;
  locale: string;
  t: (key: string) => string;
}) {
  const time = (iso: string) => (iso ? new Date(`${iso}T00:00:00`).getTime() : NaN);
  const phasesWithDates = phases.filter((p) => !Number.isNaN(time(p.startDate)) && !Number.isNaN(time(p.endDate)));
  if (phasesWithDates.length === 0) return null;

  const allTimes = [projectStart, projectEnd, ...phasesWithDates.flatMap((p) => [p.startDate, p.endDate])]
    .map(time)
    .filter((d) => !Number.isNaN(d));
  const minTime = Math.min(...allTimes);
  // A one-day phase still gets a visible span.
  const maxTime = Math.max(Math.max(...allTimes), minTime + 86_400_000);
  const range = maxTime - minTime;
  const pct = (ms: number) => ((ms - minTime) / range) * 100;

  // A tick on the first of each month inside the span; a label on one in every few.
  const ticks: { x: number; label: string }[] = [];
  const cursor = new Date(new Date(minTime).getFullYear(), new Date(minTime).getMonth(), 1);
  while (cursor.getTime() <= maxTime) {
    if (cursor.getTime() >= minTime) {
      ticks.push({ x: pct(cursor.getTime()), label: cursor.toLocaleDateString(locale, { month: "short", year: "2-digit" }) });
    }
    cursor.setMonth(cursor.getMonth() + 1);
  }
  const labelEvery = Math.max(1, Math.ceil(ticks.length / 12));
  const today = Date.now();
  const markers = [
    { at: time(projectStart), label: t("sd.timeline.projectStart") },
    { at: time(projectEnd), label: t("sd.timeline.projectEnd") },
  ].filter((m) => !Number.isNaN(m.at));
  const fmt = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric" });

  return (
    <TooltipProvider delayDuration={150}>
      <div className="relative" data-testid="phase-gantt">
        {/* Grid lines and markers, over the bars' column only */}
        <div className="pointer-events-none absolute inset-y-0 right-0" style={{ left: LABEL_COL }} aria-hidden>
          {ticks.map((tick, i) => (
            <span key={i} className="absolute top-0 bottom-6 border-l border-border/70" style={{ left: `${tick.x}%` }} />
          ))}
          {markers.map((m) => (
            <span key={m.label} className="absolute top-0 bottom-6 border-l-2 border-dashed border-muted-foreground/40" style={{ left: `${pct(m.at)}%` }} />
          ))}
          {today >= minTime && today <= maxTime && (
            <span className="absolute top-0 bottom-6 border-l-2 border-red-500/70" style={{ left: `${pct(today)}%` }} title={t("sd.timeline.today")} />
          )}
        </div>

        <div className="relative space-y-1">
          {phasesWithDates.map((phase, i) => {
            const start = time(phase.startDate);
            const end = time(phase.endDate);
            const left = pct(Math.min(start, end));
            const width = Math.max(Math.abs(pct(end) - pct(start)), 0.8);
            const name = localizedLabel(phase, "name", locale);
            return (
              <div key={phase.id} className={cn("grid items-center rounded-md", i % 2 === 0 && "bg-muted/40")} style={{ gridTemplateColumns: `${LABEL_COL} 1fr` }}>
                <span className="truncate px-3 py-2 text-xs font-medium text-foreground" title={name}>{name || "—"}</span>
                <div className="relative h-9">
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <span
                        tabIndex={0}
                        className="absolute top-1.5 bottom-1.5 flex items-center overflow-hidden rounded-md px-2 text-[11px] font-medium text-white shadow-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        style={{ left: `${left}%`, width: `${width}%`, backgroundColor: phase.color || PHASE_COLORS[0] }}
                      >
                        <span className="truncate">{name}</span>
                      </span>
                    </TooltipTrigger>
                    <TooltipContent side="top">
                      <p className="font-medium">{name || "—"}</p>
                      <p className="opacity-80">{fmt(phase.startDate)} → {fmt(phase.endDate)}</p>
                    </TooltipContent>
                  </Tooltip>
                </div>
              </div>
            );
          })}
        </div>

        {/* Month labels */}
        <div className="relative mt-1 h-5 text-[10px] text-muted-foreground" style={{ marginLeft: LABEL_COL }}>
          {ticks.map((tick, i) =>
            i % labelEvery === 0 ? (
              <span key={i} className="absolute -translate-x-1/2 whitespace-nowrap" style={{ left: `${tick.x}%` }}>
                {tick.label}
              </span>
            ) : null,
          )}
        </div>
      </div>
    </TooltipProvider>
  );
}

/* ── Main ── */

export default function TimelineSection({ locale }: { locale: string }) {
  const { activeProject, dispatch, state, t } = useStudyDesigner();
  const { confirmDelete, dialog: confirmDialog } = useConfirmDelete(t);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }));
  const [tab, setTab] = useUrlTab({ key: `timeline:${activeProject?.id}`, tabs: TIMELINE_TABS, defaultTab: "calendar" });
  // The language the phases' names and descriptions are read and written in.
  const [lang, setLang] = useState<LabelLanguage>(() => asLabelLanguage(locale));
  if (!activeProject) return null;

  const readOnly = !state.editMode;
  const tl = activeProject.timeline;
  const phases = [...tl.phases].sort((a, b) => a.order - b.order);
  const refs = activeProject.references;

  function updateTimeline(changes: Partial<TimelineData>) {
    dispatch({
      type: "UPDATE_SECTION",
      projectId: activeProject!.id,
      section: "timeline",
      data: { ...tl, ...changes },
    });
  }

  function updatePhases(newPhases: TimelinePhase[]) {
    updateTimeline({ phases: newPhases });
  }

  function addPhase() {
    updatePhases([
      ...tl.phases,
      {
        id: generateId(),
        name: "",
        startDate: todayIso(),
        endDate: todayIso(),
        description: "",
        color: PHASE_COLORS[tl.phases.length % PHASE_COLORS.length],
        order: phases.length,
      },
    ]);
  }

  function updatePhase(id: string, changes: Partial<TimelinePhase>) {
    updatePhases(tl.phases.map((p) => (p.id === id ? { ...p, ...changes } : p)));
  }

  function removePhase(id: string) {
    updatePhases(tl.phases.filter((p) => p.id !== id).map((p, i) => ({ ...p, order: i })));
  }

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIndex = phases.findIndex((p) => p.id === active.id);
    const newIndex = phases.findIndex((p) => p.id === over.id);
    const reordered = arrayMove(phases, oldIndex, newIndex).map((p, i) => ({ ...p, order: i }));
    updatePhases(reordered);
  }

  return (
    <div className="space-y-6">
      <SectionHeader title={t("sd.timeline.title")} description={t("sd.timeline.desc")} />

      {/* The calendar (the project's dates, the chart) and the phases' details in two tabs. */}
      <Tabs value={tab} onValueChange={(v) => setTab(v as (typeof TIMELINE_TABS)[number])}>
        <TabsList>
          <TabsTrigger value="calendar" className="gap-1.5 px-3">
            <CalendarRange size={14} />
            {t("sd.timeline.tabCalendar")}
          </TabsTrigger>
          <TabsTrigger value="phases" className="gap-1.5 px-3">
            <ListOrdered size={14} />
            {t("sd.timeline.phases")}
            {phases.length > 0 && <Badge variant="secondary" className="px-1.5">{phases.length}</Badge>}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="calendar" className="space-y-6">
          <div className="rounded-lg border border-border bg-card p-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <DateStepField label={t("sd.timeline.projectStart")} info={t("sd.timeline.projectStartInfo")} value={tl.projectStartDate} onChange={(v) => updateTimeline({ projectStartDate: v })} readOnly={readOnly} t={t} locale={locale} />
              <DateStepField label={t("sd.timeline.projectEnd")} info={t("sd.timeline.projectEndInfo")} value={tl.projectEndDate} onChange={(v) => updateTimeline({ projectEndDate: v })} readOnly={readOnly} t={t} locale={locale} />
            </div>
          </div>

          {/* Gantt chart, once a phase has its dates */}
          {phases.some((p) => p.startDate && p.endDate) && (
            <div className="rounded-lg border border-border bg-card p-6">
              <GanttChart phases={phases} projectStart={tl.projectStartDate} projectEnd={tl.projectEndDate} locale={locale} t={t} />
            </div>
          )}
        </TabsContent>

        <TabsContent value="phases" className="space-y-4">
          {/* The labels' language at the left, the add button at the right, above the list. */}
          {(phases.length > 0 || !readOnly) && (
            <div className="flex flex-wrap items-center justify-end gap-2">
              {phases.length > 0 && (
                <LanguageSwitch
                  className="mr-auto"
                  value={lang}
                  onChange={setLang}
                  missing={(l) => phases.some((p) => !labelInLanguage(p, "name", l).trim())}
                  t={t}
                />
              )}
              {!readOnly && (
                <Button size="sm" className="gap-1 text-xs" onClick={addPhase}>
                  <Plus size={14} />
                  {t("sd.timeline.addPhase")}
                </Button>
              )}
            </div>
          )}
          <div className="rounded-lg border border-border bg-card p-6 space-y-4">
            {phases.length === 0 && (
              <p className="text-sm text-muted-foreground italic">{t("sd.timeline.noPhases")}</p>
            )}

            <DndContext sensors={sensors} collisionDetection={closestCenter} modifiers={[restrictToVerticalAxis]} onDragEnd={handleDragEnd}>
              <SortableContext items={phases.map((p) => p.id)} strategy={verticalListSortingStrategy}>
                {phases.map((phase) => (
                  <SortablePhase
                    key={phase.id}
                    phase={phase}
                    readOnly={readOnly}
                    locale={locale}
                    lang={lang}
                    t={t}
                    refs={refs}
                    onUpdate={updatePhase}
                    onRemove={(id) => confirmDelete(localizedLabel(phase, "name", lang), () => removePhase(id))}
                  />
                ))}
              </SortableContext>
            </DndContext>
          </div>
        </TabsContent>
      </Tabs>
      {confirmDialog}
    </div>
  );
}
