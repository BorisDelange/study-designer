import { SD_TO_LINKR_EVENT_LABEL, bareTable, studyDesignerEventLabel } from "./linkr-schema";
import type { ConceptCriteriaConfig, CriteriaGroupNode, CriteriaTreeNode, SchemaMapping } from "./types";

/**
 * A concept criterion names its event table by label ("Measurements"). Two
 * schemas can label the same table differently: Study Designer's default OMOP
 * says "Measurements", Linkr's published one "Measurement". When a protocol
 * switches schema, a label the new schema lacks would otherwise make the SQL fall
 * back to its first event table, silently. This finds the label the new schema
 * gives the same table.
 */

/** The label `to` gives the table `from` calls `label`; undefined when none is found. */
export function matchEventLabel(label: string, from: SchemaMapping, to: SchemaMapping): string | undefined {
  if (!label || Object.hasOwn(to.eventTables, label)) return label;
  const table = from.eventTables[label]?.table;
  if (table) {
    const bare = bareTable(table);
    const same = Object.entries(to.eventTables).find(([, et]) => et.table && bareTable(et.table) === bare);
    if (same) return same[0];
  }
  const renamed = SD_TO_LINKR_EVENT_LABEL[label] ?? studyDesignerEventLabel(label);
  if (renamed && Object.hasOwn(to.eventTables, renamed)) return renamed;
  return undefined;
}

/**
 * The criteria tree with each concept criterion's event table renamed to the
 * label `to` uses for it. A label with no match is kept as it is. `changed` is
 * false when nothing moved (the tree is then returned as given).
 */
export function remapEventLabels(
  tree: CriteriaGroupNode,
  from: SchemaMapping,
  to: SchemaMapping,
): { tree: CriteriaGroupNode; changed: boolean } {
  let changed = false;
  const visit = (node: CriteriaTreeNode): CriteriaTreeNode => {
    if (node.kind === "group") return { ...node, children: node.children.map(visit) };
    if (node.type !== "concept") return node;
    const config = node.config as ConceptCriteriaConfig;
    const next = matchEventLabel(config.eventTableLabel, from, to);
    if (next === undefined || next === config.eventTableLabel) return node;
    changed = true;
    return { ...node, config: { ...config, eventTableLabel: next } };
  };
  const remapped = visit(tree) as CriteriaGroupNode;
  return changed ? { tree: remapped, changed } : { tree, changed };
}
