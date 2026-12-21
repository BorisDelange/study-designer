import { formatReferenceCitation } from "./reference-utils";
import { documentLabels, documentProtocol } from "./document-view";
import { personAffiliation, professionLabel } from "./person";
import type { StudyProtocol } from "./types";
import { Document, Packer, Paragraph, TextRun, AlignmentType, TableOfContents, PageBreak } from "docx";
import { localizedLabel } from "./localized-labels";
import { fieldsPagesPlacement, localizedText, protocolTemplate, type ProtocolTemplate } from "./protocol-template";
import { fieldsPageOutput } from "./fields-output";
import { protocolView } from "./protocol-texts";
import { getConceptSetName } from "./concept-sets";
import { toSqlId } from "./data-collection";
import { conceptLine } from "./export-data";
import {
  FONT,
  FONT_SIZE,
  HEADING_COLOR,
  addTextContent,
  bulletItem,
  dataCell,
  emptyParagraph,
  fieldValueParagraph,
  heading1,
  heading2,
  heading3,
  textParagraph,
  wordTable,
  writeCriteria,
  writeFieldsPage,
  writeTitlePage,
  type WordChild,
} from "./export-word-parts";

/** The built-in sections the Word document writes, in its order: the template's own pages go among them. */
const WORD_SECTIONS = ["general-info", "context", "objectives", "data-sources", "concept-sets", "criteria", "sample-size", "variables", "missing-data", "analysis", "timeline", "regulatory", "references"];

/** The Word document's content: its title page and contents, then its sections, each where it starts. */
interface WordContent {
  heading: string;
  children: WordChild[];
  /** Each section's key (`general-info`, `page.<id>`…) and the index of its heading in `children`. */
  sections: { key: string; start: number }[];
}

/**
 * The Word document's frame: its font and size. No field is updated on opening, which would make
 * Word ask; the contents are written when the document is filled (`word-fields.ts`).
 */
function wordDocument(description: string, children: WordChild[]): Document {
  return new Document({
    creator: "Linkr Study Designer",
    description,
    styles: {
      default: {
        document: {
          run: { font: FONT, size: FONT_SIZE },
        },
      },
    },
    sections: [{
      properties: {},
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      children: children as any[],
    }],
  });
}

/**
 * The Word document's sections, each as the OOXML of its body (its heading left out), for a Word
 * export laid out as the app's document (`template-starter.ts`): `report.<key>`, which a
 * `[[@report.<key>]]` placeholder writes as it is. A section with nothing to write has none.
 * Each is written by the same frame as the whole document, so its lists and styles are the ones a
 * document made by `buildTemplateWordStarter` defines.
 */
export async function wordFragments(
  source: StudyProtocol,
  appT: (key: string) => string,
  locale = "fr",
  /** The tags the Word file uses: the template's own pages it does not place go in `report.other_pages`. */
  used: ReadonlySet<string> = new Set(),
): Promise<Record<string, string>> {
  const { default: PizZip } = await import("pizzip");
  const content = wordContent(source, appT, locale);
  const ooxml = async (children: WordChild[]) => {
    const zip = new PizZip(await Packer.toArrayBuffer(wordDocument("", children)));
    const xml = zip.file("word/document.xml")?.asText() ?? "";
    return xml.match(/<w:body>([\s\S]*?)<w:sectPr[\s\S]*<\/w:body>/)?.[1] ?? "";
  };
  const out: Record<string, string> = {};
  const others: WordChild[] = [];
  for (const [i, s] of content.sections.entries()) {
    const end = content.sections[i + 1]?.start ?? content.children.length;
    const body = content.children.slice(s.start + 1, end);
    if (!body.length) continue;
    const inner = await ooxml(body);
    if (inner.trim()) out[`report.${s.key}`] = inner;
    // A page of the template's own the file does not place: with its heading, among the others.
    if (s.key.startsWith("page.") && !used.has(`report.${s.key}`)) others.push(...content.children.slice(s.start, end));
  }
  if (others.length) out["report.other_pages"] = await ooxml(others);
  // The title page's line of authors, as the document writes it.
  const authors = documentProtocol(protocolView(source, locale)).generalInfo.authors.map((a) => `${a.firstName} ${a.lastName}`.trim()).filter(Boolean);
  if (authors.length) out["report.authors_line"] = authors.join(", ");
  return out;
}

/** The label each of the document's sections is titled with. */
const WORD_SECTION_LABELS: Record<string, string> = {
  "general-info": "sd.nav.generalInfo",
  context: "sd.nav.context",
  objectives: "sd.nav.objectives",
  "data-sources": "sd.nav.dataSources",
  "concept-sets": "sd.nav.conceptSets",
  criteria: "sd.nav.criteria",
  "sample-size": "sd.nav.sampleSize",
  variables: "sd.nav.variables",
  "missing-data": "sd.nav.missingData",
  analysis: "sd.nav.analysis",
  timeline: "sd.nav.timeline",
  regulatory: "sd.nav.regulatory",
  references: "sd.nav.references",
};

