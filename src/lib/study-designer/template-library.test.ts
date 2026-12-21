import JSZip from "jszip";
import { Document, Packer, Paragraph, TextRun } from "docx";
import { describe, expect, it } from "vitest";
import { getStudyDesignerLabels } from "@/lib/i18n";
import {
  copyName,
  duplicateTemplate,
  formatFileSize,
  freeName,
  matchesTemplateSearch,
  libraryFileName,
  newTemplate,
  packTemplateLibrary,
  partitionTemplateImport,
  sortTemplates,
  templateAsCopy,
  templateAsReplacement,
  templateDownloadName,
  templateNameFromFile,
  TEMPLATE_LIBRARY_FORMAT,
  TEMPLATE_MANIFEST,
  unpackTemplateLibrary,
  withReplacedFile,
  type DocxTemplate,
} from "./template-library";
import { inspectDocx } from "./template-inspect";
import { readTemplateFiles } from "./template-import";
import { buildTemplateWordStarter } from "./template-starter";
import { DEFAULT_TEMPLATE } from "./protocol-template";

const labels = getStudyDesignerLabels("en");
const t = (key: string) => labels[key] ?? key;
const NOW = new Date("2026-12-11T10:00:00.000Z");
const LATER = new Date("2026-12-12T10:00:00.000Z");

const bytes = (...values: number[]) => new Uint8Array(values).buffer;

/** A Word document whose paragraphs are the given runs (one array per paragraph). */
async function docx(paragraphs: string[][]): Promise<ArrayBuffer> {
  const doc = new Document({
    sections: [{ children: paragraphs.map((runs) => new Paragraph({ children: runs.map((text) => new TextRun(text)) })) }],
  });
  return Packer.toArrayBuffer(doc);
}

describe("template metadata", () => {
  it("names a template after its file", () => {
    expect(templateNameFromFile("Protocole_CHU Rennes.docx")).toBe("Protocole CHU Rennes");
    expect(templateNameFromFile("dir/sub/model.DOCX")).toBe("model");
  });

  it("creates a template with its own id and lineage, and its own copy of the bytes", () => {
    const source = new Uint8Array([1, 2, 3]);
    const tpl = newTemplate(source, "a.docx", { description: "  CDC  ", now: NOW });
    source[0] = 9;
    expect(tpl).toMatchObject({ name: "a", description: "CDC", fileName: "a.docx", size: 3, createdAt: NOW.toISOString(), updatedAt: NOW.toISOString() });
    expect(new Uint8Array(tpl.data)[0]).toBe(1);
    expect(tpl.id).not.toBe(tpl.lineageId);
  });

  it("replaces the file but keeps name, description and identity", () => {
    const tpl = newTemplate(bytes(1), "a.docx", { name: "Mine", description: "d", now: NOW });
    const next = withReplacedFile(tpl, bytes(1, 2), "b.docx", LATER);
    expect(next).toMatchObject({ id: tpl.id, lineageId: tpl.lineageId, name: "Mine", description: "d", fileName: "b.docx", size: 2, createdAt: NOW.toISOString(), updatedAt: LATER.toISOString() });
  });

  it("gives a copy a name nobody has", () => {
    const list = [newTemplate(bytes(1), "CDC.docx"), newTemplate(bytes(1), "x.docx", { name: "CDC (copy)" })];
    expect(copyName(list, "CDC", "copy")).toBe("CDC (copy 2)");
    expect(freeName(list, "cdc")).toBe("cdc 2");
    expect(freeName(list, "Starter")).toBe("Starter");
  });

  it("duplicates with a new identity that records its source", () => {
    const tpl = newTemplate(bytes(1), "a.docx", { now: NOW });
    const copy = duplicateTemplate(tpl, [tpl], "copy", LATER);
    expect(copy.id).not.toBe(tpl.id);
    expect(copy.lineageId).not.toBe(tpl.lineageId);
    expect(copy.parentLineageId).toBe(tpl.lineageId);
    expect(copy).toMatchObject({ name: "a (copy)", createdAt: LATER.toISOString() });
  });

  it("signs a new template, and a duplicate for whoever made it", () => {
    const ada = { createdBy: "Ada Lovelace", createdByDetails: { firstName: "Ada", lastName: "Lovelace" } };
    const grace = { createdBy: "Grace Hopper", createdByDetails: { firstName: "Grace", lastName: "Hopper" } };
    const tpl = newTemplate(bytes(1), "a.docx", { now: NOW, authored: ada });
    expect(tpl).toMatchObject(ada);
    expect(duplicateTemplate(tpl, [tpl], "copy", LATER, grace)).toMatchObject(grace);
    // Without a signer (an imported copy), the copy keeps its author.
    expect(duplicateTemplate(tpl, [tpl], "copy", LATER)).toMatchObject(ada);
    expect(newTemplate(bytes(1), "b.docx")).not.toHaveProperty("createdBy");
  });

  it("formats sizes and matches searches", () => {
    expect(formatFileSize(850, "fr")).toBe("850 o");
    expect(formatFileSize(24 * 1024, "en")).toBe("24 KB");
    expect(formatFileSize(1.25 * 1024 * 1024, "fr")).toBe("1,3 Mo");
    const tpl = newTemplate(bytes(1), "cdc_rennes.docx", { name: "CDC", description: "Rapport de cohorte" });
    expect(matchesTemplateSearch(tpl, "cohorte rennes")).toBe(true);
    expect(matchesTemplateSearch(tpl, "cohorte lyon")).toBe(false);
  });

  it("sorts the most recently changed first", () => {
    const old = newTemplate(bytes(1), "old.docx", { now: NOW });
    const recent = newTemplate(bytes(1), "recent.docx", { now: LATER });
    expect(sortTemplates([old, recent]).map((x) => x.name)).toEqual(["recent", "old"]);
  });

  it("downloads under its file name, or a name made from the template's", () => {
    expect(templateDownloadName({ fileName: "CDC.docx", name: "x" })).toBe("CDC.docx");
    expect(templateDownloadName({ fileName: "", name: "Modèle CHU" })).toBe("modele-chu.docx");
    expect(libraryFileName(NOW)).toBe("study-designer-templates-2026-12-11.zip");
  });
});

