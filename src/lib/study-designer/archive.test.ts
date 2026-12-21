import JSZip from "jszip";
import { Document, Packer, Paragraph, TextRun } from "docx";
import { describe, expect, it } from "vitest";
import { newBadgeCategory } from "./badge-categories";
import { createDefaultSchema } from "./defaults";
import {
  ARCHIVE_FORMAT,
  ARCHIVE_MANIFEST,
  ARCHIVE_VERSION,
  ArchiveError,
  archiveFileName,
  archiveItemName,
  buildArchive,
  countContents,
  emptyContents,
  selectAll,
  selectContents,
  archivedTemplate,
  archivedCostTable,
  type ArchiveContents,
} from "./archive";
import { parseArchiveManifest, readImportFile } from "./archive-read";
import { exportAuthorLibrary, newLibraryAuthor, parseAuthorLibraryFile } from "./author-library";
import { createExampleProtocol } from "./example-study";
import { buildLinkrPresetZip, parseLinkrPresetFiles } from "./linkr-preset-io";
import { exportProjectsJson, importProjectsJson } from "./persistence";
import { buildProtocolBackup } from "./protocol-backup";
import legacyStudyFile from "./testing/legacy-study-file.json";
import { createSchemaPreset } from "./schema-presets";
import { newTemplate, packTemplateLibrary } from "./template-library";
import { newLibraryTemplate, packTemplate, unpackTemplates, wordTemplatesAsTemplate } from "./protocol-template-library";
import { DEFAULT_TEMPLATE } from "./protocol-template";
import { newOrganization } from "./organization-library";
import { newCostTable } from "./cost-references";

const NOW = new Date("2026-12-11T10:00:00.000Z");

async function docx(text: string): Promise<ArrayBuffer> {
  const doc = new Document({ sections: [{ children: [new Paragraph({ children: [new TextRun(text)] })] }] });
  return Packer.toArrayBuffer(doc);
}

function protocol(acronym: string) {
  const p = createExampleProtocol();
  p.generalInfo.acronym = acronym;
  return p;
}

/** The Word files of the sample's template, by export id. */
let sampleFiles = new Map<string, ArrayBuffer>();

async function sample(): Promise<ArchiveContents> {
  const word = newTemplate(await docx("Protocole [[acronym]]"), "CDC Rennes.docx", { description: "Pour le CDC", now: NOW });
  sampleFiles = new Map([[word.id, word.data]]);
  return {
    protocols: [protocol("IMPACT"), protocol("Étude B")],
    authors: [
      newLibraryAuthor({ firstName: "Ada", lastName: "Lovelace", affiliations: [{ id: "f1", text: "Inserm" }] }, { now: NOW }),
      newLibraryAuthor({ firstName: "Marie", lastName: "Curie" }, { now: NOW }),
    ],
    organizations: [newOrganization({ name: { fr: "CHU de Rennes", en: "Rennes University Hospital" }, type: "hospital", location: "Rennes" }, { now: NOW })],
    templates: [archivedTemplate(wordTemplatesAsTemplate([word], { fr: "CDC Rennes", en: "CDC Rennes" }, NOW)!)],
    schemas: [createSchemaPreset("Local OMOP", createDefaultSchema(), [], "Our warehouse")],
    costReferences: [archivedCostTable(newCostTable({ fr: "Plateformes", en: "Platforms" }, "EUR", { now: NOW }))],
    badgeCategories: [newBadgeCategory("cat-specialty", { fr: "Spécialité", en: "Specialty" }, "violet")],
  };
}

const read = (data: ArrayBuffer, name = "file.zip") => readImportFile({ name, data }, { lang: "en", now: NOW });
const text = (s: string) => new TextEncoder().encode(s).buffer as ArrayBuffer;