/**
 * Every section a protocol on this template can have in the Word document, in its order, the
 * template's own pages among the app's (each after the app's section before it), titled as the
 * document titles them.
 */
export function wordSlots(template: ProtocolTemplate, appT: (key: string) => string, locale: string): { tag: string; title: string }[] {
  const t = documentLabels(appT, template, locale);
  const placement = fieldsPagesPlacement(template, WORD_SECTIONS);
  const own = (anchor: string) => (placement.get(anchor) ?? []).map((p) => ({ tag: `report.page.${p.id}`, title: localizedText(p.label, locale) || p.id }));
  return [...own(""), ...WORD_SECTIONS.flatMap((id) => [{ tag: `report.${id}`, title: t(WORD_SECTION_LABELS[id]) }, ...own(id)])];
}

/** Each Word section's title in the page's language (`report.<key>.title`), the template's names kept. */
export function wordTitleTags(template: ProtocolTemplate, appT: (key: string) => string, locale: string): Record<string, string> {
  return Object.fromEntries(wordSlots(template, appT, locale).map((s) => [`${s.tag}.title`, s.title]));
}

/** A paragraph holding one placeholder: a section's start or end (dropped when filled), or its raw body. */
function tagParagraph(text: string): Paragraph {
  return new Paragraph({ children: [new TextRun({ text, font: FONT, size: FONT_SIZE })] });
}

/**
 * A Word export laid out as the app's Word document: its title page (the acronym and title, the
 * study type, version and status, the authors), the contents, then each section the template can
 * hold, its heading's title in the page's language (`[[report.<key>.title]]`; the labels too,
 * `[[report.label.*]]`) and its body the document's (`[[@report.<key>]]`, its OOXML,
 * `wordFragments`), the section left out with nothing to write. Every placeholder is one run, so
 * Word shows it whole. To download, adapt in Word and put back.
 */
export function buildWordStarter(template: ProtocolTemplate, appT: (key: string) => string, locale: string): Promise<ArrayBuffer> {
  const run = (text: string, opts: { bold?: boolean; italics?: boolean; size?: number; color?: string } = {}) => new TextRun({ text, font: FONT, size: opts.size ?? FONT_SIZE, ...opts });
  const meta = (label: string, tag: string) =>
    new Paragraph({
      children: [run(`[[#${tag}]]`), run(`${label}: `, { bold: true, color: "6B7280" }), run(`[[${tag}]]`, { color: "374151" }), run(`[[/${tag}]]`)],
      alignment: AlignmentType.CENTER,
      spacing: { after: 40 },
    });
  const children: WordChild[] = [
    new Paragraph({
      children: [run("[[#acronym]]", { size: 52 }), run("[[acronym]] — ", { size: 52, bold: true, color: HEADING_COLOR }), run("[[/acronym]]", { size: 52 }), run("[[title]]", { size: 52, bold: true, color: HEADING_COLOR })],
      alignment: AlignmentType.CENTER,
      spacing: { before: 2400, after: 200 },
    }),
    meta("[[report.label.study_type]]", "study_type"),
    meta("[[report.label.version]]", "version"),
    meta("[[report.label.status]]", "status"),
    emptyParagraph(),
    new Paragraph({ children: [run("[[report.authors_line]]", { italics: true, color: "6B7280" })], alignment: AlignmentType.CENTER, spacing: { after: 200 } }),
    new Paragraph({ children: [new PageBreak()] }),
    // Its alias is no text of the page: the same in every language.
    new TableOfContents("TOC", { hyperlink: true, headingStyleRange: "1-2", beginDirty: false }),
    new Paragraph({ children: [new PageBreak()] }),
    ...wordSlots(template, appT, locale).flatMap((slot) => [tagParagraph(`[[#${slot.tag}]]`), heading1(`[[${slot.tag}.title]]`), tagParagraph(`[[@${slot.tag}]]`), tagParagraph(`[[/${slot.tag}]]`)]),
    // The pages the template gets later, at the end.
    tagParagraph("[[@report.other_pages]]"),
  ];
  return Packer.toArrayBuffer(wordDocument(localizedText(template.name, locale), children));
}

