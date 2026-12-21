import { describe, expect, it } from "vitest";
import { getStudyDesignerLabels } from "@/lib/i18n";
import { createDefaultProtocol } from "./defaults";
import { createExampleProtocol } from "./example-study";
import { exportToMarkdown, markdownFragments } from "./export-markdown";
import { buildExportData, renderMarkdownExport } from "./export-render";
import { buildTemplateData } from "./export-data";
import { DEFAULT_TEMPLATE } from "./protocol-template";
import type { CriteriaGroupNode, CriteriaTreeNode, StudyProtocol } from "./types";

const fr = getStudyDesignerLabels("fr");
const tFr = (key: string) => fr[key] ?? key;

const criterion = (type: string, config: object, more: Partial<CriteriaTreeNode> = {}): CriteriaTreeNode => ({ kind: "criterion", id: type, type, config, operator: "AND", exclude: false, enabled: true, ...more }) as CriteriaTreeNode;

/** A protocol whose criteria hold every kind of node: values to write, a group, an exclusion, one turned off. */
function withCriteria(): StudyProtocol {
  const root: CriteriaGroupNode = {
    kind: "group",
    id: "root",
    operator: "AND",
    exclude: false,
    enabled: true,
    children: [
      criterion("sex", { values: ["8507"] }),
      criterion("duration", { minDays: 2, durationUnit: "days", durationLevel: "visit" }),
      { kind: "group", id: "g", label: "Sepsis", operator: "OR", exclude: true, enabled: true, children: [criterion("age", { min: 90, ageReference: "admission" }), criterion("text", { description: "Pregnancy" }, { enabled: false })] },
    ],
  };
  return { ...createExampleProtocol(), criteria: root };
}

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

  it("writes the criteria as the report does, in the language asked, groups and exclusions said", () => {
    const en = exportToMarkdown(withCriteria(), t, "en");
    expect(en).toContain(`- ${labels["sd.criteria.type.sex"]}: ${labels["sd.criteria.sexMale"]}`);
    expect(en).toContain(`≥ 2 ${labels["sd.timeUnit.days"]}`);
    expect(en).toContain(`**${labels["sd.criteria.operatorNot"]} Sepsis — ${labels["sd.report.anyOf"]}**:`);
    expect(en).toContain(`  - ~~${labels["sd.criteria.type.text"]}: Pregnancy (${labels["sd.report.criterionDisabled"]})~~`);
    expect(en).not.toMatch(/8507|\bOR\b|~~\(disabled\)~~|\bj\b/);
    const frMd = exportToMarkdown(withCriteria(), tFr, "fr");
    expect(frMd).toContain(`${fr["sd.criteria.type.sex"]} : ${fr["sd.criteria.sexMale"]}`);
    expect(frMd).toContain(`**${fr["sd.criteria.operatorNot"]} Sepsis — ${fr["sd.report.anyOf"]}** :`);
  });

  it("names a concept by its vocabulary and code, a missing code left out", () => {
    const p = createExampleProtocol();
    const item = p.conceptSets[0].expression.items[0];
    p.conceptSets[0].expression.items = [item, { ...item, concept: { ...item.concept, conceptCode: undefined, conceptName: "No code" } }];
    const md = exportToMarkdown(p, t, "en");
    expect(md).toContain(`- ${item.concept.conceptName} (${item.concept.vocabularyId}: ${item.concept.conceptCode})`);
    expect(md).toContain(`- No code (${item.concept.vocabularyId})`);
    expect(md).not.toContain("undefined");
  });

  it("writes its parts in the language asked, even from the protocol as stored", () => {
    const p = createExampleProtocol();
    expect(markdownFragments(p, t, "en")["report.context"]).toContain("In-hospital mortality remains a major challenge");
    expect(markdownFragments(p, tFr, "fr")["report.context"]).toContain("La mortalité hospitalière reste un enjeu majeur");
    // The contents' title too.
    expect(exportToMarkdown(p, t, "en")).toContain(`## ${labels["sd.export.toc"]}`);
    expect(exportToMarkdown(p, tFr, "fr")).toContain(`## ${fr["sd.export.toc"]}`);
  });

  it("gives the templates' tags the criteria's content, the first level of the exclusions without NOT", () => {
    const data = buildTemplateData(withCriteria(), t, "en");
    expect(data.inclusion_criteria).toBe(`- ${labels["sd.criteria.type.sex"]}: ${labels["sd.criteria.sexMale"]}\n- ${labels["sd.criteria.type.duration"]}: ≥ 2 ${labels["sd.timeUnit.days"]} (${labels["sd.criteria.durationVisit"].toLowerCase()})`);
    expect(data.non_inclusion_criteria).toBe(`- Sepsis — ${labels["sd.report.anyOf"]}:\n  - ${labels["sd.criteria.type.age"]}: ≥ 90 ${labels["sd.report.years"]} (${labels["sd.criteria.ageAdmission"].toLowerCase()})`);
  });

  it("renders the default template's Markdown export of the example study stably", () => {
    const markdown = DEFAULT_TEMPLATE.exports!.find((e) => e.format === "md")!;
    expect(renderMarkdownExport(markdown.source!, buildExportData(createExampleProtocol(), t, "en"))).toMatchSnapshot();
  });

  it("links the attachments, which the export puts beside the text", () => {
    const p = createExampleProtocol();
    p.attachments = [{ id: "a", fileName: "avis-cpp.pdf", mimeType: "application/pdf", size: 1024, description: "Avis favorable", createdAt: "2026-01-01T00:00:00Z" }];
    const md = exportToMarkdown(p, t, "fr");
    expect(md).toContain(`## ${labels["sd.nav.attachments"]}`);
    expect(md).toContain("- [avis-cpp.pdf](attachments/avis-cpp.pdf) (1 Ko) : Avis favorable");
  });
});