describe("archive: writing and reading back", () => {
  it("names the archive by date", () => {
    expect(archiveFileName(NOW)).toBe("study-designer-archive-2026-12-11.zip");
  });

  it("writes a manifest and one folder per kind", async () => {
    const contents = await sample();
    const zip = await JSZip.loadAsync(await buildArchive(contents, { now: NOW, appVersion: "9.9.9", templateFiles: sampleFiles }));
    const [wordId] = sampleFiles.keys();
    const manifest = JSON.parse(await zip.file(ARCHIVE_MANIFEST)!.async("string"));
    expect(manifest).toMatchObject({ format: ARCHIVE_FORMAT, version: ARCHIVE_VERSION, createdAt: NOW.toISOString(), appVersion: "9.9.9" });
    expect(manifest.contents.protocols).toEqual([
      { name: "IMPACT", lineageId: contents.protocols[0].lineageId, path: "protocols/impact/protocol.json" },
      { name: "Étude B", lineageId: contents.protocols[1].lineageId, path: "protocols/etude-b/protocol.json" },
    ]);
    expect(manifest.contents.authors.map((e: { path: string }) => e.path)).toEqual(["authors/ada-lovelace.json", "authors/marie-curie.json"]);
    expect(manifest.contents.organizations).toEqual([{ name: "CHU de Rennes", lineageId: contents.organizations[0].lineageId, path: "organizations/chu-de-rennes.json" }]);
    expect(manifest.contents.templates).toEqual([{ name: "CDC Rennes", lineageId: contents.templates[0].template.lineageId, path: "templates/cdc-rennes/" }]);
    expect(manifest.contents.schemas).toEqual([{ name: "Local OMOP", lineageId: contents.schemas[0].lineageId, path: "schemas/local-omop/" }]);
    expect(manifest.contents.badgeCategories).toEqual([{ name: "Spécialité · Specialty", lineageId: "cat-specialty", path: "settings/badge-categories.json" }]);
    expect(Object.keys(zip.files).filter((f) => !zip.files[f].dir).sort()).toEqual([
      "authors/ada-lovelace.json",
      "authors/marie-curie.json",
      "cost-references/platforms/cost-table.json",
      "cost-references/platforms/entity.json",
      "manifest.json",
      "organizations/chu-de-rennes.json",
      "protocols/etude-b/README.fr.md",
      "protocols/etude-b/README.md",
      "protocols/etude-b/protocol.json",
      "protocols/impact/README.fr.md",
      "protocols/impact/README.md",
      "protocols/impact/protocol.json",
      "schemas/local-omop/entity.json",
      "schemas/local-omop/mapping.json",
      "settings/badge-categories.json",
      "templates/cdc-rennes/entity.json",
      `templates/cdc-rennes/exports/${wordId}.docx`,
      "templates/cdc-rennes/template.json",
    ].sort());
  });

  it("reads back every element with its identity", async () => {
    const contents = await sample();
    const imported = await read(await buildArchive(contents, { now: NOW, templateFiles: sampleFiles }));
    expect(imported.source).toBe("archive");
    expect(imported.problems).toEqual([]);
    expect(imported.createdAt).toBe(NOW.toISOString());
    expect(countContents(imported.contents)).toEqual({ protocols: 2, authors: 2, organizations: 1, templates: 1, schemas: 1, costReferences: 1, badgeCategories: 1 });
    expect(imported.contents.badgeCategories).toEqual(contents.badgeCategories);
    expect(imported.contents.protocols.map((p) => [p.id, p.lineageId, p.generalInfo.acronym])).toEqual(
      contents.protocols.map((p) => [p.id, p.lineageId, p.generalInfo.acronym]),
    );
    expect(imported.contents.protocols[0].criteria).toEqual(contents.protocols[0].criteria);
    expect(imported.contents.authors.map((a) => [a.lineageId, a.firstName, a.affiliations])).toEqual(
      contents.authors.map((a) => [a.lineageId, a.firstName, a.affiliations]),
    );
    const [tpl] = imported.contents.templates;
    expect(tpl.template).toMatchObject({ lineageId: contents.templates[0].template.lineageId, name: { fr: "CDC Rennes" } });
    const [wordId, bytes] = [...sampleFiles][0];
    expect(tpl.template.exports?.find((e) => e.id === wordId)).toMatchObject({ format: "docx", fileName: "CDC Rennes.docx", description: { fr: "Pour le CDC" } });
    expect(new Uint8Array(imported.templateFiles.get(wordId)!)).toEqual(new Uint8Array(bytes));
    const [schema] = imported.contents.schemas;
    expect(schema).toMatchObject({ lineageId: contents.schemas[0].lineageId, entityId: "local-omop", label: "Local OMOP", description: "Our warehouse" });
    expect(schema.mapping.patientTable).toEqual(contents.schemas[0].mapping.patientTable);
  });

  it("keeps each element in the file its own page reads", async () => {
    const contents = await sample();
    const data = await buildArchive(contents, { now: NOW, templateFiles: sampleFiles });
    const zip = await JSZip.loadAsync(data);
    // The dashboard's Import.
    expect(importProjectsJson(await zip.file("protocols/impact/protocol.json")!.async("string"))[0].lineageId).toBe(contents.protocols[0].lineageId);
    // The authors page's Import.
    expect(parseAuthorLibraryFile(await zip.file("authors/ada-lovelace.json")!.async("string"))[0].lineageId).toBe(contents.authors[0].lineageId);
    // The Templates page's Import, given the whole archive: one folder per template.
    const templates = await unpackTemplates(data);
    expect(templates.map((t) => t.entry.template.lineageId)).toEqual([contents.templates[0].template.lineageId]);
    // The Schemas section (and Linkr): a preset folder.
    const files: Record<string, string> = {};
    for (const f of ["entity.json", "mapping.json"]) files[f] = await zip.file(`schemas/local-omop/${f}`)!.async("string");
    expect(parseLinkrPresetFiles(files, "en").preset.lineageId).toBe(contents.schemas[0].lineageId);
  });

  it("gives two elements with the same name their own file", async () => {
    const zip = await JSZip.loadAsync(await buildArchive({ ...emptyContents(), protocols: [protocol("IMPACT"), protocol("impact"), protocol("")] }));
    const manifest = JSON.parse(await zip.file(ARCHIVE_MANIFEST)!.async("string"));
    expect(manifest.contents.protocols.map((e: { path: string }) => e.path)).toEqual([
      "protocols/impact/protocol.json",
      "protocols/impact-2/protocol.json",
      // No acronym: the example's title names it.
      expect.stringMatching(/^protocols\/[a-z0-9-]+\/protocol\.json$/),
    ]);
  });
});

