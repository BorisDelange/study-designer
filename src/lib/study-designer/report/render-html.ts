/**
 * The protocol as one self-contained HTML report: inline CSS, the Linkr mark and
 * the icons inlined, no network request. It opens the same offline or as an e-mail
 * attachment, and its stylesheet lays it out on A4, so printing it ("Save as PDF")
 * is how the PDF export is made (print.ts).
 *
 * Same shape as Linkr's cohort report (lib/cohort-report/render-html.ts): a pure
 * function from the data and `t` to a string, so it is unit tested.
 *
 * The sections follow the app's sidebar, in its groups and colours (the protocol's template, `protocol-template.ts`).
 * Every block is something the pagination script can place whole or split (lists by
 * item, tables by row, the anchor timeline by figure), so nothing is cut mid-way:
 * see report-template.ts and docs/architecture.md.
 */
import { documentLabels, documentProtocol } from "../document-view";
import type { ConceptSet, CriteriaTreeNode, ProtocolBadge, StudyProtocol } from "../types";
import { describeBadge, type BadgeCategory } from "../badge-categories";
import { formatReferenceCitation } from "../reference-utils";
import { getConceptSetName } from "../concept-sets";
import { dataCollectionColumnLabel } from "../data-collection";
import { fieldsPagesPlacement, localizedText, protocolTemplate, sectionHex, type FieldsTemplateSection, type ProtocolTemplate } from "../protocol-template";
import { fieldsPageOutput, type PageOutput } from "../fields-output";
import type { SectionId } from "../types";
import { anchorTimelineFigures, ANCHOR_PALETTE, orderedAnchors, TIMELINE_WIDTH_LANDSCAPE, windowText } from "./anchor-timeline";
import { describeCriterion } from "./describe-criteria";
import { markdownToHtml } from "./markdown-html";
import { formatFileSize } from "../attachments";
import { licenseName } from "../protocol-summary";
import { personAffiliations, personText, professionLabel } from "../person";
import { GROUP_HEX, icon, type ReportIcon } from "./report-icons";
import { LINKR_LOGO_SVG, PAGINATE_SCRIPT, REPORT_STYLE, TOOLTIP_SCRIPT } from "./report-template";
import { ganttPhases, type LandscapeElementKey, type ReportLayout } from "./report-options";
import { localizedLabel, protocolInLanguage } from "../localized-labels";
import { protocolView } from "../protocol-texts";

type T = (key: string) => string;

export interface ReportOptions {
  locale: string;
  /** When the report was made, shown on the cover and in the page header. */
  generatedAt: Date;
  appVersion: string;
  /** Page layout chosen before the export (report-options.ts); portrait, sections flowing, when omitted. */
  layout?: ReportLayout;
  /** The declared badge categories (Settings > Badges): a badge of one prints in two tones, as in the app. */
  badgeCategories?: BadgeCategory[];
  /**
   * The attached images, by file name, as `data:` addresses: the report is one file, so an
   * image a text shows is embedded in it. Other attachments are listed, not embedded.
   */
  attachmentUrls?: Record<string, string>;
}

/** The attached images of the report being written (`ReportOptions.attachmentUrls`). */
let reportAttachmentUrls: Record<string, string> = {};
const attachmentUrl = (fileName: string) => reportAttachmentUrls[fileName];

/** A cover badge: its category filled and its value outlined when it has one (`Phase::III`), else its label. */
function badgeHtml(badge: ProtocolBadge, categories: BadgeCategory[], locale: string): string {
  const shown = describeBadge(badge.label, categories, locale);
  if (!shown.category) return `<span class="badge badge-${esc(badge.color)}">${esc(badge.label)}</span>`;
  return `<span class="badge badge-scoped badge-${esc(shown.category.color)}"><span class="badge-scope">${esc(shown.categoryLabel)}</span><span class="badge-value">${esc(shown.value)}</span></span>`;
}

