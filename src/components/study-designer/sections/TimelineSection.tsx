import { useState } from "react";
import { useStudyDesigner } from "../context/StudyDesignerContext";
import { FormField, FormDate } from "../ui/FormField";
import { MarkdownEditor } from "../ui/MarkdownEditor";
import { generateId } from "@/lib/study-designer/defaults";
import type { TimelinePhase, TimelineData, ReferenceItem } from "@/lib/study-designer/types";
import { Plus, Trash2, GripVertical } from "lucide-react";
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

const PHASE_COLORS = [
  "#8b5cf6", // violet
  "#3b82f6", // blue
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
  t: (key: string) => string;
  refs: ReferenceItem[];
  onUpdate: (id: string, changes: Partial<TimelinePhase>) => void;
  onRemove: (id: string) => void;
}

function SortablePhase({ phase, readOnly, t, refs, onUpdate, onRemove }: SortablePhaseProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: phase.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  };

  return (
    <div ref={setNodeRef} style={style} className="rounded-md border border-border p-3 space-y-2">
      <div className="flex items-start gap-2">
        {!readOnly && (
          <button {...attributes} {...listeners} className="mt-5 cursor-grab text-muted-foreground hover:text-foreground active:cursor-grabbing">
            <GripVertical className="h-4 w-4" />
          </button>
        )}
        <div className="flex-1 grid grid-cols-1 sm:grid-cols-4 gap-2">
          <FormField label={t("sd.timeline.phaseName")} value={phase.name} onChange={(v) => onUpdate(phase.id, { name: v })} readOnly={readOnly} />
          <FormDate label={t("sd.timeline.phaseStart")} value={phase.startDate} onChange={(v) => onUpdate(phase.id, { startDate: v })} readOnly={readOnly} />
          <FormDate label={t("sd.timeline.phaseEnd")} value={phase.endDate} onChange={(v) => onUpdate(phase.id, { endDate: v })} readOnly={readOnly} />
          {!readOnly && (
            <div className="space-y-1">
              <label className="block text-xs font-medium text-muted-foreground">{t("sd.timeline.color")}</label>
              <div className="flex items-center gap-1.5 mt-1.5">
                {PHASE_COLORS.map((c) => (
                  <button
                    key={c}
                    onClick={() => onUpdate(phase.id, { color: c })}
                    className="h-4 w-4 rounded-full border-2 transition-all"
                    style={{
                      backgroundColor: c,
                      borderColor: phase.color === c ? c : "transparent",
                      boxShadow: phase.color === c ? `0 0 0 2px var(--color-background), 0 0 0 3px ${c}` : "none",
                    }}
                  />
                ))}
              </div>
            </div>
          )}
        </div>
        {!readOnly && (
          <button
            onClick={() => onRemove(phase.id)}
            className="mt-5 rounded p-1 text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
      <MarkdownEditor
        label={t("sd.timeline.phaseDescription")}
        value={phase.description}
        onChange={(v) => onUpdate(phase.id, { description: v })}
        readOnly={readOnly}
        references={refs}
      />
    </div>
  );
}

/* ── Gantt chart ── */

function GanttChart({ phases, projectStart, projectEnd, t }: {
  phases: TimelinePhase[];
  projectStart: string;
  projectEnd: string;
  t: (key: string) => string;
}) {
  const phasesWithDates = phases.filter((p) => p.startDate && p.endDate);
  if (phasesWithDates.length === 0) return null;

  // Determine time range
  const allDates = [
    ...(projectStart ? [projectStart] : []),
    ...(projectEnd ? [projectEnd] : []),
    ...phasesWithDates.flatMap((p) => [p.startDate, p.endDate]),
  ].map((d) => new Date(d).getTime()).filter((d) => !isNaN(d));

  if (allDates.length < 2) return null;

  const minTime = Math.min(...allDates);
  const maxTime = Math.max(...allDates);
  const totalRange = maxTime - minTime;
  if (totalRange <= 0) return null;

  const labelW = 160;
  const chartW = 500;
  const rowH = 36;
  const topPad = 8;
  const chartTop = topPad;
  const chartBottom = chartTop + phasesWithDates.length * rowH;
  const bottomLabelH = 60; // space for rotated labels below chart
  const totalH = chartBottom + bottomLabelH;

  // Generate month ticks
  const startDate = new Date(minTime);
  const endDate = new Date(maxTime);
  const ticks: { x: number; label: string }[] = [];
  const cursor = new Date(startDate.getFullYear(), startDate.getMonth(), 1);
  while (cursor <= endDate) {
    const tickTime = cursor.getTime();
    if (tickTime >= minTime && tickTime <= maxTime) {
      const x = labelW + ((tickTime - minTime) / totalRange) * chartW;
      ticks.push({ x, label: `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, "0")}` });
    }
    cursor.setMonth(cursor.getMonth() + 1);
  }

  // Show every Nth tick label to avoid overlap
  const tickStep = ticks.length > 18 ? 3 : ticks.length > 8 ? 2 : 1;

  return (
    <div className="overflow-x-auto mt-4">
      <svg width={labelW + chartW + 20} height={totalH} className="text-xs">
        {/* Tick lines */}
        {ticks.map((tick, i) => (
          <g key={i}>
            <line x1={tick.x} y1={chartTop} x2={tick.x} y2={chartBottom} stroke="currentColor" strokeWidth={0.5} className="text-border" />
          </g>
        ))}

        {/* Phase rows */}
        {phasesWithDates.map((phase, i) => {
          const y = chartTop + i * rowH;
          const pStart = new Date(phase.startDate).getTime();
          const pEnd = new Date(phase.endDate).getTime();
          const barX = labelW + ((pStart - minTime) / totalRange) * chartW;
          const barW = Math.max(((pEnd - pStart) / totalRange) * chartW, 4);

          return (
            <g key={phase.id}>
              {i % 2 === 0 && (
                <rect x={0} y={y} width={labelW + chartW + 20} height={rowH} className="fill-muted/20" />
              )}
              <text x={labelW - 10} y={y + rowH / 2 + 3} textAnchor="end" className="fill-muted-foreground text-[11px]">
                {phase.name.length > 22 ? phase.name.slice(0, 22) + "…" : (phase.name || "—")}
              </text>
              <rect x={barX} y={y + 8} width={barW} height={rowH - 18} rx={4} fill={phase.color || "#8b5cf6"} opacity={0.85} />
              {barW > 50 && (
                <text x={barX + barW / 2} y={y + rowH / 2 + 2} textAnchor="middle" className="fill-white text-[9px] font-medium">
                  {phase.name.length > 15 ? phase.name.slice(0, 15) + "…" : phase.name}
                </text>
              )}
            </g>
          );
        })}

        {/* Bottom axis line */}
        <line x1={labelW} y1={chartBottom} x2={labelW + chartW} y2={chartBottom} stroke="currentColor" strokeWidth={0.5} className="text-border" />

        {/* Rotated 45° tick labels below chart */}
        {ticks.map((tick, i) => (
          i % tickStep === 0 && (
            <g key={`label-${i}`}>
              <line x1={tick.x} y1={chartBottom} x2={tick.x} y2={chartBottom + 4} stroke="currentColor" strokeWidth={0.5} className="text-muted-foreground" />
              <text
                x={tick.x}
                y={chartBottom + 10}
                textAnchor="end"
                className="fill-muted-foreground text-[9px]"
                transform={`rotate(-45, ${tick.x}, ${chartBottom + 10})`}
              >
                {tick.label}
              </text>
            </g>
          )
        ))}
      </svg>
    </div>
  );
}

/* ── Main ── */

export default function TimelineSection() {
  const { activeProject, dispatch, state, t } = useStudyDesigner();
  if (!activeProject) return null;

  const readOnly = !state.editMode;
  const tl = activeProject.timeline;
  const phases = [...tl.phases].sort((a, b) => a.order - b.order);
  const refs = activeProject.references;

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }));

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
        startDate: new Date().toISOString().split("T")[0],
        endDate: new Date().toISOString().split("T")[0],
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
      <div>
        <h2 className="text-xl font-bold text-foreground">{t("sd.timeline.title")}</h2>
        <p className="text-sm text-muted-foreground mt-1">{t("sd.timeline.desc")}</p>
      </div>

      {/* Project duration */}
      <div className="rounded-lg border border-border bg-card p-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormDate label={t("sd.timeline.projectStart")} value={tl.projectStartDate} onChange={(v) => updateTimeline({ projectStartDate: v })} readOnly={readOnly} />
          <FormDate label={t("sd.timeline.projectEnd")} value={tl.projectEndDate} onChange={(v) => updateTimeline({ projectEndDate: v })} readOnly={readOnly} />
        </div>
      </div>

      {/* Phase title */}
      <h3 className="text-sm font-semibold text-foreground">{t("sd.timeline.phases")}</h3>

      {/* Gantt chart */}
      <div className="rounded-lg border border-border bg-card p-6">
        <GanttChart phases={phases} projectStart={tl.projectStartDate} projectEnd={tl.projectEndDate} t={t} />
        {phases.filter((p) => p.startDate && p.endDate).length === 0 && (
          <p className="text-sm text-muted-foreground italic">{t("sd.timeline.noPhases")}</p>
        )}
      </div>

      {/* Study phases */}
      <div className="rounded-lg border border-border bg-card p-6 space-y-4">
        {phases.length === 0 && (
          <p className="text-sm text-muted-foreground italic">{t("sd.timeline.noPhases")}</p>
        )}

        <DndContext sensors={sensors} collisionDetection={closestCenter} modifiers={[restrictToVerticalAxis]} onDragEnd={handleDragEnd}>
          <SortableContext items={phases.map((p) => p.id)} strategy={verticalListSortingStrategy}>
            {phases.map((phase) => (
              <SortablePhase key={phase.id} phase={phase} readOnly={readOnly} t={t} refs={refs} onUpdate={updatePhase} onRemove={removePhase} />
            ))}
          </SortableContext>
        </DndContext>

        {!readOnly && (
          <button
            onClick={addPhase}
            className="inline-flex items-center gap-1 rounded-md px-3 py-1.5 text-xs text-muted-foreground hover:text-foreground hover:bg-accent transition-colors"
          >
            <Plus className="h-3 w-3" />
            {t("sd.timeline.addPhase")}
          </button>
        )}
      </div>
    </div>
  );
}
