import { markdownToHtml } from "./markdown-html";
import { describe, expect, it } from "vitest";
import { getStudyDesignerLabels } from "@/lib/i18n";
import { createDefaultProtocol } from "../defaults";
import { createExampleProtocol } from "../example-study";
import type { CriterionNode } from "../types";
import { describeCriterion } from "./describe-criteria";
import { renderProtocolHtml } from "./render-html";
import { anchorTimelineSvgs, ROWS_PER_FIGURE, windowText } from "./anchor-timeline";
import { longReportProtocol } from "../testing/report-fixtures";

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

  it("has no key-figure cards, and opens with the study at a glance", () => {
    expect(html).not.toContain(`class="kpi-grid"`);
    expect(html).toContain(labels["sd.report.identity"].replace("'", "&#39;"));
    expect(html).toContain("OMOP CDM v5.4");
  });

  it("renders every rich-text field as Markdown, bold included", () => {
    expect(html).toContain("<strong>R</strong>");
    expect(html).not.toContain("**R**");
    const p = createExampleProtocol();
    p.timeline.phases[0].description = "**Ethics** first";
    expect(renderProtocolHtml(p, t, opts)).toContain("<strong>Ethics</strong> first");
  });

  it("lists the authors with their role, institution, e-mail and ORCID", () => {
    const out = renderProtocolHtml(longReportProtocol(), t, opts);
    expect(out).toContain("Principal investigator");
    expect(out).toContain("author0@example.org");
    expect(out).toContain("0000-0000-0000-1000");
    // Six cards a block, so a long list moves on to the next page between blocks.
    expect(out.match(/class="author-grid"/g)).toHaveLength(2);
  });

  it("summarizes the concept sets and lists their concepts in an appendix on its own page", () => {
    const p = createExampleProtocol();
    const out = renderProtocolHtml(p, t, opts);
    expect(out).toContain(labels["sd.report.annexConcepts"]);
    expect(out).toMatch(/<section class="new"[^>]*><h2[^>]*>.*Annexe A/);
    for (const cs of p.conceptSets) for (const i of cs.expression.items) expect(out).toContain(`>${i.concept.conceptId}<`);
    // The body table lists the sets only: each concept id appears once, in the appendix.
    const id = p.conceptSets[0].expression.items[0].concept.conceptId;
    expect(out.split(`>${id}<`)).toHaveLength(2);
  });

  it("unfolds the criteria so a long group splits by item", () => {
    const out = renderProtocolHtml(longReportProtocol(), t, opts);
    expect(out).toContain('class="crit-head keep-next"');
    expect(out).toContain('class="crit-head keep-next crit-block-out"');
    expect(out).toContain(labels["sd.report.anyOf"]);
  });

  it("draws the anchors' timeline in figures of a bounded number of rows", () => {
    const p = longReportProtocol();
    const anchored = p.variables.filter((v) => v.temporalAnchor).length;
    expect(anchorTimelineSvgs(p.anchors, p.variables, t)).toHaveLength(Math.ceil(anchored / ROWS_PER_FIGURE));
    expect(anchorTimelineSvgs([], [], t)).toEqual([]);
    expect(renderProtocolHtml(p, t, opts).match(/class="figure tl-figure"/g)).toHaveLength(Math.ceil(anchored / ROWS_PER_FIGURE));
  });

  it("writes a window as before (−) and after (+) the anchor", () => {
    const v = createExampleProtocol().variables[0];
    expect(windowText({ ...v, timeWindowStart: 24, timeWindowEnd: 0, timeWindowUnit: "hours" }, t)).toBe(`−24 → 0 ${labels["sd.timeUnit.hours"]}`);
    expect(windowText({ ...v, timeWindowStart: undefined, timeWindowEnd: 7, timeWindowUnit: "days" }, t)).toBe(`−∞ → +7 ${labels["sd.timeUnit.days"]}`);
    expect(windowText({ ...v, timeWindowStart: undefined, timeWindowEnd: undefined }, t)).toBe("");
  });

  it("lists the data collection columns", () => {
    expect(html).toContain("<code>patient_id</code>");
  });
});

