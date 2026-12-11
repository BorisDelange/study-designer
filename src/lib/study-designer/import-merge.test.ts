import { describe, expect, it } from "vitest";
import { createDefaultProtocol } from "./defaults";
import { createExampleProtocol } from "./example-study";
import { asCopy, asReplacement, findExisting, partitionImport } from "./import-merge";
import { exportSingleProjectJson, importProjectsJson } from "./persistence";

function protocol(acronym: string) {
  const p = createDefaultProtocol();
  p.generalInfo.acronym = acronym;
  return p;
}

/** The same protocol, backed up and imported on another computer, renamed there. */
function elsewhere(p: ReturnType<typeof protocol>, acronym: string) {
  const [copy] = importProjectsJson(exportSingleProjectJson(p));
  return { ...copy, id: crypto.randomUUID(), generalInfo: { ...copy.generalInfo, acronym } };
}

describe("findExisting", () => {
  it("recognizes a protocol by its lineage, whatever its id and name became", () => {
    const local = protocol("IMPACT");
    expect(findExisting([local], elsewhere(local, "IMPACT v2"))).toBe(local);
  });

  it("does not take a different protocol with the same name for this one", () => {
    expect(findExisting([protocol("IMPACT")], protocol("IMPACT"))).toBeUndefined();
  });

  it("recognizes a backup made before lineages existed, by its id", () => {
    const local = protocol("OLD");
    const legacy = JSON.parse(exportSingleProjectJson(local));
    delete legacy.projects[0].lineageId;
    const [imported] = importProjectsJson(JSON.stringify(legacy));
    expect(findExisting([{ ...local, lineageId: local.id }], imported)).toBeDefined();
  });
});

describe("partitionImport", () => {
  it("adds new protocols directly and sets aside the ones already here", () => {
    const local = protocol("IMPACT");
    const other = protocol("SEPSIS");
    const { fresh, conflicts } = partitionImport([local], [elsewhere(local, "IMPACT"), other]);
    expect(fresh).toEqual([other]);
    expect(conflicts.map((c) => c.existing)).toEqual([local]);
  });
});

describe("asReplacement / asCopy", () => {
  const local = protocol("IMPACT");
  const incoming = elsewhere(local, "IMPACT v2");

  it("replaces under the local id, keeping the lineage", () => {
    const replaced = asReplacement(incoming, local);
    expect(replaced).toMatchObject({ id: local.id, lineageId: local.lineageId });
    expect(replaced.generalInfo.acronym).toBe("IMPACT v2");
  });

  it("keeps both: the copy is a protocol of its own, recording where it came from", () => {
    const copy = asCopy(incoming, [local], "copie");
    expect(copy.id).not.toBe(local.id);
    expect(copy.lineageId).not.toBe(local.lineageId);
    expect(copy.parentLineageId).toBe(local.lineageId);
    expect(copy.generalInfo.acronym).toBe("IMPACT v2 (copie)");
    expect(findExisting([local], copy)).toBeUndefined();
  });
});

describe("the example protocol", () => {
  it("is recognized after a reset: a new example shares the lineage of the one archived", () => {
    const archived = { ...createExampleProtocol(), updatedAt: "2026-01-01T00:00:00.000Z" };
    const fresh = createExampleProtocol();
    expect(fresh.id).not.toBe(archived.id);
    const { fresh: added, conflicts } = partitionImport([fresh], [archived]);
    expect(added).toEqual([]);
    expect(conflicts).toEqual([{ incoming: archived, existing: fresh }]);
  });
});