describe("archive: selection", () => {
  it("picks everything by default, and only what stays ticked", async () => {
    const contents = await sample();
    const all = selectAll(contents);
    expect(selectContents(contents, all)).toEqual(contents);
    const picked = selectContents(contents, { ...all, authors: [contents.authors[1].id], templates: [] });
    expect(countContents(picked)).toEqual({ protocols: 2, authors: 1, organizations: 1, templates: 0, schemas: 1, costReferences: 1, badgeCategories: 1 });
    expect(picked.authors[0].lastName).toBe("Curie");
  });

  it("writes only the selection", async () => {
    const contents = await sample();
    const data = await buildArchive(selectContents(contents, { ...selectAll(contents), authors: [] }), { now: NOW });
    const zip = await JSZip.loadAsync(data);
    expect(Object.keys(zip.files).some((f) => f.startsWith("authors/"))).toBe(false);
    const manifest = JSON.parse(await zip.file(ARCHIVE_MANIFEST)!.async("string"));
    expect(manifest.contents.authors).toEqual([]);
    expect(countContents((await read(data)).contents)).toEqual({ protocols: 2, authors: 0, organizations: 1, templates: 1, schemas: 1, costReferences: 1, badgeCategories: 1 });
  });

  it("names elements as the user reads them", async () => {
    const contents = await sample();
    expect(archiveItemName("protocols", contents.protocols[0], "Untitled")).toBe("IMPACT");
    expect(archiveItemName("authors", contents.authors[0], "Untitled")).toBe("Ada Lovelace");
    expect(archiveItemName("templates", contents.templates[0], "Untitled")).toBe("CDC Rennes");
    expect(archiveItemName("schemas", contents.schemas[0], "Untitled")).toBe("Local OMOP");
    expect(archiveItemName("badgeCategories", contents.badgeCategories[0], "Untitled")).toBe("Spécialité · Specialty");
  });
});

