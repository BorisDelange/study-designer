import { describe, expect, it } from "vitest";
import PizZip from "pizzip";
import { getStudyDesignerLabels } from "@/lib/i18n";
import { createExampleProtocol } from "./example-study";
import { buildWordStarter, wordFragments, wordSlots } from "./export-word";
import { exportFromTemplate } from "./export-template";
import { inspectDocx } from "./template-inspect";
import { DEFAULT_TEMPLATE } from "./protocol-template";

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
});
