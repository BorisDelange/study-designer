import { describe, expect, it } from "vitest";
import { getPresetMapping } from "@/components/study-designer/schema/SchemaPresets";
import { emptyContents, type ArchiveContents } from "./archive";
import {
  conflictNames,
  importedCounts,
  newTally,
  planArchiveImport,
  resolveArchiveConflict,
  tallyConflict,
  upsertContents,
} from "./archive-import";
import { newLibraryAuthor } from "./author-library";
import { createExampleProtocol } from "./example-study";
import { createSchemaPreset } from "./schema-presets";
import { newTemplate } from "./template-library";

function protocol(acronym: string) {
  const p = createExampleProtocol();
  p.generalInfo.acronym = acronym;
  return p;
}

/** The same elements as they come back from a file: new local ids (except protocols), same lineage. */
function fromFile(local: ArchiveContents): ArchiveContents {
  return {
    protocols: local.protocols.map((p) => ({ ...p, generalInfo: { ...p.generalInfo, acronym: `${p.generalInfo.acronym} v2` } })),
    authors: local.authors.map((a) => ({ ...a, id: `file-${a.id}`, institution: "From the file" })),
    templates: local.templates.map((t) => ({ ...t, id: `file-${t.id}` })),
    schemas: local.schemas.map((s) => ({ ...s, id: `file-${s.id}`, label: `${s.label} (file)` })),
  };
}

function local(): ArchiveContents {
  return {
    protocols: [protocol("IMPACT")],
    authors: [newLibraryAuthor({ firstName: "Ada", lastName: "Lovelace" })],
    templates: [newTemplate(new Uint8Array([1, 2, 3]), "CDC.docx")],
    schemas: [createSchemaPreset("Local OMOP", getPresetMapping("omop-5.4"), [])],
  };
}

describe("planArchiveImport", () => {
  it("adds what is new and queues one conflict per element already here, across kinds", () => {
    const here = local();
    const newcomer = newLibraryAuthor({ firstName: "Marie", lastName: "Curie" });
    const incoming = fromFile(here);
    incoming.authors.push(newcomer);
    const { fresh, conflicts } = planArchiveImport(here, incoming);
    expect(fresh).toEqual({ ...emptyContents(), authors: [newcomer] });
    expect(conflicts.map((c) => c.kind)).toEqual(["protocols", "authors", "templates", "schemas"]);
    expect(conflicts.map((c) => c.existing.id)).toEqual([here.protocols[0].id, here.authors[0].id, here.templates[0].id, here.schemas[0].id]);
  });

  it("names both sides of a conflict", () => {
    const here = local();
    const { conflicts } = planArchiveImport(here, fromFile(here));
    expect(conflictNames(conflicts[0], "Untitled")).toEqual({ incoming: "IMPACT v2", existing: "IMPACT" });
  });
});

describe("resolveArchiveConflict", () => {
  it("replaces under the local id", () => {
    const here = local();
    const { conflicts } = planArchiveImport(here, fromFile(here));
    const [p, a, t, s] = conflicts.map((c) => resolveArchiveConflict(c, "replace", here, "copy"));
    expect(p.protocols[0]).toMatchObject({ id: here.protocols[0].id, generalInfo: { acronym: "IMPACT v2" } });
    expect(a.authors[0]).toMatchObject({ id: here.authors[0].id, lineageId: here.authors[0].lineageId, institution: "From the file" });
    expect(t.templates[0]).toMatchObject({ id: here.templates[0].id, lineageId: here.templates[0].lineageId });
    expect(s.schemas[0]).toMatchObject({ id: here.schemas[0].id, label: "Local OMOP (file)" });
    // Written back, the local element is replaced, not duplicated.
    const after = upsertContents(here, a);
    expect(after.authors).toHaveLength(1);
    expect(after.authors[0].institution).toBe("From the file");
  });

  it("keeps both: a copy with an identity and a name of its own", () => {
    const here = local();
    const { conflicts } = planArchiveImport(here, fromFile(here));
    const [p, a, t, s] = conflicts.map((c) => resolveArchiveConflict(c, "keep-both", here, "copy"));
    expect(p.protocols[0].id).not.toBe(here.protocols[0].id);
    expect(p.protocols[0]).toMatchObject({ parentLineageId: here.protocols[0].lineageId, generalInfo: { acronym: "IMPACT v2 (copy)" } });
    expect(a.authors[0].lineageId).not.toBe(here.authors[0].lineageId);
    expect(a.authors[0].parentLineageId).toBe(here.authors[0].lineageId);
    expect(t.templates[0]).toMatchObject({ name: "CDC (copy)", parentLineageId: here.templates[0].lineageId });
    expect(s.schemas[0]).toMatchObject({ label: "Local OMOP (file) (copy)", parentLineageId: here.schemas[0].lineageId });
    expect(upsertContents(here, t).templates).toHaveLength(2);
  });
});

describe("partition of schemas", () => {
  it("recognizes a schema by lineage, else readable id, and splits a repeated one", () => {
    const here = local();
    const sameEntity = { ...createSchemaPreset("Local OMOP", getPresetMapping("omop-5.4"), []), entityId: here.schemas[0].entityId };
    const other = createSchemaPreset("MIMIC", getPresetMapping("omop-5.4"), []);
    const { fresh, conflicts } = planArchiveImport(here, { ...emptyContents(), schemas: [sameEntity, other, { ...other, id: "again" }] });
    expect(conflicts.map((c) => c.existing.id)).toEqual([here.schemas[0].id]);
    expect(fresh.schemas.map((s) => s.entityId)).toEqual(["mimic", "mimic-2"]);
    expect(fresh.schemas[1].parentLineageId).toBe(other.lineageId);
  });
});

describe("tally", () => {
  it("counts what was added, replaced, copied and left as it was", () => {
    const here = local();
    const incoming = fromFile(here);
    incoming.authors.push(newLibraryAuthor({ firstName: "Marie", lastName: "Curie" }));
    const { fresh, conflicts } = planArchiveImport(here, incoming);
    let tally = newTally(fresh, conflicts);
    expect(tally.skipped).toEqual({ protocols: 1, authors: 1, templates: 1, schemas: 1 });
    tally = tallyConflict(tally, "protocols", "replace");
    tally = tallyConflict(tally, "templates", "keep-both");
    expect(importedCounts(tally)).toEqual({ protocols: 1, authors: 1, templates: 1, schemas: 0 });
    expect(tally.skipped).toEqual({ protocols: 0, authors: 1, templates: 0, schemas: 1 });
  });
});
