import { describe, expect, it } from "vitest";
import { getStudyDesignerLabels } from "@/lib/i18n";
import { createDefaultProtocol } from "./defaults";
import { createExampleProtocol } from "./example-study";
import { exportToMarkdown } from "./export-markdown";

const labels = getStudyDesignerLabels("en");
const t = (key: string) => labels[key] ?? key;

describe("exportToMarkdown", () => {
  it("titles an empty protocol as untitled", () => {
    expect(exportToMarkdown(createDefaultProtocol(), t).split("\n")[0]).toBe(`# ${labels["sd.export.untitled"]}`);
  });

  it("uses only existing labels", () => {
    const md = exportToMarkdown(createExampleProtocol(), t, "en");
    expect(md.match(/\bsd\.[\w.]+/g) ?? []).toEqual([]);
  });

  it("writes the variables' names in the language asked", () => {
    const md = exportToMarkdown(createExampleProtocol(), t, "fr");
    expect(md).toContain("| age | Âge |");
    expect(md).toContain("Fréquence cardiaque (moyenne)");
  });

  it("writes the protocol's free texts in the language asked", () => {
    const fr = exportToMarkdown(createExampleProtocol(), t, "fr");
    expect(fr).toContain("La mortalité hospitalière reste un enjeu majeur en réanimation.");
    expect(fr).not.toContain("In-hospital mortality remains a major challenge");
    expect(exportToMarkdown(createExampleProtocol(), t, "en")).toContain("In-hospital mortality remains a major challenge");
  });

  it("writes the anchors, analyses and phases in the language asked", () => {
    const md = exportToMarkdown(createExampleProtocol(), t, "fr");
    expect(md).toContain("Admission à l'hôpital");
    expect(md).toContain("### Modèle de prédiction de la mortalité");
    expect(md).toContain("| Protocole et autorisations | 2026-09-01 | 2026-10-31 |");
    expect(md).not.toContain("Mortality prediction model");
  });

  it("renders the example study stably", () => {
    expect(exportToMarkdown(createExampleProtocol(), t, "en")).toMatchSnapshot();
  });

  it("links the attachments, which the export puts beside the text", () => {
    const p = createExampleProtocol();
    p.attachments = [{ id: "a", fileName: "avis-cpp.pdf", mimeType: "application/pdf", size: 1024, description: "Avis favorable", createdAt: "2026-01-01T00:00:00Z" }];
    const md = exportToMarkdown(p, t, "fr");
    expect(md).toContain(`## ${labels["sd.nav.attachments"]}`);
    expect(md).toContain("- [avis-cpp.pdf](attachments/avis-cpp.pdf) (1 Ko) : Avis favorable");
  });
});
