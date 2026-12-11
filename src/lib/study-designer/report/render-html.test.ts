import { markdownToHtml } from "./markdown-html";
import { describe, expect, it } from "vitest";
import { getStudyDesignerLabels } from "@/lib/i18n";
import { createDefaultProtocol } from "../defaults";
import { createExampleProtocol } from "../example-study";
import type { CriterionNode } from "../types";
import { describeCriterion } from "./describe-criteria";
import { renderProtocolHtml } from "./render-html";

const labels = getStudyDesignerLabels("fr");
const t = (key: string) => labels[key] ?? key;
const opts = { locale: "fr", generatedAt: new Date("2026-01-15T10:00:00Z"), appVersion: "1.0.0" };

function criterion(type: CriterionNode["type"], config: object): CriterionNode {
  return { kind: "criterion", id: "c", type, config: config as CriterionNode["config"], operator: "AND", exclude: false, enabled: true };
}

describe("markdownToHtml", () => {
  it("keeps paragraphs and single line breaks", () => {
    const html = markdownToHtml("First line\nsecond line\n\nNew paragraph");
    expect(html).toBe("<p>First line<br/>\nsecond line</p>\n<p>New paragraph</p>");
  });
});

describe("describeCriterion", () => {
  it("states an age range and its reference", () => {
    expect(describeCriterion(criterion("age", { ageReference: "admission", min: 18 }), t)).toBe("Âge : ≥ 18 ans (à l'admission)");
  });
  it("names the sexes from their OMOP concepts", () => {
    expect(describeCriterion(criterion("sex", { values: ["8532"] }), t)).toBe("Sexe : Femme");
  });
  it("gives the type alone for an empty criterion", () => {
    expect(describeCriterion(criterion("period", {}), t)).toBe(labels["sd.criteria.type.period"]);
  });
});

describe("renderProtocolHtml", () => {
  const html = renderProtocolHtml(createExampleProtocol(), t, opts);

  it("is one self-contained file", () => {
    expect(html).not.toMatch(/<(link|img)\b/);
    expect(html).not.toMatch(/\bsrc=|https?:\/\/[^"\s]*\.(css|js)\b/);
    expect(html).toContain("<svg");
  });

  it("uses only existing labels", () => {
    expect(html.match(/\bsd\.[a-zA-Z][\w.]+/g) ?? []).toEqual([]);
  });

  it("lists every section in the table of contents", () => {
    const sections = html.match(/<h2 data-toc="s\d+"/g) ?? [];
    const toc = html.match(/class="toc-pg" data-for="s\d+"/g) ?? [];
    expect(sections.length).toBeGreaterThan(5);
    expect(toc.length).toBe(sections.length);
  });

  it("escapes what the user typed", () => {
    const p = createDefaultProtocol();
    p.generalInfo.acronym = "<script>alert(1)</script>";
    p.context.content = "<img src=x onerror=alert(1)>";
    const out = renderProtocolHtml(p, t, opts);
    expect(out).not.toContain("<script>alert(1)");
    expect(out).not.toContain("<img src=x");
  });

  it("skips phases whose dates cannot be read, and fields left undefined", () => {
    const p = createExampleProtocol();
    p.timeline.phases = [{ ...p.timeline.phases[0], startDate: "not a date", endDate: "nor this" }];
    (p.variables[0] as { unit?: string }).unit = undefined;
    expect(() => renderProtocolHtml(p, t, opts)).not.toThrow();
  });

  it("renders an empty protocol", () => {
    expect(renderProtocolHtml(createDefaultProtocol(), t, opts)).toContain(labels["sd.export.untitled"]);
  });
});
