import { useCallback, type ReactNode } from "react";
import { arrayMove } from "@dnd-kit/sortable";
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
import { SortableContext, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CriteriaGroupNodeComponent } from "./CriteriaGroupNodeComponent";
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
import { randomUUID } from "@/lib/random-uuid";

interface CriteriaPanelProps {
  tree: CriteriaGroupNode;
  onChange: (tree: CriteriaGroupNode) => void;
  t: (key: string) => string;
  readOnly?: boolean;
  /** Shown at the left of the add button's row (the section's statistical unit). */
  toolbarStart?: ReactNode;
}

// --- Immutable tree helpers ---

function addNode(tree: CriteriaGroupNode, parentId: string, node: CriteriaTreeNode): CriteriaGroupNode {
  if (tree.id === parentId) return { ...tree, children: [...tree.children, node] };
  return {
    ...tree,
    children: tree.children.map((child) =>
      child.kind === "group" ? addNode(child, parentId, node) : child,
    ),
  };
}

function removeNode(tree: CriteriaGroupNode, nodeId: string): CriteriaGroupNode {
  return {
    ...tree,
    children: tree.children
      .filter((child) => child.id !== nodeId)
      .map((child) => (child.kind === "group" ? removeNode(child, nodeId) : child)),
  };
}

function updateNode(tree: CriteriaGroupNode, nodeId: string, changes: Partial<CriteriaTreeNode>): CriteriaGroupNode {
  if (tree.id === nodeId) return { ...tree, ...changes } as CriteriaGroupNode;
  return {
    ...tree,
    children: tree.children.map((child) => {
      if (child.id === nodeId) return { ...child, ...changes } as CriteriaTreeNode;
      if (child.kind === "group") return updateNode(child, nodeId, changes);
      return child;
    }),
  };
}

function moveNode(tree: CriteriaGroupNode, groupId: string, fromIndex: number, toIndex: number): CriteriaGroupNode {
  if (tree.id === groupId) return { ...tree, children: arrayMove(tree.children, fromIndex, toIndex) };
  return {
    ...tree,
    children: tree.children.map((child) =>
      child.kind === "group" ? moveNode(child, groupId, fromIndex, toIndex) : child,
    ),
  };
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

export default function CriteriaPanel({ tree, onChange, t, readOnly, toolbarStart }: CriteriaPanelProps) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor),
  );

  const handleAddNode = useCallback(
    (parentId: string, node: CriteriaTreeNode) => onChange(addNode(tree, parentId, node)),
    [tree, onChange],
  );

  const handleRemoveNode = useCallback(
    (nodeId: string) => onChange(removeNode(tree, nodeId)),
    [tree, onChange],
  );

  const handleUpdateNode = useCallback(
    (nodeId: string, changes: Partial<CriteriaTreeNode>) => onChange(updateNode(tree, nodeId, changes)),
    [tree, onChange],
  );

  const handleUpdateGroup = useCallback(
    (nodeId: string, changes: Partial<CriteriaGroupNode>) => onChange(updateNode(tree, nodeId, changes) as CriteriaGroupNode),
    [tree, onChange],
  );

  const handleMoveNode = useCallback(
    (groupId: string, fromIdx: number, toIdx: number) => onChange(moveNode(tree, groupId, fromIdx, toIdx)),
    [tree, onChange],
  );

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const fromIdx = tree.children.findIndex((c) => c.id === active.id);
    const toIdx = tree.children.findIndex((c) => c.id === over.id);
    if (fromIdx === -1 || toIdx === -1) return;
    handleMoveNode(tree.id, fromIdx, toIdx);
  };

  const handleToggleOperator = (nodeId: string) => {
    const node = tree.children.find((c) => c.id === nodeId);
    if (!node) return;
    handleUpdateNode(nodeId, { operator: node.operator === "AND" ? "OR" : "AND" });
  };

  const handleAddCriterion = (type: CriterionType) => {
    const newNode: CriterionNode = {
      kind: "criterion",
      id: randomUUID(),
      type,
      config: getDefaultConfig(type),
      operator: "AND",
      exclude: false,
      enabled: true,
    };
    handleAddNode(tree.id, newNode);
  };

  const handleAddGroup = () => {
    const newGroup: CriteriaGroupNode = {
      kind: "group",
      id: randomUUID(),
      operator: "AND",
      children: [],
      exclude: false,
      enabled: true,
    };
    handleAddNode(tree.id, newGroup);
  };

  return (
    <div className="space-y-0">
      {/* The main add button sits above the list, where it is seen without scrolling,
          at the right of the row; what the section puts in `toolbarStart` is at its left. */}
      {(!readOnly || toolbarStart) && (
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3 pb-3">
          {toolbarStart}
          {!readOnly && (
            <div className="ml-auto">
              <AddCriterionMenu onAddCriterion={handleAddCriterion} onAddGroup={handleAddGroup} t={t} variant="primary" />
            </div>
          )}
        </div>
      )}
      {tree.children.length > 0 ? (
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          modifiers={[restrictToVerticalAxis]}
          onDragEnd={handleDragEnd}
        >
          <SortableContext items={tree.children.map((c) => c.id)} strategy={verticalListSortingStrategy}>
            {tree.children.map((child, index) => (
              <div key={child.id}>
                {index > 0 && !readOnly && (
                  <OperatorSeparator
                    operator={child.operator}
                    onToggle={() => handleToggleOperator(child.id)}
                    t={t}
                  />
                )}
                {index > 0 && readOnly && (
                  <div className="flex items-center justify-center py-1">
                    <span className="text-[10px] font-bold uppercase text-muted-foreground">{child.operator === "AND" ? t("sd.criteria.operatorAnd") : t("sd.criteria.operatorOr")}</span>
                  </div>
                )}
                {child.kind === "criterion" ? (
                  <CriterionCard
                    node={child}
                    onUpdate={handleUpdateNode as (id: string, changes: Partial<CriterionNode>) => void}
                    onRemove={handleRemoveNode}
                    t={t}
                    readOnly={readOnly}
                  />
                ) : (
                  <CriteriaGroupNodeComponent
                    node={child}
                    depth={1}
                    onUpdate={handleUpdateGroup}
                    onRemove={handleRemoveNode}
                    onAddNode={handleAddNode}
                    onRemoveNode={handleRemoveNode}
                    onUpdateNode={handleUpdateNode}
                    onMoveNode={handleMoveNode}
                    t={t}
                    readOnly={readOnly}
                  />
                )}
              </div>
            ))}
          </SortableContext>
        </DndContext>
      ) : (
        <p className="py-8 text-center text-xs text-muted-foreground">
          {t("sd.criteria.groupEmpty")}
        </p>
      )}

    </div>
  );
}