describe("import conflicts", () => {
  it("recognizes a template already here by its lineage, whatever its name", () => {
    const local = newTemplate(bytes(1), "a.docx");
    const incoming = { ...newTemplate(bytes(2), "renamed.docx"), lineageId: local.lineageId };
    const other = newTemplate(bytes(3), "b.docx");
    const { fresh, conflicts } = partitionTemplateImport([local], [incoming, other]);
    expect(fresh).toEqual([other]);
    expect(conflicts).toEqual([{ incoming, existing: local }]);
  });

  it("keeps a template met twice in one import as two", () => {
    const a = newTemplate(bytes(1), "a.docx");
    const { fresh } = partitionTemplateImport([], [a, { ...a, id: "other" }]);
    expect(fresh).toHaveLength(2);
    expect(fresh[1].lineageId).not.toBe(a.lineageId);
    expect(fresh[1].parentLineageId).toBe(a.lineageId);
  });

  it("replace keeps the local id; keep both makes a copy", () => {
    const local = newTemplate(bytes(1), "a.docx");
    const incoming = { ...newTemplate(bytes(2), "a.docx", { description: "new" }), lineageId: local.lineageId };
    expect(templateAsReplacement(incoming, local)).toMatchObject({ id: local.id, lineageId: local.lineageId, description: "new" });
    const copy = templateAsCopy(incoming, [local], "copy");
    expect(copy).toMatchObject({ name: "a (copy)", parentLineageId: local.lineageId });
    expect([local.id, incoming.id]).not.toContain(copy.id);
  });
});

describe("library file", () => {
  it("round-trips names, descriptions, lineages, dates, authors and bytes", async () => {
    const a: DocxTemplate = {
      ...newTemplate(bytes(1, 2, 3), "CDC.docx", { name: "CDC Rennes", description: "Le modèle du CDC", now: NOW }),
      createdBy: "Jane Doe",
      createdByDetails: { firstName: "Jane", lastName: "Doe", orcid: "0000-0002-1825-0097" },
    };
    const b = { ...newTemplate(bytes(4), "CDC.docx", { name: "Same file name", now: LATER }), parentLineageId: a.lineageId };
    const zip = await packTemplateLibrary([a, b], LATER);

    const manifest = JSON.parse(await (await JSZip.loadAsync(zip)).file(TEMPLATE_MANIFEST)!.async("string"));
    expect(manifest).toMatchObject({ format: TEMPLATE_LIBRARY_FORMAT, version: 1, exportedAt: LATER.toISOString() });
    expect(manifest.templates.map((e: { path: string }) => e.path)).toEqual(["templates/CDC.docx", "templates/CDC-2.docx"]);

    const { templates, missing } = await unpackTemplateLibrary(zip);
    expect(missing).toEqual([]);
    const strip = ({ id: _id, ...rest }: DocxTemplate) => ({ ...rest, data: [...new Uint8Array(rest.data)] });
    expect(templates.map(strip)).toEqual([a, b].map(strip));
    expect(templates[0].id).not.toBe(a.id);
  });

  it("reads a plain ZIP of Word files, skipping system files", async () => {
    const zip = new JSZip();
    zip.file("folder/One.docx", new Uint8Array([1]));
    zip.file("__MACOSX/folder/._One.docx", new Uint8Array([0]));
    zip.file("notes.txt", "x");
    const { templates } = await unpackTemplateLibrary(await zip.generateAsync({ type: "uint8array" }));
    expect(templates.map((x) => [x.name, x.fileName])).toEqual([["One", "One.docx"]]);
  });

  it("reports templates the manifest names but the ZIP lacks", async () => {
    const zip = new JSZip();
    zip.file(TEMPLATE_MANIFEST, JSON.stringify({ format: TEMPLATE_LIBRARY_FORMAT, version: 1, templates: [{ path: "templates/gone.docx", name: "Gone" }] }));
    expect(await unpackTemplateLibrary(await zip.generateAsync({ type: "uint8array" }))).toEqual({ templates: [], missing: ["Gone"] });
  });

  it("refuses a Word document passed as a library", async () => {
    await expect(unpackTemplateLibrary(await docx([["x"]]))).rejects.toThrow();
  });
});

