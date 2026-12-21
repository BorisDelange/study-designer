import { describe, expect, it } from "vitest";
import { createDefaultSchema } from "./defaults";
import { emptyMapping, legacyMimicIv } from "./testing/legacy-mappings";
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
const linkrOmop = fromLinkrMapping(toLinkrMapping(createDefaultSchema()), "linkr", "OMOP CDM 5.4").mapping;

describe("remapEventLabels", () => {
  it("follows the table when the new schema labels it differently", () => {
    const { tree: out, changed } = remapEventLabels(tree(concept("Measurements"), concept("Drugs")), createDefaultSchema(), linkrOmop);
    expect(changed).toBe(true);
    expect(labelsOf(out)).toEqual(["Measurement", "Drug"]);
  });

  it("goes back to the default mapping's labels as well", () => {
    const { tree: out } = remapEventLabels(tree(concept("Measurement")), linkrOmop, createDefaultSchema());
    expect(labelsOf(out)).toEqual(["Measurements"]);
  });

  it("matches a table across schemas (MIMIC-IV's hosp.labevents)", () => {
    const to = emptyMapping();
    to.eventTables = { "Lab events": { ...legacyMimicIv().eventTables.Labevents, table: "hosp.labevents" } };
    expect(matchEventLabel("Labevents", legacyMimicIv(), to)).toBe("Lab events");
  });

  it("keeps a label the new schema has, or one it cannot place, and returns the same tree when nothing moves", () => {
    const original = tree(concept("Measurements"), concept("Unknown"), concept(""));
    const { tree: out, changed } = remapEventLabels(original, createDefaultSchema(), createDefaultSchema());
    expect(changed).toBe(false);
    expect(out).toBe(original);
    expect(matchEventLabel("Unknown", createDefaultSchema(), linkrOmop)).toBeUndefined();
  });

  it("finds no event table in a label an object inherits", () => {
    const to = emptyMapping();
    expect(matchEventLabel("constructor", createDefaultSchema(), to)).toBeUndefined();
    expect(matchEventLabel("toString", createDefaultSchema(), to)).toBeUndefined();
  });
});
