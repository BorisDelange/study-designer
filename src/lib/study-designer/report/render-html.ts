/**
 * The protocol as one self-contained HTML report: inline CSS, the Linkr mark
 * inlined, no network request. It opens the same offline or as an e-mail
 * attachment, and its stylesheet lays it out on A4, so printing it ("Save as
 * PDF") is how the PDF export is made (print.ts).
 *
 * Same shape as Linkr's cohort report (lib/cohort-report/render-html.ts): a pure
 * function from the data and `t` to a string, so it is unit tested.
 */
import type { CriteriaTreeNode, StudyProtocol } from "../types";
import { formatReferenceCitation } from "../reference-utils";
import { describeCriterion } from "./describe-criteria";
import { markdownToHtml } from "./markdown-html";
import { LINKR_LOGO_SVG, PAGINATE_SCRIPT, REPORT_STYLE } from "./report-template";

type T = (key: string) => string;

export interface ReportOptions {
  locale: string;
  /** When the report was made, shown on the cover and in the page header. */
  generatedAt: Date;
  appVersion: string;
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

function md(text: string | undefined): string {
  const html = markdownToHtml(text ?? "");
  return html ? `<div class="md">${html}</div>` : "";
}

function formatDate(iso: string, locale: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString(locale, { day: "numeric", month: "long", year: "numeric" });
}

function field(label: string, value: string): string {
  return value ? `<div class="field"><div class="field-k">${esc(label)}</div><div class="field-v">${value}</div></div>` : "";
}

function tableBlock(note: string, head: string[], rows: string[][], opts: { dense?: boolean; widths?: number[] } = {}): string {
  const cols = opts.widths ? `<colgroup>${opts.widths.map((w) => `<col style="width:${w}%">`).join("")}</colgroup>` : "";
  return `<div class="table-block">${note ? `<p class="table-note">${esc(note)}</p>` : ""}<table class="rpt-table${opts.dense ? " dense" : ""}">${cols}<thead><tr>${head
    .map((h) => `<th>${esc(h)}</th>`)
    .join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
}

function countCriteria(node: CriteriaTreeNode): number {
  return node.kind === "group" ? node.children.reduce((n, c) => n + countCriteria(c), 0) : node.enabled ? 1 : 0;
}

function criteriaTree(node: CriteriaTreeNode, t: T): string {
  const not = node.exclude ? `<span class="crit-op crit-not">${esc(t("sd.criteria.operatorNot"))}</span>` : "";
  if (node.kind === "group") {
    const items = node.children.map((c) => `<li>${criteriaTree(c, t)}</li>`).join("");
    const opKey = node.operator === "OR" ? "sd.criteria.operatorOr" : "sd.criteria.operatorAnd";
    const op = `<span class="crit-op">${esc(t(opKey))}</span>`;
    const label = node.label ? ` <strong>${esc(node.label)}</strong>` : "";
    return `${not}${op}${label}<ul>${items}</ul>`;
  }
  const text = esc(describeCriterion(node, t));
  return `${not}<span class="${node.enabled ? "" : "crit-off"}">${text}</span>`;
}

/** Phases as horizontal bars on the project's time span: a small Gantt chart, drawn with boxes, not SVG. */
function gantt(protocol: StudyProtocol, locale: string): string {
  const phases = [...protocol.timeline.phases]
    .filter((p) => p.startDate && p.endDate)
    .sort((a, b) => a.order - b.order);
  const times = phases.flatMap((p) => [Date.parse(p.startDate), Date.parse(p.endDate)]).filter((x) => !Number.isNaN(x));
  if (!phases.length || !times.length) return "";
  const min = Math.min(...times);
  const max = Math.max(...times);
  const span = Math.max(max - min, 1);
  const month = (iso: string) => new Date(iso).toLocaleDateString(locale, { month: "short", year: "numeric" });
  const rows = phases
    .map((p) => {
      const start = Date.parse(p.startDate);
      const end = Date.parse(p.endDate);
      if (Number.isNaN(start) || Number.isNaN(end)) return "";
      const left = ((start - min) / span) * 100;
      const width = Math.max(((end - start) / span) * 100, 1.5);
      const color = /^#[0-9a-f]{3,8}$/i.test(p.color) ? p.color : "var(--blue-600)";
      return `<div class="gantt-row"><div class="gantt-name">${esc(p.name)}</div><div class="gantt-track"><span class="gantt-bar" style="left:${left.toFixed(2)}%;width:${width.toFixed(2)}%;background:${color}"></span></div></div>`;
    })
    .join("");
  return `<div class="figure gantt">${rows}<div class="gantt-axis"><span>${esc(month(new Date(min).toISOString()))}</span><span>${esc(month(new Date(max).toISOString()))}</span></div></div>`;
}

export function renderProtocolHtml(protocol: StudyProtocol, t: T, opts: ReportOptions): string {
  const { generalInfo: gi, context, objectives, criteria, variables, analysis, timeline, dataSources, regulatory, sampleSize, missingData, references, customSections, anchors, conceptSets } = protocol;
  const { locale } = opts;
  const title = gi.acronym || gi.title || t("sd.export.untitled");
  const subtitle = gi.acronym && gi.title ? gi.title : "";
  const generated = opts.generatedAt.toLocaleDateString(locale, { day: "numeric", month: "long", year: "numeric" });
  const authors = gi.authors.map((a) => `${a.firstName} ${a.lastName}`.trim()).filter(Boolean);
  const anchorName = (id: string) => anchors.find((a) => a.id === id)?.name || "";
  const varName = (id: string) => variables.find((v) => v.id === id)?.name || "";

  const studyType = gi.studyType ? (gi.studyType === "other" && gi.studyTypeOther ? gi.studyTypeOther : t(`sd.studyType.${gi.studyType}`)) : "";
  const studyObjective = gi.studyObjective
    ? gi.studyObjective === "other" && gi.studyObjectiveOther ? gi.studyObjectiveOther : t(`sd.studyObjective.${gi.studyObjective}`)
    : "";
  const period = gi.startDate || gi.endDate ? `${formatDate(gi.startDate, locale) || "…"} → ${formatDate(gi.endDate, locale) || "…"}` : "";

  const sections: { title: string; body: string; newPage?: boolean }[] = [];

  if (gi.authors.length) {
    sections.push({
      title: t("sd.generalInfo.authors"),
      body: tableBlock(
        "",
        [t("sd.generalInfo.authorName"), t("sd.generalInfo.authorRole"), t("sd.generalInfo.authorProfession"), t("sd.generalInfo.authorInstitution")],
        gi.authors.map((a) => [
          esc(`${a.firstName} ${a.lastName}`.trim()),
          esc(a.role),
          esc(a.profession ? t(`sd.profession.${a.profession}`) : ""),
          esc(a.institution),
        ]),
        { widths: [26, 24, 22, 28] },
      ),
    });
  }

  if (context.content.trim()) sections.push({ title: t("sd.nav.context"), body: md(context.content) });

  if (objectives.primaryObjective || objectives.secondaryObjectives.some(Boolean)) {
    let body = "";
    if (objectives.primaryObjective) {
      body += `<div class="callout"><h3>${esc(t("sd.objectives.primaryObjective"))}</h3>${md(objectives.primaryObjective)}${
        objectives.primaryEndpoint ? `<h3>${esc(t("sd.objectives.primaryEndpoint"))}</h3>${md(objectives.primaryEndpoint)}` : ""
      }</div>`;
    }
    const list = (items: string[]) => `<ul>${items.filter(Boolean).map((x) => `<li>${esc(x)}</li>`).join("")}</ul>`;
    if (objectives.secondaryObjectives.some(Boolean)) body += `<h3>${esc(t("sd.objectives.secondaryObjectives"))}</h3>${list(objectives.secondaryObjectives)}`;
    if (objectives.secondaryEndpoints.some(Boolean)) body += `<h3>${esc(t("sd.objectives.secondaryEndpoints"))}</h3>${list(objectives.secondaryEndpoints)}`;
    sections.push({ title: t("sd.nav.objectives"), body });
  }

  if (dataSources.description.trim() || dataSources.studyDesign) {
    sections.push({
      title: t("sd.nav.dataSources"),
      body:
        (dataSources.studyDesign ? `<div class="field-grid">${field(t("sd.dataSources.studyDesign"), esc(t(`sd.dataSources.${dataSources.studyDesign}`)))}</div>` : "") +
        md(dataSources.description),
    });
  }

  if (criteria.children.length) {
    const unit = protocol.statisticalUnit
      ? field(t("sd.criteria.statisticalUnit"), esc(t(`sd.criteria.statisticalUnit.${protocol.statisticalUnit}`) + (protocol.statisticalUnit === "event" && protocol.eventDescription ? ` — ${protocol.eventDescription}` : "")))
      : "";
    sections.push({
      title: t("sd.nav.criteria"),
      body: `${unit ? `<div class="field-grid">${unit}</div>` : ""}<ul class="crit-tree"><li>${criteriaTree(criteria, t)}</li></ul>`,
    });
  }

  if (conceptSets.length) {
    sections.push({
      title: t("sd.nav.conceptSets"),
      body: conceptSets
        .map((cs) =>
          `<h3>${esc(cs.name)}</h3>` +
          tableBlock(
            "",
            [t("sd.report.concept"), t("sd.report.vocabulary"), t("sd.report.code")],
            cs.expression.items.map((i) => [esc(i.concept.conceptName), esc(i.concept.vocabularyId), `<span class="num">${esc(i.concept.conceptCode ?? "")}</span>`]),
            { dense: true, widths: [56, 22, 22] },
          ),
        )
        .join(""),
    });
  }

  if (variables.length) {
    sections.push({
      title: t("sd.nav.variables"),
      body: tableBlock(
        "",
        [t("sd.variables.name"), t("sd.variables.dataType"), t("sd.variables.unit"), t("sd.variables.temporalAnchor"), t("sd.variables.timeWindow"), t("sd.variables.aggregateFunction")],
        [...variables]
          .sort((a, b) => a.order - b.order)
          .map((v) => [
            esc(v.name),
            esc(v.dataType ? t(`sd.dataType.${v.dataType}`) : ""),
            esc(v.unit),
            esc(v.temporalAnchor ? anchorName(v.temporalAnchor) : ""),
            esc(v.timeWindowStart != null || v.timeWindowEnd != null ? `${v.timeWindowStart ?? "−∞"} → ${v.timeWindowEnd ?? "+∞"} ${t(`sd.timeUnit.${v.timeWindowUnit}`)}` : ""),
            esc(v.aggregateFunction ? t(`sd.agg.${v.aggregateFunction}`) : ""),
          ]),
        { dense: true, widths: [28, 14, 10, 18, 16, 14] },
      ),
    });
  }

  if (sampleSize.content.trim()) sections.push({ title: t("sd.nav.sampleSize"), body: md(sampleSize.content) });
  if (missingData.content.trim()) sections.push({ title: t("sd.nav.missingData"), body: md(missingData.content) });

  if (analysis.analyses.length || analysis.software) {
    const items = [...analysis.analyses]
      .sort((a, b) => a.order - b.order)
      .map((a) => {
        const kicker = [t(`sd.analysis.type.${a.type}`), a.endpointType ? t(`sd.analysis.endpointType.${a.endpointType}`) : ""].filter(Boolean).join(" · ");
        const rows = [
          a.outcomeVariableId && varName(a.outcomeVariableId) ? [t("sd.analysis.outcome"), varName(a.outcomeVariableId)] : null,
          a.covariateVariableIds.length ? [t("sd.analysis.covariates"), a.covariateVariableIds.map(varName).filter(Boolean).join(", ")] : null,
        ].filter((r): r is string[] => !!r && !!r[1]);
        return `<div class="subject"><div class="subject-head"><span class="subject-kicker">${esc(kicker)}</span></div><h4>${esc(a.name)}</h4>${md(a.description)}${rows
          .map(([k, v]) => `<div class="decision"><div class="decision-k">${esc(k)}</div><p>${esc(v)}</p></div>`)
          .join("")}</div>`;
      })
      .join("");
    const software = analysis.software ? `<div class="field-grid">${field(t("sd.analysis.software"), esc(analysis.software))}</div>` : "";
    sections.push({ title: t("sd.nav.analysis"), body: software + items });
  }

  if (timeline.phases.length) {
    sections.push({
      title: t("sd.nav.timeline"),
      body:
        gantt(protocol, locale) +
        tableBlock(
          "",
          [t("sd.timeline.phaseName"), t("sd.generalInfo.startDate"), t("sd.generalInfo.endDate"), t("sd.variables.description")],
          [...timeline.phases]
            .sort((a, b) => a.order - b.order)
            .map((p) => [esc(p.name), `<span class="num">${esc(formatDate(p.startDate, locale))}</span>`, `<span class="num">${esc(formatDate(p.endDate, locale))}</span>`, esc(p.description)]),
          { widths: [26, 18, 18, 38] },
        ),
    });
  }

  if (regulatory.regulatoryProcedures.trim()) sections.push({ title: t("sd.nav.regulatory"), body: md(regulatory.regulatoryProcedures) });

  if (references.length) {
    sections.push({
      title: t("sd.nav.references"),
      body: `<ol class="refs">${references
        .map((r, i) => `<li>${i + 1}. ${citationHtml(formatReferenceCitation(r, protocol.citationStyle))}</li>`)
        .join("")}</ol>`,
    });
  }

  for (const s of customSections) {
    if (s.title || s.content) sections.push({ title: s.title || t("sd.customSections.sectionTitle"), body: md(s.content) });
  }

  const toc = sections
    .map((s, i) => `<li><a href="#s${i + 1}"><span class="toc-n">${i + 1}</span><span class="toc-t">${esc(s.title)}</span><span class="toc-dots"></span><span class="toc-pg" data-for="s${i + 1}"></span></a></li>`)
    .join("");

  const kpis = [
    { v: String(countCriteria(criteria)), l: t("sd.report.kpiCriteria") },
    { v: String(variables.length), l: t("sd.nav.variables") },
    { v: String(analysis.analyses.length), l: t("sd.report.kpiAnalyses") },
  ];

  const facts = [
    field(t("sd.generalInfo.studyType"), esc(studyType)),
    field(t("sd.generalInfo.studyObjective"), esc(studyObjective)),
    field(t("sd.report.period"), esc(period)),
    field(t("sd.generalInfo.status"), esc(gi.status ? t(`sd.status.${gi.status}`) : "")),
  ].join("");

  const meta = [gi.version ? `${t("sd.generalInfo.version")} ${gi.version}` : "", generated].filter(Boolean).join(" · ");
  const footer = [title, `${t("sd.report.generatedWith")} Study Designer v${opts.appVersion}`].join(" · ");
  const lang = locale.slice(0, 2);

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
  ${gi.description?.trim() ? `<p class="cover-desc">${esc(gi.description.trim())}</p>` : ""}
  ${authors.length ? `<p class="cover-who">${esc(authors.join(", "))}</p>` : ""}
  <div class="cover-rule"></div>
  ${sections.length ? `<nav class="toc"><div class="toc-title">${esc(t("sd.report.toc"))}</div><ol>${toc}</ol></nav>` : ""}
  <p class="cover-meta">${esc(meta)}</p>
</div>
<div>
  ${facts ? `<div class="field-grid">${facts}</div>` : ""}
  <div class="kpi-grid">${kpis.map((k) => `<div class="kpi"><div class="kpi-value num">${esc(k.v)}</div><div class="kpi-label">${esc(k.l)}</div></div>`).join("")}</div>
</div>
${sections.map((s, i) => `<section><h2 data-toc="s${i + 1}" id="s${i + 1}">${i + 1}. ${esc(s.title)}</h2>${s.body}</section>`).join("\n")}
</main>
<footer class="rpt-footer">${esc(footer)}</footer>
</div>
<script>${PAGINATE_SCRIPT}</script>
</body>
</html>
`;
}