function wordContent(
  source: StudyProtocol,
  appT: (key: string) => string,
  locale: string,
): WordContent {
  // Its free texts in that language (`protocol-texts.ts`); what its template holds, under the names it gives (`document-view.ts`).
  const protocol = documentProtocol(protocolView(source, locale));
  const t = documentLabels(appT, protocolTemplate(protocol), locale);
  const { generalInfo: gi, context, objectives, criteria, variables, analysis, timeline, dataSources, regulatory, sampleSize, missingData, references, anchors, conceptSets } = protocol;

  const children: WordChild[] = [];
  const sections: WordContent["sections"] = [];
  /** A section starts: its heading, where it is. */
  const begin = (key: string, title: string) => {
    sections.push({ key, start: children.length });
    children.push(heading1(title));
  };
  // The template's own pages, each after the built-in section before it in the template.
  const placement = fieldsPagesPlacement(protocolTemplate(protocol), WORD_SECTIONS);
  const emitPages = (anchor: string) =>
    (placement.get(anchor) ?? []).forEach((p) => {
      const out = fieldsPageOutput(p, protocol.fields, t, locale, protocol.budget);
      if (!out) return;
      begin(`page.${p.id}`, out.title);
      writeFieldsPage(out, children);
    });
  const anchorName = (id: string) => {
    const a = anchors.find((x) => x.id === id);
    return (a && localizedLabel(a, "name", locale)) || id;
  };

  const heading = gi.acronym ? `${gi.acronym} — ${gi.title}` : gi.title;
  writeTitlePage(gi, heading, children, t);

  emitPages("");

  // ── General Information ──
  begin("general-info", t("sd.nav.generalInfo"));

  if (gi.authors.length > 0) {
    children.push(heading2(t("sd.general.authors")));
    const head = [t("sd.generalInfo.authorName"), t("sd.generalInfo.authorRole"), t("sd.generalInfo.authorProfession"), t("sd.generalInfo.authorInstitution"), t("sd.generalInfo.authorEmail"), "ORCID"];
    const rows = gi.authors.map((a) => [[a.title, a.firstName, a.lastName].map((x) => x?.trim()).filter(Boolean).join(" "), a.role, professionLabel(a, t, locale), personAffiliation(a, locale), a.email, a.orcid].map((c) => dataCell(c ?? "")));
    children.push(wordTable(head, rows));
    children.push(emptyParagraph());
  }

  if (gi.studyObjective) {
    const objLabel = gi.studyObjective === "other" && gi.studyObjectiveOther ? gi.studyObjectiveOther : t(`sd.studyObjective.${gi.studyObjective}`);
    children.push(fieldValueParagraph(t("sd.generalInfo.studyObjective"), objLabel));
  }
  if (gi.startDate || gi.endDate) {
    children.push(fieldValueParagraph(t("sd.general.period"), `${gi.startDate || "?"} — ${gi.endDate || "?"}`));
  }
  children.push(emptyParagraph());

  emitPages("general-info");

  // ── Context ──
  if (context.content) {
    begin("context", t("sd.nav.context"));
    addTextContent(context.content, children);
  }

  emitPages("context");

  // ── Objectives ──
  if (objectives.primaryObjective || objectives.secondaryObjectives.length > 0) {
    begin("objectives", t("sd.nav.objectives"));
    if (objectives.primaryObjective) {
      children.push(heading2(t("sd.objectives.primaryObjective")));
      addTextContent(objectives.primaryObjective, children);
    }
    if (objectives.primaryEndpoint) {
      children.push(heading2(t("sd.objectives.primaryEndpoint")));
      addTextContent(objectives.primaryEndpoint, children);
    }
    if (objectives.secondaryObjectives.length > 0) {
      children.push(heading2(t("sd.objectives.secondaryObjectives")));
      objectives.secondaryObjectives.forEach((o) => children.push(bulletItem(o)));
      children.push(emptyParagraph());
    }
    if (objectives.secondaryEndpoints.length > 0) {
      children.push(heading2(t("sd.objectives.secondaryEndpoints")));
      objectives.secondaryEndpoints.forEach((e) => children.push(bulletItem(e)));
      children.push(emptyParagraph());
    }
  }

  emitPages("objectives");

  // ── Data Sources ──
  if (dataSources.description || dataSources.studyDesign) {
    begin("data-sources", t("sd.nav.dataSources"));
    if (dataSources.studyDesign) {
      children.push(fieldValueParagraph(t("sd.dataSources.studyDesign"), t(`sd.dataSources.${dataSources.studyDesign}`)));
    }
    if (dataSources.description) {
      children.push(emptyParagraph());
      addTextContent(dataSources.description, children);
    }
  }

  emitPages("data-sources");

  // ── Concept Sets ──
  if (conceptSets.length > 0) {
    begin("concept-sets", t("sd.nav.conceptSets"));
    conceptSets.forEach((cs) => {
      children.push(heading3(getConceptSetName(cs, locale) || cs.name));
      if (cs.metadata?.description) addTextContent(cs.metadata.description, children);
      cs.expression.items.forEach((item) => children.push(bulletItem(conceptLine(item.concept))));
      children.push(emptyParagraph());
    });
  }

  emitPages("concept-sets");

  // ── Criteria ──
  if (criteria.children.length > 0) {
    begin("criteria", t("sd.nav.criteria"));
    writeCriteria(criteria, children, t);
    children.push(emptyParagraph());
  }

  emitPages("criteria");

  // ── Sample Size ──
  if (sampleSize.content) {
    begin("sample-size", t("sd.nav.sampleSize"));
    addTextContent(sampleSize.content, children);
  }

  emitPages("sample-size");

  // ── Variables (table) ──
  if (variables.length > 0) {
    begin("variables", t("sd.nav.variables"));
    const sorted = [...variables].sort((a, b) => a.order - b.order);
    const rows = sorted.map((v) => {
      const window = v.timeWindowStart != null || v.timeWindowEnd != null ? `${v.timeWindowStart ?? "∞"} → ${v.timeWindowEnd ?? "∞"} ${t(`sd.timeUnit.${v.timeWindowUnit}`)}` : "";
      return [
        v.sqlId || toSqlId(v.name),
        localizedLabel(v, "name", locale),
        v.dataType ? t(`sd.dataType.${v.dataType}`) : "",
        v.unit,
        v.temporalAnchor ? anchorName(v.temporalAnchor) : "",
        window,
        v.aggregateFunction ? t(`sd.agg.${v.aggregateFunction}`) : "",
      ].map((c) => dataCell(c ?? ""));
    });
    const head = ["sd.variables.identifier", "sd.variables.name", "sd.variables.dataType", "sd.variables.unit", "sd.variables.temporalAnchor", "sd.variables.timeWindow", "sd.variables.aggregateFunction"].map(t);
    children.push(wordTable(head, rows));
    children.push(emptyParagraph());
  }

  emitPages("variables");

  // ── Missing Data ──
  if (missingData.content) {
    begin("missing-data", t("sd.nav.missingData"));
    addTextContent(missingData.content, children);
  }

  emitPages("missing-data");

  // ── Analysis ──
  if (analysis.analyses.length > 0 || analysis.software) {
    begin("analysis", t("sd.nav.analysis"));
    if (analysis.analyses.length > 0) {
      const sorted = [...analysis.analyses].sort((a, b) => a.order - b.order);
      sorted.forEach((item) => {
        children.push(heading2(localizedLabel(item, "name", locale)));
        children.push(fieldValueParagraph(t("sd.analysis.analysisType"), t(`sd.analysis.type.${item.type}`)));
        if (item.endpointType) {
          children.push(fieldValueParagraph(t("sd.analysis.endpointType"), t(`sd.analysis.endpointType.${item.endpointType}`)));
        }
        const description = localizedLabel(item, "description", locale);
        if (description) {
          addTextContent(description, children);
        }
        if (item.outcomeVariableId) {
          const v = variables.find((vr) => vr.id === item.outcomeVariableId);
          if (v) children.push(fieldValueParagraph(t("sd.analysis.outcome"), localizedLabel(v, "name", locale)));
        }
        if (item.covariateVariableIds.length > 0) {
          const names = item.covariateVariableIds
            .map((id) => variables.find((vr) => vr.id === id))
            .map((vr) => (vr ? localizedLabel(vr, "name", locale) : ""))
            .filter(Boolean);
          if (names.length > 0) children.push(fieldValueParagraph(t("sd.analysis.covariates"), names.join(", ")));
        }
        children.push(emptyParagraph());
      });
    }
    if (analysis.software) {
      children.push(heading2(t("sd.analysis.software")));
      addTextContent(analysis.software, children);
    }
  }

  emitPages("analysis");

  // ── Timeline ──
  if (timeline.phases.length > 0) {
    begin("timeline", t("sd.nav.timeline"));
    const sorted = [...timeline.phases].sort((a, b) => a.order - b.order);
    const rows = sorted.map((p) => [localizedLabel(p, "name", locale), p.startDate, p.endDate, localizedLabel(p, "description", locale)].map((c) => dataCell(c ?? "")));
    children.push(wordTable(["sd.timeline.phaseName", "sd.general.startDate", "sd.general.endDate", "sd.variables.description"].map(t), rows));
    children.push(emptyParagraph());
  }

  emitPages("timeline");

  // ── Regulatory ──
  if (regulatory.regulatoryProcedures) {
    begin("regulatory", t("sd.nav.regulatory"));
    addTextContent(regulatory.regulatoryProcedures, children);
  }

  emitPages("regulatory");

  // ── References ──
  if (references.length > 0) {
    begin("references", t("sd.nav.references"));
    references.forEach((r, i) => {
      const citation = formatReferenceCitation(r, protocol.citationStyle);
      children.push(textParagraph(`${i + 1}. ${citation}`));
    });
    children.push(emptyParagraph());
  }

  emitPages("references");

  return { heading, children, sections };
}
