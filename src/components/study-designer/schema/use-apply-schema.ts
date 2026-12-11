import { useCallback } from "react";
import { useStudyDesigner } from "../context/StudyDesignerContext";
import { remapEventLabels } from "@/lib/study-designer/remap-event-labels";
import type { SchemaMapping } from "@/lib/study-designer/types";

/**
 * Gives the active protocol another schema. Concept criteria follow: one naming an
 * event table by a label the new schema gives another name is renamed to it, so
 * the cohort keeps reading the same table (see `remapEventLabels`).
 */
export function useApplySchema(): (next: SchemaMapping) => void {
  const { activeProject, dispatch } = useStudyDesigner();
  return useCallback(
    (next: SchemaMapping) => {
      if (!activeProject) return;
      const { tree, changed } = remapEventLabels(activeProject.criteria, activeProject.schema, next);
      dispatch({ type: "UPDATE_SECTION", projectId: activeProject.id, section: "schema", data: next });
      if (changed) dispatch({ type: "UPDATE_SECTION", projectId: activeProject.id, section: "criteria", data: tree });
    },
    [activeProject, dispatch],
  );
}
