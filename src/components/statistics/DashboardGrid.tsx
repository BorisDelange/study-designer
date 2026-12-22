import { useMemo, type ReactNode } from "react";
import { GridLayout, useContainerWidth, type Layout } from "react-grid-layout";
import "react-grid-layout/css/styles.css";
import "react-resizable/css/styles.css";
import { GRID, placeWidgets, type Widget, type WidgetLayout } from "@/lib/study-designer/portfolio-stats";
import { cn } from "@/lib/utils";

/** A cell's height and the gap between widgets, in pixels. */
const ROW_HEIGHT = 32;
const GAP = 16;
/** Narrower than this, the widgets are one column, in their grid's reading order. */
const STACK_BELOW = 720;

/** The class of a widget's part that moves it in edit mode (its header). */
export const DRAG_HANDLE_CLASS = "sd-widget-handle";

/**
 * The dashboard's widgets on a grid of 12 columns, Linkr's: in edit mode each moves by its header
 * and is resized by its bottom right corner, and the new places are sent once the move ends; out
 * of it, the layout is fixed. A narrow window stacks them.
 */
export function DashboardGrid({ widgets, editMode, onLayout, children }: { widgets: readonly Widget[]; editMode: boolean; onLayout: (places: Record<string, WidgetLayout>) => void; children: (widget: Widget) => ReactNode }) {
  const { width, containerRef, mounted } = useContainerWidth();
  const placed = useMemo(() => placeWidgets(widgets), [widgets]);
  const layout = useMemo<Layout>(() => placed.map((w) => ({ i: w.id, ...w.layout, minW: GRID.minW, minH: GRID.minH, maxH: GRID.maxH })), [placed]);
  const send = (next: Layout) => {
    const places: Record<string, WidgetLayout> = {};
    for (const item of next) places[item.i] = { x: item.x, y: item.y, w: item.w, h: item.h };
    const moved = placed.some((w) => {
      const p = places[w.id];
      return p && (p.x !== w.layout.x || p.y !== w.layout.y || p.w !== w.layout.w || p.h !== w.layout.h);
    });
    if (moved) onLayout(places);
  };

  const stacked = mounted && width < STACK_BELOW;
  const reading = useMemo(() => [...placed].sort((a, b) => a.layout.y - b.layout.y || a.layout.x - b.layout.x), [placed]);
  return (
    <div ref={containerRef} className={cn("w-full", editMode && "rounded-lg bg-muted/40 outline-2 outline-offset-8 outline-dashed outline-border")} data-testid="stats-grid" data-edit={editMode || undefined}>
      {stacked ? (
        <div className="flex flex-col gap-4">
          {reading.map((w) => (
            <div key={w.id} className="min-h-64">
              {children(w)}
            </div>
          ))}
        </div>
      ) : (
        mounted && (
          <GridLayout
            layout={layout}
            width={width}
            gridConfig={{ cols: GRID.cols, rowHeight: ROW_HEIGHT, margin: [GAP, GAP], containerPadding: [0, 0] }}
            dragConfig={{ enabled: editMode, handle: `.${DRAG_HANDLE_CLASS}`, cancel: "button, [role=menu]" }}
            resizeConfig={{ enabled: editMode, handles: ["se"] }}
            onDragStop={(next) => send(next)}
            onResizeStop={(next) => send(next)}
            autoSize
          >
            {placed.map((w) => (
              <div key={w.id} data-widget-id={w.id}>
                {children(w)}
              </div>
            ))}
          </GridLayout>
        )
      )}
    </div>
  );
}