describe("inspecting a document", () => {
  it("lists placeholders, even split across runs, and flags the unknown ones", async () => {
    const result = inspectDocx(await docx([["[[ac", "ronym]] and [[title]]"], ["[[sponsor]]"]]));
    expect(result).toEqual({ ok: true, placeholders: ["acronym", "title", "sponsor"], unknown: ["sponsor"] });
  });

  it("rejects what is not a usable Word template", async () => {
    expect(inspectDocx(bytes(1, 2, 3))).toEqual({ ok: false, reason: "unreadable" });
    const zip = new JSZip();
    zip.file("a.txt", "x");
    expect(inspectDocx(await zip.generateAsync({ type: "uint8array" }))).toEqual({ ok: false, reason: "not-docx" });
    expect(inspectDocx(await docx([["[[acronym"]]))).toMatchObject({ ok: false, reason: "bad-placeholders" });
  });

  it("refuses a document over the bounds every ZIP is held to, before reading it", async () => {
    const zip = await JSZip.loadAsync(await docx([["[[acronym]]"]]));
    for (let i = 0; i <= 10_000; i++) zip.file(`word/media/extra${i}.txt`, "");
    expect(inspectDocx(await zip.generateAsync({ type: "uint8array" }))).toEqual({ ok: false, reason: "too-large" });
  });

  it("a template's Word starter is the app's Word document, its sections' placeholders, none unknown", async () => {
    const result = inspectDocx(await buildTemplateWordStarter(DEFAULT_TEMPLATE, t, "fr"));
    expect(result.ok && result.placeholders).toEqual(expect.arrayContaining(["acronym", "title", "study_type", "report.general-info", "report.criteria", "report.references"]));
    expect(result.ok && result.unknown).toEqual([]);
  });

  it("knows the tags of the template's own fields", async () => {
    const data = await docx([["[[funder]]"]]);
    expect(inspectDocx(data)).toMatchObject({ unknown: ["funder"] });
    expect(inspectDocx(data, new Set(["funder"]))).toMatchObject({ unknown: [] });
  });
});

describe("reading picked files", () => {
  it("imports several Word files and libraries at once, and reports the rest", async () => {
    const good = await docx([["[[title]]"]]);
    const library = await packTemplateLibrary([newTemplate(good, "lib.docx", { name: "From library" })]);
    const libraryWithBadDoc = await packTemplateLibrary([newTemplate(bytes(1), "bad.docx", { name: "Broken" })]);
    const { templates, errors } = await readTemplateFiles([
      { name: "One.docx", data: good },
      { name: "library.zip", data: library },
      { name: "broken.zip", data: libraryWithBadDoc },
      { name: "notes.pdf", data: bytes(1) },
      { name: "bad.docx", data: await docx([["[[title"]]) },
      { name: "empty.zip", data: await new JSZip().generateAsync({ type: "arraybuffer" }) },
    ]);
    expect(templates.map((x) => x.name)).toEqual(["One", "From library"]);
    expect(errors).toEqual([
      { name: "Broken", problem: "unreadable" },
      { name: "notes.pdf", problem: "unsupported" },
      { name: "bad.docx", problem: "bad-placeholders" },
      { name: "empty.zip", problem: "empty-library" },
    ]);
  });
});
