import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import { restrictToVerticalAxis } from "@dnd-kit/modifiers";
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  BedDouble,
  Calendar,
  CalendarClock,
  GripVertical,
  Hospital,
  Pencil,
  Trash2,
  Type,
  User,
  type LucideIcon,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { TruncatedText } from "@/components/ui/truncated-text";
import { dataCollectionColumnLabel, isIdentifierKind } from "@/lib/study-designer/data-collection";
import type { DataCollectionColumn, DataCollectionColumnKind } from "@/lib/study-designer/types";
import { cn } from "@/lib/utils";

const KIND_ICONS: Record<DataCollectionColumnKind, LucideIcon> = {
  patient_id: User,
  visit_id: Hospital,
  visit_detail_id: BedDouble,
  date: Calendar,
  datetime: CalendarClock,
  other: Type,
};

interface DataCollectionColumnListProps {
  columns: DataCollectionColumn[];
  readOnly: boolean;
  onReorder: (columns: DataCollectionColumn[]) => void;
  onEdit: (column: DataCollectionColumn) => void;
  onDelete: (column: DataCollectionColumn) => void;
  t: (key: string) => string;
}

interface ColumnRowProps {
  column: DataCollectionColumn;
  readOnly: boolean;
  onEdit: () => void;
  onDelete: () => void;
  t: (key: string) => string;
}

function ColumnRow({ column, readOnly, onEdit, onDelete, t }: ColumnRowProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: column.id, disabled: readOnly });
  const style = { transform: CSS.Transform.toString(transform), transition };
  const label = dataCollectionColumnLabel(column, t);
  const KindIcon = KIND_ICONS[column.kind];

  return (
    <li
      ref={setNodeRef}
      style={style}
      data-testid="data-collection-column"
      className={cn(
        "flex items-center gap-2 rounded-md border border-border bg-card px-2 py-1.5",
        isDragging && "relative z-10 opacity-70 shadow-md",
      )}
    >
      {!readOnly && (
        <button
          type="button"
          {...attributes}
          {...listeners}
          aria-label={`${t("sd.dataCollection.dragColumn")} ${column.name}`}
          className="shrink-0 cursor-grab touch-none rounded text-muted-foreground/50 hover:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring active:cursor-grabbing"
        >
          <GripVertical size={14} />
        </button>
      )}
      <div className="flex min-w-0 flex-1 items-baseline gap-2">
        <TruncatedText text={label} className="min-w-0 text-sm text-foreground" />
        <span className="shrink-0 font-mono text-xs text-muted-foreground">{column.name || "—"}</span>
      </div>
      <Badge variant={isIdentifierKind(column.kind) ? "secondary" : "outline"} className="shrink-0 gap-1">
        <KindIcon size={12} />
        {t(`sd.dataCollection.kind.${column.kind}`)}
      </Badge>
      {!readOnly && (
        <div className="flex shrink-0 items-center gap-0.5">
          <Button
            variant="ghost"
            size="icon-xs"
            onClick={onEdit}
            aria-label={`${t("sd.dataCollection.editColumn")} ${column.name}`}
            className="text-muted-foreground hover:text-foreground"
          >
            <Pencil />
          </Button>
          <Button
            variant="ghost"
            size="icon-xs"
            onClick={onDelete}
            aria-label={`${t("sd.dataCollection.deleteColumn")} ${column.name}`}
            className="text-muted-foreground hover:text-destructive"
          >
            <Trash2 />
          </Button>
        </div>
      )}
    </li>
  );
}

/** The data collection's own columns, in order: dragged to reorder, edited in a dialog. */
export default function DataCollectionColumnList({ columns, readOnly, onReorder, onEdit, onDelete, t }: DataCollectionColumnListProps) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  function handleDragEnd({ active, over }: DragEndEvent) {
    if (!over || active.id === over.id) return;
    const from = columns.findIndex((c) => c.id === active.id);
    const to = columns.findIndex((c) => c.id === over.id);
    if (from < 0 || to < 0) return;
    onReorder(arrayMove(columns, from, to));
  }

  if (columns.length === 0) {
    return <p className="text-sm text-muted-foreground italic">{t("sd.dataCollection.noColumns")}</p>;
  }

  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} modifiers={[restrictToVerticalAxis]} onDragEnd={handleDragEnd}>
      <SortableContext items={columns.map((c) => c.id)} strategy={verticalListSortingStrategy}>
        <ul className="space-y-1.5">
          {columns.map((column) => (
            <ColumnRow
              key={column.id}
              column={column}
              readOnly={readOnly}
              onEdit={() => onEdit(column)}
              onDelete={() => onDelete(column)}
              t={t}
            />
          ))}
        </ul>
      </SortableContext>
    </DndContext>
  );
}