describe("archive: manifest", () => {
  const valid = { format: ARCHIVE_FORMAT, version: 1, createdAt: NOW.toISOString(), appVersion: "1.0.0", contents: {} };

  it("reads a manifest with kinds missing as empty", () => {
    // An archive written before badge categories or organisations were in it reads them as none.
    expect(parseArchiveManifest(valid).contents).toEqual({ protocols: [], authors: [], organizations: [], templates: [], schemas: [], costReferences: [], badgeCategories: [] });
  });

  it("refuses another file, a malformed version and a later format version", () => {
    const code = (raw: unknown) => {
      try {
        parseArchiveManifest(raw);
        return "ok";
      } catch (err) {
        return err instanceof ArchiveError ? `${err.code}${err.detail ? `:${err.detail}` : ""}` : "other";
      }
    };
    expect(code({ format: "study-designer-templates", version: 1 })).toBe("unrecognized");
    expect(code(null)).toBe("unrecognized");
    expect(code({ ...valid, version: "1" })).toBe("invalid");
    expect(code({ ...valid, version: 0 })).toBe("invalid");
    expect(code({ ...valid, version: ARCHIVE_VERSION + 1 })).toBe(`too-new:${ARCHIVE_VERSION + 1}`);
  });

  it("refuses an archive from a later Study Designer as a whole", async () => {
    const zip = new JSZip();
    zip.file(ARCHIVE_MANIFEST, JSON.stringify({ ...valid, version: ARCHIVE_VERSION + 1 }));
    await expect(read(await zip.generateAsync({ type: "arraybuffer" }))).rejects.toMatchObject({ code: "too-new", detail: String(ARCHIVE_VERSION + 1) });
  });

  it("reports what it cannot read and keeps the rest", async () => {
    const contents = await sample();
    const zip = await JSZip.loadAsync(await buildArchive(contents, { now: NOW }));
    zip.remove("authors/marie-curie.json");
    zip.file("protocols/etude-b/protocol.json", "{ broken");
    const imported = await read(await zip.generateAsync({ type: "arraybuffer" }));
    expect(imported.problems).toEqual([
      { kind: "protocols", name: "Étude B", problem: "unreadable" },
      { kind: "authors", name: "Marie Curie", problem: "missing" },
    ]);
    expect(countContents(imported.contents)).toEqual({ protocols: 1, authors: 1, organizations: 1, templates: 1, schemas: 1, costReferences: 1, badgeCategories: 1 });
  });

  it("carries each protocol's attachments in its folder", async () => {
    const p = protocol("IMPACT");
    p.attachments = [
      { id: "att-1", fileName: "flow-chart.png", mimeType: "image/png", size: 3, description: "", createdAt: NOW.toISOString() },
      { id: "att-2", fileName: "lost.pdf", mimeType: "application/pdf", size: 1, description: "", createdAt: NOW.toISOString() },
    ];
    // The second file's bytes are not in this browser: it is left out, from the protocol too.
    const data = await buildArchive({ ...emptyContents(), protocols: [p] }, { attachmentFiles: new Map([["att-1", new Uint8Array([1, 2, 3])]]) });
    const zip = await JSZip.loadAsync(data);
    expect(Object.keys(zip.files).filter((f) => f.startsWith("protocols/") && !zip.files[f].dir).sort()).toEqual([
      "protocols/impact/README.fr.md",
      "protocols/impact/README.md",
      "protocols/impact/attachments/flow-chart.png",
      "protocols/impact/protocol.json",
    ]);
    const imported = await read(data);
    expect(imported.problems).toEqual([]);
    expect(imported.contents.protocols[0].attachments?.map((a) => a.fileName)).toEqual(["flow-chart.png"]);
    expect([...imported.attachmentFiles.get("att-1")!]).toEqual([1, 2, 3]);
  });

  it("reads an archive of the first version, its protocols as JSON files side by side", async () => {
    const p = protocol("OLD");
    const zip = new JSZip();
    zip.file("protocols/old.json", exportProjectsJson([p]));
    zip.file(ARCHIVE_MANIFEST, JSON.stringify({ ...valid, version: 1, contents: { protocols: [{ name: "OLD", lineageId: p.lineageId, path: "protocols/old.json" }] } }));
    const imported = await read(await zip.generateAsync({ type: "arraybuffer" }));
    expect(imported.contents.protocols.map((x) => x.lineageId)).toEqual([p.lineageId]);
    expect(imported.attachmentFiles.size).toBe(0);
  });

  it("reads an archive of version 3, a README of before in it standing for both languages", async () => {
    const p = { ...protocol("V3"), readme: "# Before" } as unknown as ReturnType<typeof protocol>;
    const zip = await JSZip.loadAsync(await buildArchive({ ...emptyContents(), protocols: [p] }, { now: NOW }));
    const manifest = JSON.parse(await zip.file(ARCHIVE_MANIFEST)!.async("string"));
    zip.file(ARCHIVE_MANIFEST, JSON.stringify({ ...manifest, version: 3 }));
    const imported = await read(await zip.generateAsync({ type: "arraybuffer" }));
    expect(ARCHIVE_VERSION).toBe(4);
    expect(imported.contents.protocols[0].readme).toEqual({ fr: "# Before", en: "# Before" });
  });

  it("reports a protocol backup a later Study Designer wrote, and keeps the rest", async () => {
    const zip = await JSZip.loadAsync(await buildArchive(await sample(), { now: NOW }));
    zip.file("protocols/etude-b/protocol.json", JSON.stringify({ version: 99, projects: [protocol("Étude B")] }));
    const imported = await read(await zip.generateAsync({ type: "arraybuffer" }));
    expect(imported.problems).toEqual([{ kind: "protocols", name: "Étude B", problem: "too-new" }]);
    expect(imported.contents.protocols).toHaveLength(1);
  });

  it("reads a protocol's attachment under a new id when this browser keeps that id for something else", async () => {
    const p = protocol("IMPACT");
    p.attachments = [{ id: "att-1", fileName: "flow-chart.png", mimeType: "image/png", size: 3, description: "", createdAt: NOW.toISOString() }];
    const data = await buildArchive({ ...emptyContents(), protocols: [p] }, { attachmentFiles: new Map([["att-1", new Uint8Array([1, 2, 3])]]) });
    const imported = await readImportFile({ name: "a.zip", data }, { lang: "en", now: NOW, held: new Set(["att-1"]) });
    const [attachment] = imported.contents.protocols[0].attachments!;
    expect(attachment.id).not.toBe("att-1");
    expect([...imported.attachmentFiles.keys()]).toEqual([attachment.id]);
    const unknown = await readImportFile({ name: "a.zip", data }, { lang: "en", now: NOW, held: "all" });
    expect(unknown.contents.protocols[0].attachments![0].id).not.toBe("att-1");
  });

  it("refuses a ZIP over the import bounds before reading it", async () => {
    const zip = new JSZip();
    zip.file("protocol.json", " ".repeat(11 * 1024 * 1024));
    await expect(read(await zip.generateAsync({ type: "arraybuffer", compression: "DEFLATE" }))).rejects.toMatchObject({ code: "too-large" });
  });

  it("says so when an archive holds nothing", async () => {
    await expect(read(await buildArchive(emptyContents()))).rejects.toMatchObject({ code: "empty" });
  });
});

