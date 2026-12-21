import { describe, expect, it } from "vitest";
import PizZip from "pizzip";
import { getStudyDesignerLabels } from "@/lib/i18n";
import { createExampleProtocol } from "./example-study";
import { buildWordStarter, wordFragments, wordSlots } from "./export-word";
import { exportFromTemplate } from "./export-template";
import { inspectDocx } from "./template-inspect";
import { DEFAULT_TEMPLATE, parseProtocolTemplate } from "./protocol-template";
import { createDefaultProtocol } from "./defaults";
import { FIELDS_TEMPLATE_JSON, FIELDS_VALUES } from "./testing/fields-template";

const labels = getStudyDesignerLabels("fr");
const t = (key: string) => labels[key] ?? key;

describe("a Word export laid out as the app's Word document", () => {
  it("holds every section the template can have, each heading written and its body a raw placeholder", async () => {
    const slots = wordSlots(DEFAULT_TEMPLATE, t, "fr");
    expect(slots.map((s) => s.tag)).toEqual(expect.arrayContaining(["report.general-info", "report.criteria", "report.references"]));
    const starter = await buildWordStarter(DEFAULT_TEMPLATE, t, "fr");
    const inspection = inspectDocx(starter);
    expect(inspection.ok).toBe(true);
    // The app knows every placeholder it holds.
    expect(inspection.ok && inspection.unknown).toEqual([]);
    expect(inspection.ok && inspection.placeholders).toEqual(expect.arrayContaining(["acronym", "report.criteria"]));
  });

  it("is filled with the document's sections, as OOXML, a section with nothing to write left out", async () => {
    const protocol = { ...createExampleProtocol(), references: [] };
    const fragments = await wordFragments(protocol, t, "fr");
    expect(fragments["report.criteria"]).toMatch(/^<w:(p|tbl)\b/);
    expect(fragments["report.references"]).toBeUndefined();
    const filled = await exportFromTemplate(protocol, t, await buildWordStarter(DEFAULT_TEMPLATE, t, "fr"), "fr");
    const xml = new PizZip(await filled.arrayBuffer()).file("word/document.xml")!.asText();
    expect(xml).not.toMatch(/\[\[/);
    // No author: the title page's line of authors writes nothing, not "undefined".
    expect(xml).not.toContain("undefined");
    expect(xml).toContain(protocol.generalInfo.acronym);
    // The criteria's body, the document's own; no References heading.
    expect(xml).toContain(fragments["report.criteria"].slice(0, 200));
    expect(xml).not.toContain(">Références<");
  });

  it("writes its titles in the page's language, and the template's pages it does not place at the end", async () => {
    const en = getStudyDesignerLabels("en") as Record<string, string>;
    const tEn = (key: string) => en[key] ?? key;
    const protocol = { ...createDefaultProtocol(), template: parseProtocolTemplate(FIELDS_TEMPLATE_JSON)!, fields: FIELDS_VALUES };
    // The default template's Word file knows nothing of the funding page.
    const starter = await buildWordStarter(DEFAULT_TEMPLATE, t, "fr");
    const xml = async (lang: "fr" | "en") => new PizZip(await (await exportFromTemplate(protocol, lang === "fr" ? t : tEn, starter, lang)).arrayBuffer()).file("word/document.xml")!.asText();
    const fr = await xml("fr");
    expect(fr).not.toMatch(/\[\[/);
    expect(fr).toContain(">Dossier de financement<");
    expect(fr).toContain(">Statut: <");
    const english = await xml("en");
    expect(english).toContain(">Funding application<");
    expect(english).toContain(">Status: <");
    // A file that places the page itself has it once, in its place.
    const fragments = await wordFragments(protocol, t, "fr", new Set(["report.page.funding"]));
    expect(fragments["report.page.funding"]).toBeTruthy();
    expect(fragments["report.other_pages"]).toBeUndefined();
    expect((await wordFragments(protocol, t, "fr"))["report.other_pages"]).toContain("Dossier de financement");
  });
});
