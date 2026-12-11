import { describe, expect, it } from "vitest";
import { getPresetMapping } from "@/components/study-designer/schema/SchemaPresets";
import { fromLinkrMapping, toLinkrMapping } from "./linkr-schema";
import { matchEventLabel, remapEventLabels } from "./remap-event-labels";
import type { CriteriaGroupNode, CriterionNode } from "./types";

function concept(label: string): CriterionNode {
  return {
    kind: "criterion", id: `c-${label}`, type: "concept", operator: "AND", exclude: false, enabled: true,
    config: { eventTableLabel: label, conceptIds: ["3027018"], conceptNames: { "3027018": "Heart rate" } },
  };
}

function tree(...children: CriterionNode[]): CriteriaGroupNode {
  return { kind: "group", id: "root", operator: "AND", exclude: false, enabled: true, children: [
    { kind: "group", id: "g", operator: "AND", exclude: false, enabled: true, children },
  ] };
}

const labelsOf = (t: CriteriaGroupNode) =>
  ((t.children[0] as CriteriaGroupNode).children as CriterionNode[]).map((c) => (c.config as { eventTableLabel: string }).eventTableLabel);

/** Linkr's OMOP as it arrives here: the same tables, Linkr's labels. */
const linkrOmop = fromLinkrMapping(toLinkrMapping(getPresetMapping("omop-5.4")), "linkr", "OMOP CDM 5.4").mapping;

describe("remapEventLabels", () => {
  it("follows the table when the new schema labels it differently", () => {
    const { tree: out, changed } = remapEventLabels(tree(concept("Measurements"), concept("Drugs")), getPresetMapping("omop-5.4"), linkrOmop);
    expect(changed).toBe(true);
    expect(labelsOf(out)).toEqual(["Measurement", "Drug"]);
  });

  it("goes back to the built-in labels as well", () => {
    const { tree: out } = remapEventLabels(tree(concept("Measurement")), linkrOmop, getPresetMapping("omop-5.3"));
    expect(labelsOf(out)).toEqual(["Measurements"]);
  });

  it("matches a table across schemas (MIMIC-IV's hosp.labevents)", () => {
    const to = getPresetMapping("custom");
    to.eventTables = { "Lab events": { ...getPresetMapping("mimic-iv").eventTables.Labevents, table: "hosp.labevents" } };
    expect(matchEventLabel("Labevents", getPresetMapping("mimic-iv"), to)).toBe("Lab events");
  });

  it("keeps a label the new schema has, or one it cannot place, and returns the same tree when nothing moves", () => {
    const original = tree(concept("Measurements"), concept("Unknown"), concept(""));
    const { tree: out, changed } = remapEventLabels(original, getPresetMapping("omop-5.4"), getPresetMapping("omop-5.3"));
    expect(changed).toBe(false);
    expect(out).toBe(original);
    expect(matchEventLabel("Unknown", getPresetMapping("omop-5.4"), linkrOmop)).toBeUndefined();
  });
});
