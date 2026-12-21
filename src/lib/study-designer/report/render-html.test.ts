import { markdownToHtml } from "./markdown-html";
import { describe, expect, it } from "vitest";
import { getStudyDesignerLabels } from "@/lib/i18n";
import { createDefaultProtocol } from "../defaults";
import { createExampleProtocol } from "../example-study";
import { newBadgeCategory } from "../badge-categories";
import type { CriterionNode, StudyProtocol } from "../types";
import { describeCriterion } from "./describe-criteria";
import { numericCell, renderProtocolHtml } from "./render-html";
import { protocolInLanguage } from "../localized-labels";
import { anchorTimelineFigures, anchorTimelineSvgs, ROWS_PER_FIGURE, ROWS_PER_FIGURE_LANDSCAPE, TIMELINE_WIDTH_LANDSCAPE, windowText } from "./anchor-timeline";
import { LANDSCAPE_ELEMENTS, landscapeCandidates } from "./report-options";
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

  it("prints a badge of a declared category in two tones, the category in the page's language", () => {
    const p = createExampleProtocol();
    p.badges = [
      { id: "b1", label: "Phase::III", color: "violet" },
      { id: "b2", label: "Unknown::x", color: "blue" },
    ];
    const categories = [newBadgeCategory("cat-phase", { fr: "Stade", en: "Phase" }, "green")];
    const out = renderProtocolHtml(p, t, { ...opts, badgeCategories: categories });
    expect(out).toContain('<span class="badge badge-scoped badge-green"><span class="badge-scope">Stade</span><span class="badge-value">III</span></span>');
    // A prefix no category declares stays the plain label.
    expect(out).toContain('<span class="badge badge-blue">Unknown::x</span>');
    expect(renderProtocolHtml(p, t, opts)).toContain('<span class="badge badge-violet">Phase::III</span>');
  });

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
    p.timeline.phases[0] = { ...p.timeline.phases[0], description: "**Ethics** first", translations: undefined };
    expect(renderProtocolHtml(p, t, opts)).toContain("<strong>Ethics</strong> first");
  });

  it("lists the authors with their role, affiliations, e-mail and ORCID", () => {
    const out = renderProtocolHtml(longReportProtocol(), t, opts);
    expect(out).toContain("Principal investigator");
    expect(out).toContain('<div class="author-affiliation">Department of intensive care medicine, Hospital number 0</div>');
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
    expect(anchorTimelineSvgs(p.anchors, p.variables, t, { width: TIMELINE_WIDTH_LANDSCAPE })).toHaveLength(Math.ceil(anchored / ROWS_PER_FIGURE_LANDSCAPE));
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

  it("puts a variable's description on a full-width row under it, in the report's language", () => {
    const p = createExampleProtocol();
    const out = renderProtocolHtml(p, t, opts);
    expect(out).toContain(`<tr class="detail"><td colspan="7">Âge à l&#39;admission à l&#39;hôpital</td></tr>`);
    // The row before it is marked, and the name cell no longer holds the description.
    expect(out).toMatch(/<tr class="has-detail"><td>Âge<div class="cell-sub">[^<]*<code>age<\/code><\/div><\/td>/);
    const en = renderProtocolHtml(p, t, { ...opts, locale: "en" });
    expect(en).toContain(`<tr class="detail"><td colspan="7">Age at hospital admission</td></tr>`);
    const noDescription = { ...p, variables: p.variables.map((v) => ({ ...v, description: "", translations: undefined })) };
    expect(renderProtocolHtml(noDescription, t, opts)).not.toMatch(/<tr class="detail"><td colspan="7">/);
  });

  it("writes the anchors, analyses and phases in the report's language", () => {
    const p = createExampleProtocol();
    const fr = renderProtocolHtml(p, t, opts);
    for (const label of ["Admission à l&#39;hôpital", "Premier lactate artériel", "Modèle de prédiction de la mortalité", "Analyse statistique", "Rédaction et diffusion"]) {
      expect(fr).toContain(label);
    }
    expect(fr).not.toContain("Mortality prediction model");
    const en = renderProtocolHtml(p, t, { ...opts, locale: "en" });
    for (const label of ["Hospital admission", "First arterial lactate", "Mortality prediction model", "Statistical analysis"]) {
      expect(en).toContain(label);
    }
    expect(en).not.toContain("Analyse statistique");
  });

  it("puts a concept set's description on a full-width row under it", () => {
    const p = createExampleProtocol();
    p.conceptSets[0].metadata = { ...p.conceptSets[0].metadata, description: "A long description of the set" };
    expect(renderProtocolHtml(p, t, opts)).toContain('<tr class="detail"><td colspan="5">A long description of the set</td></tr>');
  });

  it("starts every section on a new page when asked", () => {
    const flowing = html.match(/<section class="new"/g) ?? [];
    expect(flowing).toHaveLength(1); // the appendix only
    const out = renderProtocolHtml(createExampleProtocol(), t, { ...opts, layout: { sectionPageBreak: true } });
    const sections = out.match(/<section( class="new")? style=/g) ?? [];
    expect((out.match(/<section class="new"/g) ?? []).length).toBe(sections.length);
  });

  it("marks the elements picked for landscape pages, and nothing else", () => {
    const p = longReportProtocol();
    const keys = landscapeCandidates(p).map((c) => c.key);
    expect(keys).toEqual(LANDSCAPE_ELEMENTS.map((e) => e.key));
    expect(html).not.toContain('data-landscape="');
    const out = renderProtocolHtml(p, t, { ...opts, layout: { landscape: [...keys, "removed-element"] } });
    for (const key of keys) expect(out).toContain(`data-landscape="${key}"`);
    expect(out).not.toContain("removed-element");
    expect(out).toMatch(/<div class="table-block vars" data-landscape="variables-table">/);
    expect(out).toMatch(/<div class="figure gantt" data-landscape="gantt">/);
    // The timeline is drawn wider on a landscape page, so its rows stay as tall.
    expect(out).toContain(`viewBox="0 0 ${TIMELINE_WIDTH_LANDSCAPE} `);
    expect(out).toContain("@page landscape { size:A4 landscape;");
  });

  it("offers landscape only for the elements a protocol has", () => {
    expect(landscapeCandidates(createDefaultProtocol()).map((c) => c.key)).toEqual(["data-collection-table"]);
  });

  it("gives the anchor timeline a hover tooltip, kept out of print", () => {
    // The labels the French report shows.
    const p = protocolInLanguage(createExampleProtocol(), "fr");
    const out = renderProtocolHtml(p, t, opts);
    const tips = [...out.matchAll(/<g class="tl-(row|anchor)" data-tip="([^"]*)"/g)].map((m) => ({
      kind: m[1],
      rows: JSON.parse(m[2].replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&")) as [string, string][],
    }));
    const lactate = p.variables.find((v) => v.temporalAnchor && windowText(v, t))!;
    const row = tips.find((x) => x.kind === "row" && x.rows[0][1] === lactate.name)!;
    expect(row.rows).toContainEqual([labels["sd.variables.timeWindow"], windowText(lactate, t)]);
    expect(row.rows).toContainEqual([labels["sd.variables.temporalAnchor"], p.anchors.find((a) => a.id === lactate.temporalAnchor)!.name]);
    const anchor = tips.find((x) => x.kind === "anchor")!;
    expect(anchor.rows).toContainEqual([labels["sd.variables.description"], p.anchors[0].description]);
    expect(out).toContain('closest(".tl-figure [data-tip]")');
    expect(out).toContain("@media print { .rpt-tip { display:none !important; } }");
  });

  it("gives the names a timeline figure cuts short in full under it", () => {
    const p = longReportProtocol();
    const [first] = anchorTimelineFigures(p.anchors, p.variables, t);
    const longVar = p.variables[0].name;
    const longAnchor = p.anchors[0].name;
    expect(longVar.length).toBeGreaterThan(30);
    // Anchors first (they head the figure), then the variables, numbered in turn.
    // Seven anchors leave little room: every anchor name is cut here.
    expect(first.notes.slice(0, p.anchors.length)).toEqual(p.anchors.map((a) => a.name));
    expect(first.notes).toContain(longVar);
    expect(first.notes).not.toContain(p.variables[1].name);
    expect(first.svg).toContain(`font-weight="600">${first.notes.indexOf(longVar) + 1}</tspan>`);
    const out = renderProtocolHtml(p, t, opts);
    // The notes sit inside the figure's block, so the pagination keeps them together.
    expect(out).toMatch(new RegExp(`<div class="figure tl-figure"><svg[^]*?</svg><ol class="tl-notes"><li><span class="tl-ref">1</span>${longAnchor}</li>`));
    expect(out).toContain(`<span class="tl-ref">${first.notes.indexOf(longVar) + 1}</span>${longVar}</li>`);
    // A figure whose names all fit has no notes.
    const example = createExampleProtocol();
    expect(anchorTimelineFigures(example.anchors, example.variables, t).flatMap((f) => f.notes)).toEqual(["Lactate (max, H0–H6 after first)"]);
    example.variables = example.variables.map((v) => ({ ...v, name: v.name.slice(0, 20), translations: undefined }));
    expect(anchorTimelineFigures(example.anchors, example.variables, t).every((f) => f.notes.length === 0)).toBe(true);
    expect(renderProtocolHtml(example, t, { ...opts, locale: "en" })).not.toContain('<ol class="tl-notes">');
  });
});

