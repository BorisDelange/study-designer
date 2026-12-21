import { describe, expect, it } from "vitest";
import { getStudyDesignerLabels } from "@/lib/i18n";
import { createExampleProtocol } from "./example-study";
import { wordFragments } from "./export-word";
import type { CriteriaGroupNode, CriteriaTreeNode } from "./types";

const fr = getStudyDesignerLabels("fr");
const en = getStudyDesignerLabels("en");
const tFr = (key: string) => fr[key] ?? key;
const tEn = (key: string) => en[key] ?? key;

/** A Word section's text, its runs joined, and what each run is set as. */
const text = (ooxml: string) => [...ooxml.matchAll(/<w:t(?: [^>]*)?>([^<]*)<\/w:t>/g)].map((m) => m[1]).join("");
const runs = (ooxml: string) => [...ooxml.matchAll(/<w:r>(?:<w:rPr>([\s\S]*?)<\/w:rPr>)?<w:t(?: [^>]*)?>([^<]*)<\/w:t><\/w:r>/g)].map((m) => ({ props: m[1] ?? "", text: m[2] }));

const criterion = (type: string, config: object, more: Partial<CriteriaTreeNode> = {}): CriteriaTreeNode => ({ kind: "criterion", id: type, type, config, operator: "AND", exclude: false, enabled: true, ...more }) as CriteriaTreeNode;

describe("the Word document's sections", () => {
  it("write the protocol's texts in the language asked, even from the protocol as stored", async () => {
    const p = createExampleProtocol();
    expect(text((await wordFragments(p, tEn, "en"))["report.context"])).toContain("In-hospital mortality remains a major challenge");
    const frContext = text((await wordFragments(p, tFr, "fr"))["report.context"]);
    expect(frContext).toContain("La mortalité hospitalière reste un enjeu majeur");
    expect(frContext).not.toContain("In-hospital mortality");
  });

  it("write each criterion's content as the report does, groups and exclusions in the page's words", async () => {
    const root: CriteriaGroupNode = {
      kind: "group",
      id: "root",
      operator: "AND",
      exclude: false,
      enabled: true,
      children: [
        criterion("sex", { values: ["8532"] }),
        { kind: "group", id: "g", label: "Sepsis", operator: "OR", exclude: true, enabled: true, children: [criterion("duration", { maxDays: 3, durationUnit: "days" }), criterion("text", { description: "Pregnancy" }, { enabled: false })] },
      ],
    };
    const out = text((await wordFragments({ ...createExampleProtocol(), criteria: root }, tEn, "en"))["report.criteria"]);
    expect(out).toContain(`${en["sd.criteria.type.sex"]}: ${en["sd.criteria.sexFemale"]}`);
    expect(out).toContain(`${en["sd.criteria.operatorNot"]} Sepsis — ${en["sd.report.anyOf"]}`);
    expect(out).toContain(`≤ 3 ${en["sd.timeUnit.days"]}`);
    expect(out).toContain(`Pregnancy (${en["sd.report.criterionDisabled"]})`);
    expect(out).not.toMatch(/8532|NOT: /);
  });

  it("name a concept without a code by its vocabulary alone", async () => {
    const p = createExampleProtocol();
    const item = p.conceptSets[0].expression.items[0];
    p.conceptSets[0].expression.items = [{ ...item, concept: { ...item.concept, conceptCode: undefined, conceptName: "No code" } }];
    const out = text((await wordFragments(p, tEn, "en"))["report.concept-sets"]);
    expect(out).toContain(`No code (${item.concept.vocabularyId})`);
    expect(out).not.toContain("undefined");
  });

  it("set a rich text's Markdown as Word does: italics, strikes, numbered lists, tables, code, images", async () => {
    const p = { ...createExampleProtocol(), texts: undefined };
    p.context = { ...p.context, content: "An _italic_ and **bold** and ~~gone~~ word.\n\n1. First\n2. Second\n\n| A | B |\n| --- | --- |\n| x | *y* |\n\n```\nSELECT 1\n```\n\n![Flow chart](attachments/flow.png)" };
    const ooxml = (await wordFragments(p, tEn, "en"))["report.context"];
    const all = runs(ooxml);
    expect(all.find((r) => r.text === "italic")!.props).toContain("<w:i/>");
    expect(all.find((r) => r.text === "bold")!.props).toContain("<w:b/>");
    expect(all.find((r) => r.text === "gone")!.props).toContain("<w:strike/>");
    const body = text(ooxml);
    expect(body).toContain("1. First");
    expect(body).toContain("2. Second");
    expect(ooxml).toContain("<w:tbl>");
    expect(body).toContain("SELECT 1");
    expect(body).toContain("[Flow chart]");
    expect(body).not.toMatch(/[_~`|]|!\[/);
  });
});
