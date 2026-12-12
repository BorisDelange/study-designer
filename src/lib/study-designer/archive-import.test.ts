import { describe, expect, it } from "vitest";
import { archivedTemplate } from "./archive";
import { newLibraryTemplate } from "./protocol-template-library";
import { DEFAULT_TEMPLATE } from "./protocol-template";
import { newBadgeCategory } from "./badge-categories";
import { createDefaultSchema } from "./defaults";
import { emptyContents, type ArchiveContents } from "./archive";
import {
  conflictNames,
  importedCounts,
  newTally,
  planArchiveImport,
  resolveArchiveConflict,
  tallyConflict,
  upsertContents,
  conflictKey,
  resolveImport,
} from "./archive-import";
import { newLibraryAuthor } from "./author-library";
import { createExampleProtocol } from "./example-study";
import { createSchemaPreset } from "./schema-presets";
import { newOrganization } from "./organization-library";
import { newCostTable } from "./cost-references";
import { archivedCostTable } from "./archive";

function protocol(acronym: string) {
  const p = createExampleProtocol();
  p.generalInfo.acronym = acronym;
  return p;
}

/** The same elements as they come back from a file: new local ids (except protocols), same lineage. */
function fromFile(local: ArchiveContents): ArchiveContents {
  return {
    protocols: local.protocols.map((p) => ({ ...p, generalInfo: { ...p.generalInfo, acronym: `${p.generalInfo.acronym} v2` } })),
    authors: local.authors.map((a) => ({ ...a, id: `file-${a.id}`, phone: "From the file" })),
    organizations: local.organizations.map((o) => ({ ...o, id: `file-${o.id}`, location: "From the file" })),
    templates: local.templates.map((t) => ({ ...t, id: `file-${t.id}`, template: { ...t.template, id: `file-${t.id}` } })),
    schemas: local.schemas.map((s) => ({ ...s, id: `file-${s.id}`, label: `${s.label} (file)` })),
    costReferences: local.costReferences.map((c) => ({ ...c, id: `file-${c.id}`, table: { ...c.table, id: `file-${c.id}`, currency: "USD" as const } })),
    badgeCategories: local.badgeCategories.map((c) => ({ ...c, color: "red" as const })),
  };
}

function local(): ArchiveContents {
  return {
    protocols: [protocol("IMPACT")],
    authors: [newLibraryAuthor({ firstName: "Ada", lastName: "Lovelace" })],
    organizations: [newOrganization({ name: { fr: "CHU de Rennes" }, type: "hospital" })],
    templates: [archivedTemplate(newLibraryTemplate(DEFAULT_TEMPLATE, { fr: "CDC", en: "CDC" }))],
    schemas: [createSchemaPreset("Local OMOP", createDefaultSchema(), [])],
    costReferences: [archivedCostTable(newCostTable("rate", { fr: "Frais" }, "EUR"))],
    badgeCategories: [newBadgeCategory("cat-phase", { fr: "Phase", en: "Phase" }, "blue")],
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
    expect(conflicts.map((c) => c.kind)).toEqual(["protocols", "authors", "organizations", "templates", "schemas", "costReferences", "badgeCategories"]);
    expect(conflicts.map((c) => c.existing.id)).toEqual([here.protocols[0].id, here.authors[0].id, here.organizations[0].id, here.templates[0].id, here.schemas[0].id, here.costReferences[0].id, "cat-phase"]);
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
    const [p, a, o, t, s, c, b] = conflicts.map((x) => resolveArchiveConflict(x, "replace", here, "copy"));
    expect(p.protocols[0]).toMatchObject({ id: here.protocols[0].id, generalInfo: { acronym: "IMPACT v2" } });
    expect(a.authors[0]).toMatchObject({ id: here.authors[0].id, lineageId: here.authors[0].lineageId, phone: "From the file" });
    expect(o.organizations[0]).toMatchObject({ id: here.organizations[0].id, lineageId: here.organizations[0].lineageId, location: "From the file" });
    expect(t.templates[0]).toMatchObject({ id: here.templates[0].id, template: { id: here.templates[0].id, lineageId: here.templates[0].template.lineageId } });
    expect(s.schemas[0]).toMatchObject({ id: here.schemas[0].id, label: "Local OMOP (file)" });
    expect(c.costReferences[0]).toMatchObject({ id: here.costReferences[0].id, table: { id: here.costReferences[0].id, currency: "USD" } });
    expect(b.badgeCategories[0]).toMatchObject({ id: "cat-phase", color: "red" });
    // Written back, the local element is replaced, not duplicated.
    const after = upsertContents(here, a);
    expect(after.authors).toHaveLength(1);
    expect(after.authors[0].phone).toBe("From the file");
  });

  it("keeps both: a copy with an identity and a name of its own", () => {
    const here = local();
    const { conflicts } = planArchiveImport(here, fromFile(here));
    const [p, a, o, t, s, c, b] = conflicts.map((x) => resolveArchiveConflict(x, "keep-both", here, "copy"));
    expect(p.protocols[0].id).not.toBe(here.protocols[0].id);
    expect(p.protocols[0]).toMatchObject({ parentLineageId: here.protocols[0].lineageId, generalInfo: { acronym: "IMPACT v2 (copy)" } });
    expect(a.authors[0].lineageId).not.toBe(here.authors[0].lineageId);
    expect(a.authors[0].parentLineageId).toBe(here.authors[0].lineageId);
    expect(o.organizations[0].parentLineageId).toBe(here.organizations[0].lineageId);
    expect(t.templates[0].template).toMatchObject({ name: { fr: "CDC (copy)", en: "CDC (copy)" }, parentLineageId: here.templates[0].template.lineageId });
    expect(s.schemas[0]).toMatchObject({ label: "Local OMOP (file) (copy)", parentLineageId: here.schemas[0].lineageId });
    expect(c.costReferences[0].table).toMatchObject({ name: { fr: "Frais (copy)" }, parentLineageId: here.costReferences[0].table.lineageId });
    expect(upsertContents(here, t).templates).toHaveLength(2);
    expect(b.badgeCategories[0].id).not.toBe("cat-phase");
    expect(b.badgeCategories[0].name).toEqual({ fr: "Phase (copy)", en: "Phase (copy)" });
    expect(upsertContents(here, b).badgeCategories).toHaveLength(2);
  });
});