describe("report: attachments", () => {
  const png = "data:image/png;base64,iVBORw0KGgo=";

  it("embeds an attached image a text shows, and leaves other addresses checked", () => {
    expect(markdownToHtml("![Flow](attachments/flow.png)", (name) => (name === "flow.png" ? png : undefined))).toContain(`src="${png}"`);
    // Without the file, the address stays as written; a data: address typed by hand is dropped.
    expect(markdownToHtml("![Flow](attachments/flow.png)")).toContain('src="attachments/flow.png"');
    expect(markdownToHtml(`![x](${png})`)).not.toContain("data:image");
  });

  it("lists the attachments with their description in the report's language", () => {
    // One value per text, as written here (the example's French and English set aside).
    const p: StudyProtocol = { ...createExampleProtocol(), texts: undefined };
    p.context = { ...p.context, content: "![Flow](attachments/flow.png)" };
    p.attachments = [
      { id: "a", fileName: "flow.png", mimeType: "image/png", size: 2048, description: "Flow chart", translations: { fr: { description: "Diagramme de flux" }, en: { description: "Flow chart" } }, createdAt: "2026-01-01T00:00:00Z" },
    ];
    const html = renderProtocolHtml(p, t, { ...opts, attachmentUrls: { "flow.png": png } });
    expect(html).toContain(`src="${png}"`);
    expect(html).toContain(labels["sd.nav.attachments"]);
    expect(html).toContain("<strong>flow.png</strong> (2 Ko) : Diagramme de flux");
    // The next report, without images, does not keep this one's.
    expect(renderProtocolHtml(p, t, opts)).not.toContain(png);
  });
});

describe("report: numeric cells", () => {
  it("write what an amount is per under it, so a narrow column does not cut it off", () => {
    expect(numericCell("€2,000.00 / attendance")).toBe('€2,000.00<div class="cell-sub">/ attendance</div>');
    expect(numericCell("€4,000.00")).toBe("€4,000.00");
    expect(numericCell("<b> / x")).toBe('&lt;b&gt;<div class="cell-sub">/ x</div>');
  });
});
