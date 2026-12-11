import { useState } from "react";
import { useConfirmDelete } from "../ui/useConfirmDelete";
import {
  DndContext,
  closestCenter,
  PointerSensor,
  KeyboardSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import { restrictToVerticalAxis } from "@dnd-kit/modifiers";
import {
  SortableContext,
  verticalListSortingStrategy,
  useSortable,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical, Power, Pencil, Check, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { CriterionCard } from "./CriterionCard";
import { AddCriterionMenu } from "./AddCriterionMenu";
import { OperatorSeparator } from "./OperatorSeparator";
import type {
  CriteriaGroupNode,
  CriteriaTreeNode,
  CriterionNode,
  CriterionType,
  CriteriaConfig,
} from "@/lib/study-designer/types";

interface CriteriaGroupNodeComponentProps {
  node: CriteriaGroupNode;
  depth: number;
  onUpdate: (id: string, changes: Partial<CriteriaGroupNode>) => void;
  onRemove: (id: string) => void;
  onAddNode: (parentId: string, node: CriteriaTreeNode) => void;
  onRemoveNode: (id: string) => void;
  onUpdateNode: (id: string, changes: Partial<CriteriaTreeNode>) => void;
  onMoveNode: (groupId: string, fromIdx: number, toIdx: number) => void;
  t: (key: string) => string;
  readOnly?: boolean;
}

function getDefaultConfig(type: CriterionType): CriteriaConfig {
  switch (type) {
    case "age": return { ageReference: "admission", min: undefined, max: undefined };
    case "sex": return { values: [] };
    case "death": return { isDead: true, deathReference: "visit" };
    case "period": return { startDate: undefined, endDate: undefined };
    case "duration": return { durationLevel: "visit", minDays: undefined, maxDays: undefined };
    case "care_site": return { careSiteLevel: "visit_detail", items: [] };
    case "concept": return { eventTableLabel: "", conceptIds: [], conceptNames: {} };
    case "text": return { description: "" };
  }
}

export function CriteriaGroupNodeComponent({
  node,
  depth,
  onUpdate,
  onRemove,
  onAddNode,
  onRemoveNode,
  onUpdateNode,
  onMoveNode,
  t,
  readOnly,
}: CriteriaGroupNodeComponentProps) {
  const [editingLabel, setEditingLabel] = useState(false);
  const { confirmDelete, dialog: confirmDialog } = useConfirmDelete(t);
  const [labelDraft, setLabelDraft] = useState(node.label ?? "");

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor),
  );

  const {
    attributes,
    listeners,
    setNodeRef: setSortableRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: node.id });

  const sortableStyle = {
    transform: CSS.Transform.toString(transform),
    transition,
    zIndex: isDragging ? 50 : undefined,
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const fromIdx = node.children.findIndex((c) => c.id === active.id);
    const toIdx = node.children.findIndex((c) => c.id === over.id);
    if (fromIdx === -1 || toIdx === -1) return;
    onMoveNode(node.id, fromIdx, toIdx);
  };

  const handleLabelSave = () => {
    onUpdate(node.id, { label: labelDraft.trim() || undefined });
    setEditingLabel(false);
  };

  const handleToggleChildOperator = (childId: string) => {
    const child = node.children.find((c) => c.id === childId);
    if (!child) return;
    onUpdateNode(childId, { operator: child.operator === "AND" ? "OR" : "AND" });
  };

  const handleAddCriterion = (type: CriterionType) => {
    const newNode: CriterionNode = {
      kind: "criterion",
      id: crypto.randomUUID(),
      type,
      config: getDefaultConfig(type),
      operator: "AND",
      exclude: false,
      enabled: true,
    };
    onAddNode(node.id, newNode);
  };

  const handleAddGroup = () => {
    const newGroup: CriteriaGroupNode = {
      kind: "group",
      id: crypto.randomUUID(),
      operator: "AND",
      children: [],
      exclude: false,
      enabled: true,
    };
    onAddNode(node.id, newGroup);
  };

  return (
    <div ref={setSortableRef} style={sortableStyle}>
      <div className={cn("rounded-lg border bg-muted/20", isDragging && "opacity-50", !node.enabled && "opacity-50")}>
        {/* Header */}
        <div className="flex items-center gap-1.5 px-2.5 py-1.5">
          {!readOnly && (
            <button
              type="button"
              className="cursor-grab touch-none text-muted-foreground hover:text-foreground"
              {...attributes}
              {...listeners}
            >
              <GripVertical className="h-3.5 w-3.5" />
            </button>
          )}

          <div className="flex-1 min-w-0 flex items-center gap-1">
            {editingLabel ? (
              <div className="flex items-center gap-1 flex-1">
                <input
                  value={labelDraft}
                  onChange={(e) => setLabelDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") handleLabelSave();
                    if (e.key === "Escape") setEditingLabel(false);
                  }}
                  placeholder={t("sd.criteria.groupLabel")}
                  className="h-6 flex-1 rounded-md border border-border bg-background px-2 text-xs focus:border-violet-500 focus:outline-none focus:ring-1 focus:ring-violet-500"
                  autoFocus
                />
                <button
                  type="button"
                  onClick={handleLabelSave}
                  className="h-5 w-5 flex items-center justify-center rounded hover:bg-accent"
                >
                  <Check className="h-3 w-3" />
                </button>
              </div>
            ) : (
              <>
                <span className="text-xs text-muted-foreground truncate">
                  {node.label || t("sd.criteria.groupLabel")}
                </span>
                {!readOnly && (
                  <button
                    type="button"
                    onClick={() => { setLabelDraft(node.label ?? ""); setEditingLabel(true); }}
                    className="h-5 w-5 flex items-center justify-center rounded hover:bg-accent shrink-0"
                  >
                    <Pencil className="h-2.5 w-2.5" />
                  </button>
                )}
              </>
            )}
          </div>

          {!readOnly && (
            <>
              <button
                type="button"
                onClick={() => onUpdate(node.id, { exclude: !node.exclude })}
                className={cn(
                  "rounded px-1.5 py-0.5 text-[10px] font-bold transition-colors",
                  node.exclude
                    ? "bg-red-500/10 text-red-500 dark:text-red-400"
                    : "text-muted-foreground/50 hover:text-muted-foreground",
                )}
              >
                {t("sd.criteria.operatorNot")}
              </button>

              <button
                type="button"
                onClick={() => onUpdate(node.id, { enabled: !node.enabled })}
                className="h-6 w-6 flex items-center justify-center rounded hover:bg-accent transition-colors shrink-0"
              >
                <Power className={cn("h-3 w-3", node.enabled ? "text-foreground" : "text-muted-foreground")} />
              </button>

              <button
                type="button"
                onClick={() => (node.children.length ? confirmDelete(node.label, () => onRemove(node.id)) : onRemove(node.id))}
                aria-label={t("sd.confirm.delete")}
                className="h-6 w-6 flex items-center justify-center rounded hover:bg-accent transition-colors shrink-0"
              >
                <Trash2 className="h-3 w-3" />
              </button>
            </>
          )}
        </div>

        {/* Children */}
        <div className="ml-3 border-l-2 border-muted-foreground/20 pl-3 pb-2.5 pr-2.5 space-y-0">
          {node.children.length > 0 ? (
            <DndContext
              sensors={sensors}
              collisionDetection={closestCenter}
              modifiers={[restrictToVerticalAxis]}
              onDragEnd={handleDragEnd}
            >
              <SortableContext items={node.children.map((c) => c.id)} strategy={verticalListSortingStrategy}>
                <div className="space-y-0 pt-2">
                  {node.children.map((child, index) => (
                    <div key={child.id}>
                      {index > 0 && (
                        <OperatorSeparator
                          operator={child.operator}
                          onToggle={() => handleToggleChildOperator(child.id)}
                          t={t}
                        />
                      )}
                      {child.kind === "criterion" ? (
                        <CriterionCard
                          node={child}
                          onUpdate={onUpdateNode as (id: string, changes: Partial<CriterionNode>) => void}
                          onRemove={onRemoveNode}
                          t={t}
                          readOnly={readOnly}
                        />
                      ) : (
                        <CriteriaGroupNodeComponent
                          node={child}
                          depth={depth + 1}
                          onUpdate={onUpdate}
                          onRemove={onRemoveNode}
                          onAddNode={onAddNode}
                          onRemoveNode={onRemoveNode}
                          onUpdateNode={onUpdateNode}
                          onMoveNode={onMoveNode}
                          t={t}
                          readOnly={readOnly}
                        />
                      )}
                    </div>
                  ))}
                </div>
              </SortableContext>
            </DndContext>
          ) : (
            <p className="py-3 text-center text-xs text-muted-foreground">
              {t("sd.criteria.groupEmpty")}
            </p>
          )}

          {!readOnly && (
            <div className="pt-2">
              <AddCriterionMenu
                onAddCriterion={handleAddCriterion}
                onAddGroup={handleAddGroup}
                t={t}
              />
            </div>
          )}
        </div>
      </div>
      {confirmDialog}
    </div>
  );
}