describe("partition of schemas", () => {
  it("recognizes a schema by lineage, else readable id, and splits a repeated one", () => {
    const here = local();
    const sameEntity = { ...createSchemaPreset("Local OMOP", createDefaultSchema(), []), entityId: here.schemas[0].entityId };
    const other = createSchemaPreset("MIMIC", createDefaultSchema(), []);
    const { fresh, conflicts } = planArchiveImport(here, { ...emptyContents(), schemas: [sameEntity, other, { ...other, id: "again" }] });
    expect(conflicts.map((c) => c.existing.id)).toEqual([here.schemas[0].id]);
    expect(fresh.schemas.map((s) => s.entityId)).toEqual(["mimic", "mimic-2"]);
    expect(fresh.schemas[1].parentLineageId).toBe(other.lineageId);
  });
});

describe("partition of badge categories", () => {
  it("finds one already here by its id, or by a name it shares in either language", () => {
    const here = local();
    const sameName = newBadgeCategory("other-id", { fr: "", en: "phase" }, "green");
    const fresh = newBadgeCategory("cat-site", { fr: "Centre", en: "Site" }, "amber");
    const { fresh: added, conflicts } = planArchiveImport(here, { ...emptyContents(), badgeCategories: [sameName, fresh] });
    expect(conflicts).toEqual([{ kind: "badgeCategories", incoming: sameName, existing: here.badgeCategories[0] }]);
    expect(added.badgeCategories).toEqual([fresh]);
  });
});

describe("resolveImport", () => {
  it("writes the new elements and each conflict as chosen; one with no choice is left as it is", () => {
    const here = local();
    const incoming = fromFile(here);
    incoming.authors.push(newLibraryAuthor({ firstName: "Marie", lastName: "Curie" }));
    const { conflicts } = planArchiveImport(here, incoming);
    const key = (kind: string) => conflictKey(conflicts.find((c) => c.kind === kind)!);
    const { changes, tally } = resolveImport(
      here,
      incoming,
      { [key("protocols")]: "replace", [key("templates")]: "keep-both", [key("schemas")]: "skip" },
      () => "copy",
    );
    expect(changes.protocols).toEqual([expect.objectContaining({ id: here.protocols[0].id })]);
    expect(changes.templates.map((x) => x.template.name.en)).toEqual(["CDC (copy)"]);
    expect(changes.authors.map((a) => a.lastName)).toEqual(["Curie"]);
    expect(changes.schemas).toEqual([]);
    expect(changes.badgeCategories).toEqual([]);
    expect(importedCounts(tally)).toEqual({ protocols: 1, authors: 1, organizations: 0, templates: 1, schemas: 0, costReferences: 0, badgeCategories: 0 });
    expect(tally.skipped).toEqual({ protocols: 0, authors: 1, organizations: 1, templates: 0, schemas: 1, costReferences: 1, badgeCategories: 1 });
  });
});

describe("tally", () => {
  it("counts what was added, replaced, copied and left as it was", () => {
    const here = local();
    const incoming = fromFile(here);
    incoming.authors.push(newLibraryAuthor({ firstName: "Marie", lastName: "Curie" }));
    const { fresh, conflicts } = planArchiveImport(here, incoming);
    let tally = newTally(fresh, conflicts);
    expect(tally.skipped).toEqual({ protocols: 1, authors: 1, organizations: 1, templates: 1, schemas: 1, costReferences: 1, badgeCategories: 1 });
    tally = tallyConflict(tally, "protocols", "replace");
    tally = tallyConflict(tally, "templates", "keep-both");
    expect(importedCounts(tally)).toEqual({ protocols: 1, authors: 1, organizations: 0, templates: 1, schemas: 0, costReferences: 0, badgeCategories: 0 });
    expect(tally.skipped).toEqual({ protocols: 0, authors: 1, organizations: 1, templates: 0, schemas: 1, costReferences: 1, badgeCategories: 1 });
  });
});