export function escapeHtml(s: string | null | undefined): string {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
const esc = escapeHtml;

/** A citation as the reference formatter writes it, where `*x*` marks a journal in italics. */
function citationHtml(text: string | undefined): string {
  return esc(text).replace(/\*([^*]+)\*/g, "<em>$1</em>");
}

/**
 * A rich-text field, as the app's Markdown editor stores it. Its blocks are the
 * container's children, which the pagination script places one by one (`.md`).
 */
function md(text: string | undefined, cls = ""): string {
  const html = markdownToHtml(text ?? "", attachmentUrl);
  return html ? `<div class="md${cls ? ` ${cls}` : ""}">${html}</div>` : "";
}

/** A short rich-text field inside a table cell or a card: its paragraphs without the page's margins. */
function mdCompact(text: string | undefined): string {
  const html = markdownToHtml(text ?? "", attachmentUrl);
  return html ? `<div class="md-compact">${html}</div>` : "";
}

function formatDate(iso: string, locale: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString(locale, { day: "numeric", month: "long", year: "numeric" });
}

/**
 * `detail` gives a row a second, full-width row under it (`tr.detail`, a long
 * description), so the other columns stay narrow; the pagination keeps the two
 * together. `landscape` marks the block for a landscape page (`data-landscape`).
 */
function tableBlock(
  note: string,
  head: string[],
  rows: string[][],
  opts: { dense?: boolean; widths?: number[]; cls?: string; rowClass?: (i: number) => string; detail?: (i: number) => string; landscape?: string; numeric?: number[] } = {},
): string {
  const num = (j: number) => (opts.numeric?.includes(j) ? ' class="num"' : "");
  const cols = opts.widths ? `<colgroup>${opts.widths.map((w) => `<col style="width:${w}%">`).join("")}</colgroup>` : "";
  const body = rows
    .map((r, i) => {
      const detail = opts.detail?.(i) ?? "";
      const cls = [opts.rowClass?.(i) ?? "", detail ? "has-detail" : ""].filter(Boolean).join(" ");
      const row = `<tr${cls ? ` class="${cls}"` : ""}>${r.map((c, j) => `<td${num(j)}>${c}</td>`).join("")}</tr>`;
      return detail ? `${row}<tr class="detail"><td colspan="${head.length}">${detail}</td></tr>` : row;
    })
    .join("");
  return `<div class="table-block${opts.cls ? ` ${opts.cls}` : ""}"${landscapeAttr(opts.landscape)}>${note ? `<p class="table-note">${esc(note)}</p>` : ""}<table class="rpt-table${opts.dense ? " dense" : ""}">${cols}<thead><tr>${head
    .map((h, j) => `<th${num(j)}>${esc(h)}</th>`)
    .join("")}</tr></thead><tbody>${body}</tbody></table></div>`;
}

/**
 * A numeric cell. An amount per something (a budget line's "€2,000.00 / attendance") writes what
 * it is per on a line under it: a numeric cell never wraps, and in a narrow column the end of the
 * line was cut off.
 */
export function numericCell(text: string): string {
  const i = text.indexOf(" / ");
  return i < 0 ? esc(text) : `${esc(text.slice(0, i))}<div class="cell-sub">${esc(text.slice(i + 1))}</div>`;
}

/** Marks a block for a landscape page of its own; the pagination script reads it. */
function landscapeAttr(key: string | undefined): string {
  return key ? ` data-landscape="${esc(key)}"` : "";
}

/**
 * The template's own pages written in, put among the report's sections: each after the
 * built-in section before it in the template (the authors stand for General information).
 */
function placeFieldsPages(sections: Section[], protocol: StudyProtocol, t: T, lang: string): void {
  const template = protocolTemplate(protocol);
  const anchorOf = (s: Section) => (s.id === "authors" ? "general-info" : s.id);
  const placement = fieldsPagesPlacement(template, sections.map(anchorOf));
  const page = (p: FieldsTemplateSection): Section[] => {
    const out = fieldsPageOutput(p, protocol.fields, t, lang, protocol.budget);
    return out ? [{ id: out.id, title: out.title, icon: "document", body: fieldsPageBody(out), own: true }] : [];
  };
  const placed: Section[] = (placement.get("") ?? []).flatMap(page);
  sections.forEach((s, i) => {
    placed.push(s);
    const id = anchorOf(s);
    // After the last section of that id.
    if (sections.slice(i + 1).some((x) => anchorOf(x) === id)) return;
    placed.push(...(placement.get(id) ?? []).flatMap(page));
  });
  sections.splice(0, sections.length, ...placed);
}

/** A template page's written fields: a tab's name as a sub-heading, each field under its label. */
function fieldsPageBody(out: PageOutput): string {
  return out.parts
    .map((part) => {
      const fields = part.fields
        .map((f) => {
          const label = `<div class="field-k">${esc(f.label)}</div>`;
          if (f.kind === "markdown") return `<div class="field">${label}${md(f.text)}</div>`;
          if (f.kind === "list") return `<div class="field">${label}<ol class="num-list">${f.items.map((x) => `<li>${esc(x)}</li>`).join("")}</ol></div>`;
          if (f.kind === "table") return `<div class="field field-table">${label}${tableBlock("", f.headers, f.rows.map((r) => r.map((c, j) => (f.numeric?.includes(j) ? numericCell(c) : esc(c)))), { numeric: f.numeric, rowClass: (i) => (f.strong?.includes(i) ? "total" : "") })}</div>`;
          return `<div class="field">${label}<p>${esc(f.text).replace(/\n/g, "<br>")}</p></div>`;
        })
        .join("");
      return (part.title ? h3(part.title) : "") + fields;
    })
    .join("");
}

/** A sub-heading with the section's colour, kept with what follows it. */
function h3(title: string): string {
  return `<h3>${esc(title)}</h3>`;
}

// ── Criteria ──

function groupIntro(node: Extract<CriteriaTreeNode, { kind: "group" }>, t: T): string {
  const not = node.exclude ? `<span class="crit-op crit-not">${esc(t("sd.criteria.operatorNot"))}</span>` : "";
  const how = esc(t(node.operator === "OR" ? "sd.report.anyOf" : "sd.report.allOf"));
  const How = how.charAt(0).toUpperCase() + how.slice(1);
  return `${not}${node.label ? `<strong>${esc(node.label)}</strong> <span class="crit-how">— ${how}</span>` : `<span class="crit-how">${How}</span>`}`;
}

function criterionHtml(node: CriteriaTreeNode, t: T): string {
  if (node.kind === "group") {
    return `${groupIntro(node, t)}<ul>${node.children.map((c) => `<li>${criterionHtml(c, t)}</li>`).join("")}</ul>`;
  }
  const not = node.exclude ? `<span class="crit-op crit-not">${esc(t("sd.criteria.operatorNot"))}</span>` : "";
  return `${not}<span class="${node.enabled ? "" : "crit-off"}">${esc(describeCriterion(node, t))}</span>`;
}

/**
 * The criteria tree, one level unfolded: each top-level group is a heading and a
 * list, so a long group splits between pages item by item.
 */
function criteriaBlocks(root: Extract<CriteriaTreeNode, { kind: "group" }>, t: T): string {
  let out = `<p class="crit-root keep-next">${groupIntro(root, t)}</p>`;
  let loose: string[] = [];
  const flush = () => {
    if (loose.length) out += `<ul class="crit-tree">${loose.join("")}</ul>`;
    loose = [];
  };
  for (const child of root.children) {
    if (child.kind === "group") {
      flush();
      const tone = child.exclude ? " crit-block-out" : "";
      out += `<p class="crit-head keep-next${tone}">${groupIntro(child, t)}</p><ul class="crit-tree crit-block${tone}">${child.children.map((c) => `<li>${criterionHtml(c, t)}</li>`).join("")}</ul>`;
    } else {
      loose.push(`<li>${criterionHtml(child, t)}</li>`);
    }
  }
  flush();
  return out;
}

function conceptSetUses(set: ConceptSet, protocol: StudyProtocol, lang: string): string[] {
  const names: string[] = [];
  for (const v of protocol.variables) if (v.conceptSetId === set.id) names.push(localizedLabel(v, "name", lang));
  const walk = (n: CriteriaTreeNode) => {
    if (n.kind === "group") n.children.forEach(walk);
    else if (n.type === "concept" && (n.config as { conceptSetId?: string }).conceptSetId === set.id) names.push(describeCriterionName(n));
  };
  const describeCriterionName = (n: CriteriaTreeNode) => (n.kind === "criterion" ? (n.config as { eventTableLabel?: string }).eventTableLabel || set.name : "");
  walk(protocol.criteria);
  for (const a of protocol.anchors) if (a.variableEventConfig?.conceptSetId === set.id) names.push(a.name);
  return [...new Set(names.filter(Boolean))];
}

// ── The report ──

interface Section {
  /** A built-in page's id, a template page's id, or "authors" / "annex". */
  id: SectionId | "authors" | "annex" | (string & {});
  title: string;
  icon: ReportIcon;
  body: string;
  newPage?: boolean;
  /** A page of the template's own (its fields), not one of the app's. */
  own?: boolean;
}

/**
 * The report's sections as one page, as an export of the default template lays them out. No
 * screen offers it (a protocol's documents are its template's exports, `reportFragments` filling
 * their parts); the unit tests read the report's content through it.
 */
export function renderProtocolHtml(source: StudyProtocol, t: T, opts: ReportOptions): string {
  reportAttachmentUrls = opts.attachmentUrls ?? {};
  try {
    // What the protocol's template holds, under the names it gives (`document-view.ts`).
    const protocol = documentProtocol(source);
    return renderReport(protocol, documentLabels(t, protocolTemplate(protocol), opts.locale.slice(0, 2)), opts);
  } finally {
    reportAttachmentUrls = {};
  }
}

/** The report's parts: its sections (each a title, an icon, a colour and its body), and the cover's. */
interface ReportModel {
  sections: Section[];
  colorOf: (s: Section) => string;
  title: string;
  subtitle: string;
  studyType: string;
  description: string;
  authors: string[];
  identity: string;
  badges: string;
  meta: string;
  footer: string;
  lang: string;
}

function reportModel(source: StudyProtocol, t: T, opts: ReportOptions): ReportModel {
  // The labels written in each language (variables, anchors, analyses, phases) in the report's.
  const protocol = protocolInLanguage(protocolView(source, opts.locale), opts.locale);
  const { generalInfo: gi, context, objectives, criteria, variables, analysis, timeline, dataSources, regulatory, sampleSize, missingData, references, anchors, conceptSets } = protocol;
  const { locale } = opts;
  const landscapeKeys = new Set(opts.layout?.landscape ?? []);
  /** The element's key when it goes on a landscape page, else undefined. */
  const ls = (key: LandscapeElementKey) => (landscapeKeys.has(key) ? key : undefined);
  const lang = locale.slice(0, 2);
  const title = gi.acronym || gi.title || t("sd.export.untitled");
  const subtitle = gi.acronym && gi.title ? gi.title : "";
  const generated = opts.generatedAt.toLocaleDateString(locale, { day: "numeric", month: "long", year: "numeric" });
  const authorName = (a: { firstName: string; lastName: string }) => `${a.firstName} ${a.lastName}`.trim();
  const authors = gi.authors.map(authorName).filter(Boolean);
  const anchorName = (id: string) => anchors.find((a) => a.id === id)?.name || "";
  const varName = (id: string) => {
    const v = variables.find((x) => x.id === id);
    return v ? localizedLabel(v, "name", lang) : "";
  };
  const setName = (cs: ConceptSet) => getConceptSetName(cs, lang) || cs.name;
  const sortedVars = [...variables].sort((a, b) => a.order - b.order);

  const studyType = gi.studyType ? (gi.studyType === "other" && gi.studyTypeOther ? gi.studyTypeOther : t(`sd.studyType.${gi.studyType}`)) : "";
  const studyObjective = gi.studyObjective
    ? gi.studyObjective === "other" && gi.studyObjectiveOther ? gi.studyObjectiveOther : t(`sd.studyObjective.${gi.studyObjective}`)
    : "";
  const period = gi.startDate || gi.endDate ? `${formatDate(gi.startDate, locale) || "…"} → ${formatDate(gi.endDate, locale) || "…"}` : "";
  const unit = protocol.statisticalUnit
    ? t(`sd.criteria.statisticalUnit.${protocol.statisticalUnit}`) + (protocol.statisticalUnit === "event" && protocol.eventDescription ? ` — ${protocol.eventDescription}` : "")
    : "";

  const sections: Section[] = [];

  // ── Study ──
  if (gi.authors.length) {
    const cards = gi.authors.map((a) => {
      const sub = [professionLabel(a, t, lang), personText(a, "specialty", lang)].filter(Boolean).map(esc).join(" · ");
      const affiliations = personAffiliations(a, lang).map((x) => `<div class="author-affiliation">${esc(x)}</div>`).join("");
      const contact = [a.email ? `${icon("email", 11)} ${esc(a.email)}` : "", a.phone ? esc(a.phone) : "", a.orcid ? `<span class="orcid">ORCID</span> ${esc(a.orcid)}` : ""].filter(Boolean).join("<br>");
      return `<div class="author"><div class="author-name">${esc(authorName(a))}</div>${a.role ? `<div class="author-role">${esc(a.role)}</div>` : ""}${sub ? `<div class="author-sub">${sub}</div>` : ""}${affiliations}${contact ? `<div class="author-contact">${contact}</div>` : ""}</div>`;
    });
    // Two cards a row, three rows a block: a long list moves on to the next page between blocks.
    let body = "";
    for (let i = 0; i < cards.length; i += 6) body += `<div class="author-grid">${cards.slice(i, i + 6).join("")}</div>`;
    sections.push({ id: "authors", title: t("sd.generalInfo.authors"), icon: "authors", body });
  }

  if (context.content.trim()) sections.push({ id: "context", title: t("sd.nav.context"), icon: "context", body: md(context.content) });

  if (objectives.primaryObjective || objectives.primaryEndpoint || objectives.secondaryObjectives.some(Boolean) || objectives.secondaryEndpoints.some(Boolean)) {
    let body = "";
    if (objectives.primaryObjective || objectives.primaryEndpoint) {
      body += `<div class="callout callout-primary">${objectives.primaryObjective ? `<div class="callout-k">${icon("objectives", 13)} ${esc(t("sd.objectives.primaryObjective"))}</div>${mdCompact(objectives.primaryObjective)}` : ""}${
        objectives.primaryEndpoint ? `<div class="callout-k">${esc(t("sd.objectives.primaryEndpoint"))}</div>${mdCompact(objectives.primaryEndpoint)}` : ""
      }</div>`;
    }
    const list = (items: string[]) => `<ol class="num-list">${items.filter(Boolean).map((x) => `<li>${esc(x)}</li>`).join("")}</ol>`;
    if (objectives.secondaryObjectives.some(Boolean)) body += h3(t("sd.objectives.secondaryObjectives")) + list(objectives.secondaryObjectives);
    if (objectives.secondaryEndpoints.some(Boolean)) body += h3(t("sd.objectives.secondaryEndpoints")) + list(objectives.secondaryEndpoints);
    sections.push({ id: "objectives", title: t("sd.nav.objectives"), icon: "objectives", body });
  }

  // ── Population and data ──
  if (dataSources.description.trim()) {
    sections.push({ id: "data-sources", title: t("sd.nav.dataSources"), icon: "dataSources", body: md(dataSources.description) });
  }

  if (conceptSets.length) {
    const descriptions = conceptSets.map((cs) => cs.metadata?.description || cs.metadata?.translations?.[lang === "fr" ? "fr" : "en"]?.shortDescription || "");
    const rows = conceptSets.map((cs) => {
      const items = cs.expression.items;
      const excluded = items.filter((i) => i.isExcluded).length;
      const vocabularies = [...new Set(items.map((i) => i.concept.vocabularyId).filter(Boolean))].join(", ");
      const range = cs.retainedValueMin != null || cs.retainedValueMax != null ? `${cs.retainedValueMin ?? "…"} – ${cs.retainedValueMax ?? "…"}` : "";
      const retained = [cs.retainedUnitLabel || cs.retainedUnit || "", range].filter(Boolean).join(", ");
      return [
        esc(setName(cs)),
        `<span class="num">${items.length - excluded}</span>${excluded ? ` <span class="cell-sub-inline">(+${excluded} ${esc(t("sd.report.flagExcluded"))})</span>` : ""}`,
        esc(vocabularies),
        esc(retained),
        esc(conceptSetUses(cs, protocol, lang).join(", ")),
      ];
    });
    sections.push({
      id: "concept-sets",
      title: t("sd.nav.conceptSets"),
      icon: "conceptSets",
      body:
        tableBlock("", [t("sd.report.conceptSet"), t("sd.conceptSets.concepts"), t("sd.report.vocabularies"), t("sd.report.retained"), t("sd.report.usedBy")], rows, {
          dense: true,
          cls: "sets",
          widths: [30, 13, 17, 16, 24],
          detail: (i) => esc(descriptions[i]),
          landscape: ls("concept-sets-table"),
        }) +
        `<p class="figure-note"${landscapeAttr(ls("concept-sets-table"))}>${esc(t("sd.report.conceptsInAnnex"))}</p>`,
    });
  }

  if (criteria.children.length) {
    sections.push({ id: "criteria", title: t("sd.nav.criteria"), icon: "criteria", body: criteriaBlocks(criteria, t) });
  }

  if (variables.length || anchors.length) {
    let body = "";
    if (variables.length) {
      body += tableBlock(
        "",
        [t("sd.variables.name"), t("sd.report.type"), t("sd.report.unit"), t("sd.variables.conceptSet"), t("sd.variables.temporalAnchor"), t("sd.variables.timeWindow"), t("sd.report.aggregation")],
        sortedVars.map((v) => {
          const sub = [v.role ? t(`sd.role.${v.role}`) : "", v.sqlId ? `<code>${esc(v.sqlId)}</code>` : ""].filter(Boolean);
          return [
            `${esc(localizedLabel(v, "name", lang))}${sub.length ? `<div class="cell-sub">${sub.map((s) => (s.startsWith("<code>") ? s : esc(s))).join(" · ")}</div>` : ""}`,
            esc(v.dataType ? t(`sd.dataType.${v.dataType}`) : ""),
            esc(v.unit),
            esc(v.variableType === "computed" && v.computedKind ? t(`sd.variables.computedKind.${v.computedKind}`) : v.conceptSetName || conceptSets.find((c) => c.id === v.conceptSetId)?.name || ""),
            esc(v.temporalAnchor ? anchorName(v.temporalAnchor) : ""),
            `<span class="nowrap">${esc(windowText(v, t))}</span>`,
            esc(v.aggregateFunction ? t(`sd.agg.${v.aggregateFunction}`) : ""),
          ];
        }),
        { dense: true, cls: "vars", widths: [25, 13, 7, 15, 13, 15, 12], detail: (i) => esc(localizedLabel(sortedVars[i], "description", lang)), landscape: ls("variables-table") },
      );
    }
    const tl = ls("anchor-timeline");
    const figures = anchorTimelineFigures(anchors, variables, t, {
      width: tl ? TIMELINE_WIDTH_LANDSCAPE : undefined,
      conceptSetName: (v) => v.conceptSetName || conceptSets.find((c) => c.id === v.conceptSetId)?.name || "",
    });
    if (figures.length) {
      body += `<h3${landscapeAttr(tl)}>${esc(t("sd.report.anchorsTitle"))}</h3><p class="table-note keep-next"${landscapeAttr(tl)}>${esc(t("sd.report.anchorsNote"))}</p>`;
      // Names cut short in a figure, in full under it, inside the same block so they travel together.
      const notes = (list: string[]) =>
        list.length ? `<ol class="tl-notes">${list.map((n, i) => `<li><span class="tl-ref">${i + 1}</span>${esc(n)}</li>`).join("")}</ol>` : "";
      body += figures.map((f) => `<div class="figure tl-figure"${landscapeAttr(tl)}>${f.svg}${notes(f.notes)}</div>`).join("");
      const list = orderedAnchors(anchors, variables);
      body += `<ul class="anchor-list"${landscapeAttr(tl)}>${list
        .map((a, i) => {
          const full = anchors.find((x) => x.id === a.id);
          const kind = full ? t(`sd.variables.anchorType.${full.type}`) : "";
          return `<li><span class="dot" style="background:${ANCHOR_PALETTE[i % ANCHOR_PALETTE.length].line}"></span><div><strong>${esc(a.name)}</strong>${kind ? ` <span class="anchor-kind">${esc(kind)}</span>` : ""}${full?.description ? `<div class="cell-sub">${esc(full.description)}</div>` : ""}</div></li>`;
        })
        .join("")}</ul>`;
    }
    sections.push({ id: "variables", title: t("sd.nav.variables"), icon: "variables", body });
  }

  const columns = protocol.dataCollection?.columns ?? [];
  if (columns.length) {
    sections.push({
      id: "data-collection",
      title: t("sd.nav.dataCollection"),
      icon: "dataCollection",
      body:
        tableBlock(
          t("sd.report.dataCollectionNote").replace("{count}", String(variables.length)),
          [t("sd.dataCollection.columnName"), t("sd.dataCollection.columnLabel"), t("sd.dataCollection.columnKind")],
          columns.map((c) => [`<code>${esc(c.name)}</code>`, esc(dataCollectionColumnLabel(c, t)), esc(t(`sd.dataCollection.kind.${c.kind}`))]),
          { dense: true, widths: [30, 45, 25], landscape: ls("data-collection-table") },
        ),
    });
  }

  // ── Analysis ──
  if (sampleSize.content.trim()) sections.push({ id: "sample-size", title: t("sd.nav.sampleSize"), icon: "sampleSize", body: md(sampleSize.content) });
  if (missingData.content.trim()) sections.push({ id: "missing-data", title: t("sd.nav.missingData"), icon: "missingData", body: md(missingData.content) });

  if (analysis.analyses.length || analysis.software.trim()) {
    const items = [...analysis.analyses]
      .sort((a, b) => a.order - b.order)
      .map((a) => {
        const kicker = [t(`sd.analysis.type.${a.type}`), a.endpointType ? t(`sd.analysis.endpointType.${a.endpointType}`) : ""].filter(Boolean).join(" · ");
        const names = (ids: string[] | undefined) => (ids ?? []).map(varName).filter(Boolean).join(", ");
        const rows: [string, string][] = [
          [t("sd.analysis.outcome"), a.outcomeVariableId ? varName(a.outcomeVariableId) : ""],
          [t("sd.analysis.exposure"), names(a.exposureVariableIds)],
          [t("sd.analysis.covariates"), names(a.covariateVariableIds)],
          [t("sd.analysis.groupVariable"), a.groupVariableId ? varName(a.groupVariableId) : ""],
          [t("sd.analysis.timeVariable"), a.timeVariableId ? varName(a.timeVariableId) : ""],
          [t("sd.analysis.variablesToShow"), names(a.variableIds)],
        ];
        return `<div class="subject${a.endpointType === "primary" ? "" : " secondary"}"><div class="subject-head"><span class="subject-kicker">${esc(kicker)}</span></div><h4>${esc(a.name)}</h4>${mdCompact(a.description)}${rows
          .filter(([, v]) => v)
          .map(([k, v]) => `<div class="decision"><div class="decision-k">${esc(k)}</div><p>${esc(v)}</p></div>`)
          .join("")}</div>`;
      })
      .join("");
    const software = analysis.software.trim() ? h3(t("sd.analysis.software")) + md(analysis.software) : "";
    sections.push({ id: "analysis", title: t("sd.nav.analysis"), icon: "analysis", body: items + software });
  }

  // ── Conduct ──
  if (timeline.phases.length) {
    const phases = [...timeline.phases].sort((a, b) => a.order - b.order);
    const color = (c: string) => (/^#[0-9a-f]{3,8}$/i.test(c) ? c : GROUP_HEX.conduct);
    const list = phases
      .map((p) => {
        const dates = [formatDate(p.startDate, locale), formatDate(p.endDate, locale)].filter(Boolean).join(" → ");
        return `<div class="phase" style="--phase:${color(p.color)}"><div class="phase-head"><strong>${esc(p.name)}</strong>${dates ? `<span class="phase-dates num">${esc(dates)}</span>` : ""}</div>${mdCompact(p.description)}</div>`;
      })
      .join("");
    sections.push({ id: "timeline", title: t("sd.nav.timeline"), icon: "timeline", body: gantt(protocol, locale, ls("gantt")) + list });
  }

  if (regulatory.regulatoryProcedures.trim()) sections.push({ id: "regulatory", title: t("sd.nav.regulatory"), icon: "regulatory", body: md(regulatory.regulatoryProcedures) });

  if (references.length) {
    sections.push({
      id: "references",
      title: t("sd.nav.references"),
      icon: "references",
      body: `<ol class="refs">${[...references]
        .sort((a, b) => a.order - b.order)
        .map((r, i) => `<li>${i + 1}. ${citationHtml(formatReferenceCitation(r, protocol.citationStyle))}</li>`)
        .join("")}</ol>`,
    });
  }

  const attachments = protocol.attachments ?? [];
  if (attachments.length) {
    sections.push({
      id: "attachments",
      title: t("sd.nav.attachments"),
      icon: "attachments",
      body: `<ul class="refs">${attachments
        .map((a) => {
          const description = localizedLabel(a, "description", lang);
          return `<li><strong>${esc(a.fileName)}</strong> (${esc(formatFileSize(a.size, lang))})${description ? `${lang === "fr" ? " : " : ": "}${esc(description)}` : ""}</li>`;
        })
        .join("")}</ul>`,
    });
  }

  // ── The template's own pages, each after the built-in section before it in the template ──
  placeFieldsPages(sections, protocol, t, lang);

  // ── Appendix: every concept of every set, compact, on its own pages ──
  if (conceptSets.some((cs) => cs.expression.items.length)) {
    sections.push({ id: "annex", title: t("sd.report.annexConcepts"), icon: "annex", body: conceptAnnex(conceptSets, setName, t, ls("annex-concepts")), newPage: true });
  }

  // Each section in its group's hue, as the protocol's template colours the sidebar.
  const template = protocolTemplate(protocol);
  const colorOf = (s: Section): string => {
    if (s.id === "authors") return sectionHex(template, "general-info");
    if (s.id === "annex") return GROUP_HEX.outputs;
    return sectionHex(template, s.id);
  };


  // The study at a glance, opening the report after the cover.
  const fact = (ic: ReportIcon, label: string, value: string) =>
    value ? `<div class="fact"><span class="fact-ic">${icon(ic, 15)}</span><div><div class="fact-k">${esc(label)}</div><div class="fact-v">${esc(value)}</div></div></div>` : "";
  const facts = [
    fact("studyType", t("sd.generalInfo.studyType"), studyType),
    fact("studyObjective", t("sd.generalInfo.studyObjective"), studyObjective),
    fact("period", t("sd.report.period"), period),
    fact("status", t("sd.generalInfo.status"), gi.status ? t(`sd.status.${gi.status}`) : ""),
    fact("version", t("sd.generalInfo.version"), gi.version),
    fact("design", t("sd.dataSources.studyDesign"), dataSources.studyDesign ? t(`sd.dataSources.${dataSources.studyDesign}`) : ""),
    fact("unit", t("sd.criteria.statisticalUnit"), unit),
    fact("dataModel", t("sd.report.dataModel"), protocol.schema?.presetLabel ?? ""),
    fact("license", t("sd.report.license"), licenseName(protocol.license)),
  ].join("");
  const identity = facts ? `<div class="identity"><div class="identity-title">${esc(t("sd.report.identity"))}</div><div class="fact-grid">${facts}</div></div>` : "";

  const badges = (protocol.badges ?? []).map((b) => badgeHtml(b, opts.badgeCategories ?? [], opts.locale)).join("");
  const meta = [gi.version ? `${t("sd.generalInfo.version")} ${gi.version}` : "", generated].filter(Boolean).join(" · ");
  const footer = [title, `${t("sd.report.generatedWith")} Study Designer v${opts.appVersion}`].join(" · ");

  return { sections, colorOf, title, subtitle, studyType, description: gi.description?.trim() ?? "", authors, identity, badges, meta, footer, lang };
}

/** A report section's placeholder in an HTML export: `report.<id>`, `report.page.<id>` for a page of the template's own. */
export function reportSectionTag(s: Pick<Section, "id" | "own">): string {
  return s.own ? `report.page.${s.id}` : `report.${s.id}`;
}

/**
 * The report's parts as an HTML export's placeholders (`export-render.ts`): each section's body
 * as the report writes it (`report.criteria`, `report.page.<id>`…), the study at a glance
 * (`report.identity`), the cover's badges, description and authors (`report.badges`,
 * `report.description`, `report.cover_authors`), and its last line (`report.meta`: the version and
 * the day).
 * A section with nothing to write has none. An export laid out as the report (`reportSlots`)
 * reads as it, its sections editable around them.
 */
export function reportFragments(source: StudyProtocol, t: T, opts: ReportOptions): Record<string, string> {
  reportAttachmentUrls = opts.attachmentUrls ?? {};
  try {
    const protocol = documentProtocol(source);
    const m = reportModel(protocol, documentLabels(t, protocolTemplate(protocol), opts.locale.slice(0, 2)), opts);
    const out: Record<string, string> = {};
    for (const s of m.sections) out[reportSectionTag(s)] = s.body;
    if (m.identity) out["report.identity"] = m.identity;
    if (m.badges) out["report.badges"] = `<div class="cover-badges">${m.badges}</div>`;
    if (m.description) out["report.description"] = `<p class="cover-desc">${esc(m.description)}</p>`;
    if (m.authors.length) out["report.cover_authors"] = `<p class="cover-who">${esc(m.authors.join(", "))}</p>`;
    // The version and the day it is written, as the cover's last line and the page header say them.
    out["report.meta"] = esc(m.meta);
    return out;
  } finally {
    reportAttachmentUrls = {};
  }
}

/** The app's sections, in the report's order, with the label and icon each is titled with. */
const REPORT_SECTIONS: { id: string; label: string; icon: ReportIcon; anchor?: string }[] = [
  { id: "authors", label: "sd.generalInfo.authors", icon: "authors", anchor: "general-info" },
  { id: "context", label: "sd.nav.context", icon: "context" },
  { id: "objectives", label: "sd.nav.objectives", icon: "objectives" },
  { id: "data-sources", label: "sd.nav.dataSources", icon: "dataSources" },
  { id: "concept-sets", label: "sd.nav.conceptSets", icon: "conceptSets" },
  { id: "criteria", label: "sd.nav.criteria", icon: "criteria" },
  { id: "variables", label: "sd.nav.variables", icon: "variables" },
  { id: "data-collection", label: "sd.nav.dataCollection", icon: "dataCollection" },
  { id: "sample-size", label: "sd.nav.sampleSize", icon: "sampleSize" },
  { id: "missing-data", label: "sd.nav.missingData", icon: "missingData" },
  { id: "analysis", label: "sd.nav.analysis", icon: "analysis" },
  { id: "timeline", label: "sd.nav.timeline", icon: "timeline" },
  { id: "regulatory", label: "sd.nav.regulatory", icon: "regulatory" },
  { id: "references", label: "sd.nav.references", icon: "references" },
  { id: "attachments", label: "sd.nav.attachments", icon: "attachments" },
];

export interface ReportSlot {
  /** Its placeholder (`reportSectionTag`). */
  tag: string;
  title: string;
  /** Its heading's icon, as the report draws it (inline SVG). */
  iconSvg: string;
  /** Its group's colour. */
  color: string;
  /** The appendix: not numbered, on its own pages. */
  annex?: boolean;
}

/**
 * Every section a protocol on this template can have in the report, in the report's order, the
 * template's own pages among the app's ones (each after the app's section before it in the
 * template), titled as the report titles them: what an HTML export laid out as the report holds.
 */
export function reportSlots(template: ProtocolTemplate, t: T, locale: string): ReportSlot[] {
  const lang = locale.slice(0, 2);
  const label = documentLabels(t, template, lang);
  const placement = fieldsPagesPlacement(template, REPORT_SECTIONS.map((s) => s.anchor ?? s.id));
  const own = (anchor: string): ReportSlot[] =>
    (placement.get(anchor) ?? []).map((p) => ({ tag: reportSectionTag({ id: p.id, own: true }), title: localizedText(p.label, lang) || p.id, iconSvg: icon("document", 17), color: sectionHex(template, p.id) }));
  const slots: ReportSlot[] = own("");
  for (const s of REPORT_SECTIONS) {
    slots.push({ tag: reportSectionTag({ id: s.id }), title: label(s.label), iconSvg: icon(s.icon, 17), color: sectionHex(template, s.anchor ?? s.id) });
    slots.push(...own(s.anchor ?? s.id));
  }
  slots.push({ tag: "report.annex", title: label("sd.report.annexConcepts"), iconSvg: icon("annex", 17), color: GROUP_HEX.outputs, annex: true });
  return slots;
}

/**
 * The words an export writes in the page's language rather than in its text: each section's
 * title (`report.<id>.title`, as the report titles it, the template's names kept) and the
 * report's own words (`report.label.*`). So one export serves a protocol in either language.
 */
export function exportLabelTags(template: ProtocolTemplate, t: T, locale: string): Record<string, string> {
  const label = documentLabels(t, template, locale.slice(0, 2));
  const out: Record<string, string> = {
    "report.label.eyebrow": label("sd.report.eyebrow"),
    "report.label.toc": label("sd.report.toc"),
    "report.label.generated_with": label("sd.report.generatedWith"),
    "report.label.study_type": label("sd.general.studyType"),
    "report.label.version": label("sd.general.version"),
    "report.label.status": label("sd.general.status"),
  };
  for (const slot of reportSlots(template, t, locale)) out[`${slot.tag}.title`] = slot.title;
  return out;
}

/** The report's words an export may write (`exportLabelTags`), with what each says. */
export const EXPORT_LABEL_TAGS: { tag: string; label: string }[] = [
  { tag: "report.label.eyebrow", label: "sd.report.eyebrow" },
  { tag: "report.label.toc", label: "sd.report.toc" },
  { tag: "report.label.generated_with", label: "sd.report.generatedWith" },
  { tag: "report.label.study_type", label: "sd.general.studyType" },
  { tag: "report.label.version", label: "sd.general.version" },
  { tag: "report.label.status", label: "sd.general.status" },
];

function renderReport(source: StudyProtocol, t: T, opts: ReportOptions): string {
  const { sections, colorOf, title, subtitle, studyType, description, authors, identity, badges, meta, footer, lang } = reportModel(source, t, opts);
  const toc = sections
    .map((s, i) => `<li><a href="#s${i + 1}"><span class="toc-ic" style="color:${colorOf(s)}">${icon(s.icon, 14)}</span><span class="toc-n">${s.id === "annex" ? "A" : i + 1}</span><span class="toc-t">${esc(s.title)}</span><span class="toc-dots"></span><span class="toc-pg" data-for="s${i + 1}"></span></a></li>`)
    .join("");
  return `<!DOCTYPE html>
<html lang="${esc(lang)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)} — ${esc(t("sd.report.eyebrow"))}</title>
<style>${REPORT_STYLE}</style>
</head>
<body data-footer="${esc(footer)}">
<div id="book"></div>
<div id="source">
<header class="rpt-header">
  <div class="rpt-brand">${LINKR_LOGO_SVG}<span class="rpt-brand-name">Study Designer</span></div>
  <div style="display:flex;flex-direction:column;align-items:flex-end;line-height:1.2">
    <span class="rpt-eyebrow">${esc(t("sd.report.eyebrow"))}</span>
    <span class="rpt-meta">${esc(title)} · <span class="num">${esc(meta)}</span></span>
  </div>
</header>
<main class="rpt">
<div class="cover">
  <div class="cover-eyebrow">${esc(t("sd.report.eyebrow"))}${studyType ? ` · ${esc(studyType)}` : ""}</div>
  <h1>${esc(title)}</h1>
  ${subtitle ? `<p class="cover-sub">${esc(subtitle)}</p>` : ""}
  ${description ? `<p class="cover-desc">${esc(description)}</p>` : ""}
  ${badges ? `<div class="cover-badges">${badges}</div>` : ""}
  ${authors.length ? `<p class="cover-who">${esc(authors.join(", "))}</p>` : ""}
  <div class="cover-rule"></div>
  ${sections.length ? `<nav class="toc${sections.length > 16 ? " toc-long toc-xlong" : sections.length > 11 ? " toc-long" : ""}"><div class="toc-title">${esc(t("sd.report.toc"))}</div><ol>${toc}</ol></nav>` : ""}
  <p class="cover-meta">${esc(meta)}</p>
</div>
${identity}
${sections
  .map((s, i) => {
    const n = s.id === "annex" ? "" : `${i + 1}. `;
    return `<section${s.newPage || opts.layout?.sectionPageBreak ? ' class="new"' : ""} style="--sec:${colorOf(s)}"><h2 data-toc="s${i + 1}" id="s${i + 1}"><span class="h2-ic">${icon(s.icon, 17)}</span><span>${n}${esc(s.title)}</span></h2>${s.body}</section>`;
  })
  .join("\n")}
</main>
<footer class="rpt-footer">${esc(footer)}</footer>
</div>
<script>${PAGINATE_SCRIPT}</script>
<script>${TOOLTIP_SCRIPT}</script>
</body>
</html>
`;
}

/** Every concept of every set: one dense table, a row per set heading its concepts, split by row across pages. */
function conceptAnnex(sets: ConceptSet[], setName: (cs: ConceptSet) => string, t: T, landscape?: string): string {
  const rows: string[][] = [];
  const classes: string[] = [];
  for (const cs of sets) {
    if (!cs.expression.items.length) continue;
    rows.push([`<strong>${esc(setName(cs))}</strong> <span class="cell-sub-inline">· ${cs.expression.items.length} ${esc(t("sd.conceptSets.concepts").toLowerCase())}</span>`]);
    classes.push("grp");
    for (const i of cs.expression.items) {
      const flags = [
        i.isExcluded ? `<span class="flag flag-out">${esc(t("sd.report.flagExcluded"))}</span>` : "",
        i.includeDescendants ? `<span class="flag">${esc(t("sd.report.flagDescendants"))}</span>` : "",
        i.includeMapped ? `<span class="flag">${esc(t("sd.report.flagMapped"))}</span>` : "",
      ].join("");
      rows.push([
        `<span class="num">${esc(i.concept.conceptId)}</span>`,
        esc(i.concept.conceptName),
        esc(i.concept.domainId),
        esc(i.concept.vocabularyId),
        `<span class="num">${esc(i.concept.conceptCode ?? "")}</span>`,
        flags,
      ]);
      classes.push("");
    }
  }
  const head = [t("sd.conceptSets.conceptId"), t("sd.conceptSets.conceptName"), t("sd.conceptSets.domainId"), t("sd.conceptSets.vocabularyId"), t("sd.conceptSets.conceptCode"), t("sd.report.flags")];
  const html = tableBlock(t("sd.report.annexNote"), head, rows, { dense: true, cls: "annex", widths: [12, 42, 12, 12, 11, 11], rowClass: (i) => classes[i], landscape });
  // A set's heading row spans the table.
  return html.replace(/<tr class="grp"><td>(.*?)<\/td><\/tr>/g, '<tr class="grp"><td colspan="6">$1</td></tr>');
}

/** Phases as horizontal bars on the project's time span, with a tick per month: a small Gantt chart, drawn with boxes, not SVG. */
function gantt(protocol: StudyProtocol, locale: string, landscape?: string): string {
  const phases = ganttPhases(protocol);
  const times = phases.flatMap((p) => [Date.parse(p.startDate), Date.parse(p.endDate)]).filter((x) => !Number.isNaN(x));
  if (!phases.length || !times.length) return "";
  const min = Math.min(...times);
  const max = Math.max(...times);
  const span = Math.max(max - min, 1);
  const pct = (x: number) => (((x - min) / span) * 100).toFixed(2);
  const ticks: string[] = [];
  const d = new Date(min);
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + 1);
  const months = Math.round(span / (30.44 * 864e5));
  const every = months > 24 ? 6 : months > 12 ? 3 : 1;
  for (let i = 0; d.getTime() < max && i < 120; i++, d.setUTCMonth(d.getUTCMonth() + 1)) {
    if (d.getUTCMonth() % every) continue;
    ticks.push(`<span class="gantt-tick" style="left:${pct(d.getTime())}%"><span>${esc(d.toLocaleDateString(locale, { month: "short", year: d.getUTCMonth() === 0 || !ticks.length ? "2-digit" : undefined, timeZone: "UTC" }))}</span></span>`);
  }
  const rows = phases
    .map((p) => {
      const start = Date.parse(p.startDate);
      const end = Date.parse(p.endDate);
      if (Number.isNaN(start) || Number.isNaN(end)) return "";
      const width = Math.max(((end - start) / span) * 100, 1.5);
      const color = /^#[0-9a-f]{3,8}$/i.test(p.color) ? p.color : GROUP_HEX.conduct;
      return `<div class="gantt-row"><div class="gantt-name">${esc(p.name)}</div><div class="gantt-track"><span class="gantt-bar" style="left:${pct(start)}%;width:${width.toFixed(2)}%;background:${color}"></span></div></div>`;
    })
    .join("");
  return `<div class="figure gantt"${landscapeAttr(landscape)}>${rows}<div class="gantt-axis"><div></div><div class="gantt-ticks">${ticks.join("")}</div></div></div>`;
}