describe("archive: the files other pages write", () => {
  it("reads a protocol backup, one protocol or several, and a bare list", async () => {
    const a = protocol("A");
    const b = protocol("B");
    const one = await read(text(exportProjectsJson([a])), "a.json");
    expect(one.source).toBe("protocols");
    expect(one.contents.protocols.map((p) => p.lineageId)).toEqual([a.lineageId]);
    const bare = await read(text(JSON.stringify([a, b])), "list.json");
    expect(bare.contents.protocols).toHaveLength(2);
  });

  it("reads a protocol's ZIP backup, with its attachments", async () => {
    const p = protocol("ZIP");
    p.attachments = [{ id: "att-z", fileName: "letter.pdf", mimeType: "application/pdf", size: 2, description: "Approval", createdAt: NOW.toISOString() }];
    const { data } = await buildProtocolBackup(p, new Map([["att-z", new Uint8Array([7, 8])]]));
    const imported = await read(data, "study-designer-zip.zip");
    expect(imported.source).toBe("protocols");
    expect(imported.contents.protocols.map((x) => x.lineageId)).toEqual([p.lineageId]);
    expect([...imported.attachmentFiles.get("att-z")!]).toEqual([7, 8]);
  });

  it("migrates an older protocol backup", async () => {
    const old = { ...protocol("OLD") } as Record<string, unknown>;
    old.ethics = old.regulatory;
    delete old.regulatory;
    delete old.lineageId;
    const imported = await read(text(JSON.stringify({ version: 1, projects: [old] })), "old.json");
    const [p] = imported.contents.protocols;
    expect(p.regulatory).toBeDefined();
    expect(p.lineageId).toBe(p.id);
  });

  it("converts a file of the previous Study Designer, with labels in the page's language", async () => {
    const imported = await read(text(JSON.stringify(legacyStudyFile)), "old-study.json");
    expect(imported.source).toBe("protocols");
    const [p] = imported.contents.protocols;
    expect(p.generalInfo.acronym).toBe(legacyStudyFile.metadata.acronym);
    expect(p.criteria.children.map((c) => (c.kind === "group" ? c.label : ""))).toContain("Inclusion criteria");
  });

  it("reads the author directory file", async () => {
    const authors = [newLibraryAuthor({ firstName: "Ada", lastName: "Lovelace" })];
    const imported = await read(text(exportAuthorLibrary(authors, NOW)), "authors.json");
    expect(imported.source).toBe("authors");
    expect(imported.contents.authors.map((a) => a.lineageId)).toEqual([authors[0].lineageId]);
  });

  it("reads the Word library of before, a plain ZIP of Word documents and a lone Word document, into a template holding them", async () => {
    const wordNames = (f: Awaited<ReturnType<typeof read>>) => f.contents.templates.flatMap((t) => (t.template.exports ?? []).filter((e) => !DEFAULT_TEMPLATE.exports?.some((d) => d.id === e.id)).map((e) => e.name.fr));
    const tpl = newTemplate(await docx("Hello"), "Essai.docx", { description: "desc", now: NOW });
    const library = await read(await packTemplateLibrary([tpl], NOW));
    expect(library.source).toBe("templates");
    expect(library.contents.templates.map((t) => t.template.name.fr)).toEqual(["Templates Word importés"]);
    expect(wordNames(library)).toEqual(["Essai"]);
    expect(library.templateFiles.size).toBe(1);

    const plain = new JSZip();
    plain.file("folder/Mon modèle.docx", await docx("x"));
    expect(wordNames(await read(await plain.generateAsync({ type: "arraybuffer" })))).toEqual(["Mon modèle"]);

    const lone = await readImportFile({ name: "Seul.docx", data: await docx("x") }, { lang: "en", now: NOW, authored: { createdBy: "Me" } });
    expect(wordNames(lone)).toEqual(["Seul"]);
  });

  it("reads a protocol template exported from the Templates page", async () => {
    const entry = newLibraryTemplate(DEFAULT_TEMPLATE, { fr: "CHU", en: "CHU" }, { now: NOW });
    const { data } = await packTemplate(entry, new Map());
    const imported = await read(data, "study-designer-template-chu.zip");
    expect(imported.source).toBe("templates");
    expect(imported.contents.templates.map((t) => t.template.lineageId)).toEqual([entry.template.lineageId]);
  });

  it("reports a Word document whose placeholders are malformed", async () => {
    const imported = await read(await docx("Bad [[acronym"), "Bad.docx");
    expect(imported.contents.templates).toEqual([]);
    expect(imported.problems).toEqual([{ kind: "templates", name: "Bad", problem: "bad-placeholders" }]);
  });

  it("reads a Linkr schema preset ZIP and the schema JSON Study Designer wrote before", async () => {
    const preset = createSchemaPreset("Local OMOP", createDefaultSchema(), []);
    const { blob } = await buildLinkrPresetZip(preset);
    const fromZip = await read(await blob.arrayBuffer(), "local-omop.zip");
    expect(fromZip.source).toBe("schema");
    expect(fromZip.contents.schemas.map((s) => s.lineageId)).toEqual([preset.lineageId]);

    const legacy = await read(text(JSON.stringify({ label: "Old one", mapping: createDefaultSchema() })), "old.json");
    expect(legacy.contents.schemas.map((s) => s.label)).toEqual(["Old one"]);
  });

  it("refuses anything else", async () => {
    await expect(read(text('{"hello":1}'), "x.json")).rejects.toMatchObject({ code: "unrecognized" });
    await expect(read(text("not json"), "x.json")).rejects.toMatchObject({ code: "unrecognized" });
    const other = new JSZip();
    other.file("notes.txt", "x");
    await expect(read(await other.generateAsync({ type: "arraybuffer" }))).rejects.toMatchObject({ code: "unrecognized" });
    await expect(read(new Uint8Array([0x50, 0x4b, 1, 2, 3]).buffer)).rejects.toMatchObject({ code: "unrecognized" });
    // The manifest alone, without its files.
    await expect(read(text(JSON.stringify({ format: ARCHIVE_FORMAT, version: 1, contents: {} })), "manifest.json")).rejects.toMatchObject({ code: "unrecognized" });
  });
});
