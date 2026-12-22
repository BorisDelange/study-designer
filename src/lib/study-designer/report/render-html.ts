/**
 * The protocol report's parts, as HTML: what an HTML export of a template writes through its
 * `report.*` placeholders (`export-render.ts`; the default template's export is the protocol
 * report, a self-contained page: inline CSS, the Linkr mark and the icons inlined, no network
 * request; printed, it is the PDF, print.ts).
 *
 * Same shape as Linkr's cohort report (lib/cohort-report/render-html.ts): pure functions from
 * the data and `t` to strings, so they are unit tested.
 *
 * The sections follow the app's sidebar, in its groups and colours (the protocol's template, `protocol-template.ts`).
 * Every block is something the pagination script can place whole or split (lists by
 * item, tables by row, the anchor timeline by figure), so nothing is cut mid-way:
 * see report-template.ts and docs/architecture.md.
 */
import { documentLabels, documentProtocol } from "../document-view";
import type { ConceptSet, CriteriaTreeNode, ProtocolBadge, StudyProtocol } from "../types";
import { escapeHtml as esc } from "../html-escape";
import { describeBadge, type BadgeCategory } from "../badge-categories";
import { formatReferenceCitation } from "../reference-utils";
import { getConceptSetName } from "../concept-sets";
import { dataCollectionColumnLabel } from "../data-collection";
import { fieldsPagesPlacement, localizedText, protocolTemplate, sectionHex, type FieldsTemplateSection, type ProtocolTemplate } from "../protocol-template";
import { fieldsPageOutput, type PageOutput } from "../fields-output";
import type { SectionId } from "../types";
import { anchorTimelineFigures, ANCHOR_PALETTE, orderedAnchors, TIMELINE_WIDTH_LANDSCAPE, windowText } from "./anchor-timeline";
import { citationHtml, conceptAnnex, criteriaBlocks, gantt, h3, landscapeAttr, md, mdCompact, numericCell, tableBlock, type AttachmentUrl } from "./report-blocks";
import { formatFileSize } from "../attachments";
import { licenseName } from "../protocol-summary";
import { personAffiliations, personText, professionLabel } from "../person";
import { GROUP_HEX, icon, type ReportIcon } from "./report-icons";
import type { LandscapeElementKey, ReportLayout } from "./report-options";
import { localizedLabel, protocolInLanguage } from "../localized-labels";
import { protocolView } from "../protocol-texts";
import { statusLabel } from "../protocol-statuses";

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

/** A cover badge: its category filled and its value outlined when it has one (`Phase::III`), else its label. */
function badgeHtml(badge: ProtocolBadge, categories: BadgeCategory[], locale: string): string {
  const shown = describeBadge(badge.label, categories, locale);
  if (!shown.category) return `<span class="badge badge-${esc(badge.color)}">${esc(badge.label)}</span>`;
  return `<span class="badge badge-scoped badge-${esc(shown.category.color)}"><span class="badge-scope">${esc(shown.categoryLabel)}</span><span class="badge-value">${esc(shown.value)}</span></span>`;
}

function formatDate(iso: string, locale: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString(locale, { day: "numeric", month: "long", year: "numeric" });
}

/**
 * The template's own pages written in, put among the report's sections: each after the
 * built-in section before it in the template (the authors stand for General information).
 */
function placeFieldsPages(sections: Section[], protocol: StudyProtocol, t: T, lang: string, images: AttachmentUrl): void {
  const template = protocolTemplate(protocol);
  const anchorOf = (s: Section) => (s.id === "authors" ? "general-info" : s.id);
  const placement = fieldsPagesPlacement(template, sections.map(anchorOf));
  const page = (p: FieldsTemplateSection): Section[] => {
    const out = fieldsPageOutput(p, protocol.fields, t, lang, protocol.budget);
    return out ? [{ id: out.id, title: out.title, icon: "document", body: fieldsPageBody(out, images), own: true }] : [];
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
function fieldsPageBody(out: PageOutput, images: AttachmentUrl): string {
  return out.parts
    .map((part) => {
      const fields = part.fields
        .map((f) => {
          const label = `<div class="field-k">${esc(f.label)}</div>`;
          if (f.kind === "markdown") return `<div class="field">${label}${md(f.text, images)}</div>`;
          if (f.kind === "list") return `<div class="field">${label}<ol class="num-list">${f.items.map((x) => `<li>${esc(x)}</li>`).join("")}</ol></div>`;
          if (f.kind === "table") return `<div class="field field-table">${label}${tableBlock("", f.headers, f.rows.map((r) => r.map((c, j) => (f.numeric?.includes(j) ? numericCell(c) : esc(c)))), { numeric: f.numeric, rowClass: (i) => (f.strong?.includes(i) ? "total" : "") })}</div>`;
          return `<div class="field">${label}<p>${esc(f.text).replace(/\n/g, "<br>")}</p></div>`;
        })
        .join("");
      return (part.title ? h3(part.title) : "") + fields;
    })
    .join("");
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

/** The report's parts: its sections (each a title, an icon and its body), and the cover's. */
interface ReportModel {
  sections: Section[];
  description: string;
  authors: string[];
  identity: string;
  badges: string;
  meta: string;
}

function reportModel(source: StudyProtocol, t: T, opts: ReportOptions): ReportModel {
  // The labels written in each language (variables, anchors, analyses, phases) in the report's.
  const protocol = protocolInLanguage(protocolView(source, opts.locale), opts.locale);
  const { generalInfo: gi, context, objectives, criteria, variables, analysis, timeline, dataSources, regulatory, sampleSize, missingData, references, anchors, conceptSets } = protocol;
  const { locale } = opts;
  const images: AttachmentUrl = (name) => opts.attachmentUrls?.[name];
  const landscapeKeys = new Set(opts.layout?.landscape ?? []);
  /** The element's key when it goes on a landscape page, else undefined. */
  const ls = (key: LandscapeElementKey) => (landscapeKeys.has(key) ? key : undefined);
  const lang = locale.slice(0, 2);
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

  if (context.content.trim()) sections.push({ id: "context", title: t("sd.nav.context"), icon: "context", body: md(context.content, images) });

  if (objectives.primaryObjective || objectives.primaryEndpoint || objectives.secondaryObjectives.some(Boolean) || objectives.secondaryEndpoints.some(Boolean)) {
    let body = "";
    if (objectives.primaryObjective || objectives.primaryEndpoint) {
      body += `<div class="callout callout-primary">${objectives.primaryObjective ? `<div class="callout-k">${icon("objectives", 13)} ${esc(t("sd.objectives.primaryObjective"))}</div>${mdCompact(objectives.primaryObjective, images)}` : ""}${
        objectives.primaryEndpoint ? `<div class="callout-k">${esc(t("sd.objectives.primaryEndpoint"))}</div>${mdCompact(objectives.primaryEndpoint, images)}` : ""
      }</div>`;
    }
    const list = (items: string[]) => `<ol class="num-list">${items.filter(Boolean).map((x) => `<li>${esc(x)}</li>`).join("")}</ol>`;
    if (objectives.secondaryObjectives.some(Boolean)) body += h3(t("sd.objectives.secondaryObjectives")) + list(objectives.secondaryObjectives);
    if (objectives.secondaryEndpoints.some(Boolean)) body += h3(t("sd.objectives.secondaryEndpoints")) + list(objectives.secondaryEndpoints);
    sections.push({ id: "objectives", title: t("sd.nav.objectives"), icon: "objectives", body });
  }

  // ── Population and data ──
  if (dataSources.description.trim()) {
    sections.push({ id: "data-sources", title: t("sd.nav.dataSources"), icon: "dataSources", body: md(dataSources.description, images) });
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
  if (sampleSize.content.trim()) sections.push({ id: "sample-size", title: t("sd.nav.sampleSize"), icon: "sampleSize", body: md(sampleSize.content, images) });
  if (missingData.content.trim()) sections.push({ id: "missing-data", title: t("sd.nav.missingData"), icon: "missingData", body: md(missingData.content, images) });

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
        return `<div class="subject${a.endpointType === "primary" ? "" : " secondary"}"><div class="subject-head"><span class="subject-kicker">${esc(kicker)}</span></div><h4>${esc(a.name)}</h4>${mdCompact(a.description, images)}${rows
          .filter(([, v]) => v)
          .map(([k, v]) => `<div class="decision"><div class="decision-k">${esc(k)}</div><p>${esc(v)}</p></div>`)
          .join("")}</div>`;
      })
      .join("");
    const software = analysis.software.trim() ? h3(t("sd.analysis.software")) + md(analysis.software, images) : "";
    sections.push({ id: "analysis", title: t("sd.nav.analysis"), icon: "analysis", body: items + software });
  }

  // ── Conduct ──
  if (timeline.phases.length) {
    const phases = [...timeline.phases].sort((a, b) => a.order - b.order);
    const color = (c: string) => (/^#[0-9a-f]{3,8}$/i.test(c) ? c : GROUP_HEX.conduct);
    const list = phases
      .map((p) => {
        const dates = [formatDate(p.startDate, locale), formatDate(p.endDate, locale)].filter(Boolean).join(" → ");
        return `<div class="phase" style="--phase:${color(p.color)}"><div class="phase-head"><strong>${esc(p.name)}</strong>${dates ? `<span class="phase-dates num">${esc(dates)}</span>` : ""}</div>${mdCompact(p.description, images)}</div>`;
      })
      .join("");
    sections.push({ id: "timeline", title: t("sd.nav.timeline"), icon: "timeline", body: gantt(protocol, locale, ls("gantt")) + list });
  }

  if (regulatory.regulatoryProcedures.trim()) sections.push({ id: "regulatory", title: t("sd.nav.regulatory"), icon: "regulatory", body: md(regulatory.regulatoryProcedures, images) });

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
  placeFieldsPages(sections, protocol, t, lang, images);

  // ── Appendix: every concept of every set, compact, on its own pages ──
  if (conceptSets.some((cs) => cs.expression.items.length)) {
    sections.push({ id: "annex", title: t("sd.report.annexConcepts"), icon: "annex", body: conceptAnnex(conceptSets, setName, t, ls("annex-concepts")), newPage: true });
  }

  // The study at a glance, opening the report after the cover.
  const fact = (ic: ReportIcon, label: string, value: string) =>
    value ? `<div class="fact"><span class="fact-ic">${icon(ic, 15)}</span><div><div class="fact-k">${esc(label)}</div><div class="fact-v">${esc(value)}</div></div></div>` : "";
  const facts = [
    fact("studyType", t("sd.generalInfo.studyType"), studyType),
    fact("studyObjective", t("sd.generalInfo.studyObjective"), studyObjective),
    fact("period", t("sd.report.period"), period),
    fact("status", t("sd.generalInfo.status"), gi.status ? statusLabel(gi.status, t) : ""),
    fact("version", t("sd.generalInfo.version"), gi.version),
    fact("design", t("sd.dataSources.studyDesign"), dataSources.studyDesign ? t(`sd.dataSources.${dataSources.studyDesign}`) : ""),
    fact("unit", t("sd.criteria.statisticalUnit"), unit),
    fact("dataModel", t("sd.report.dataModel"), protocol.schema?.presetLabel ?? ""),
    fact("license", t("sd.report.license"), licenseName(protocol.license)),
  ].join("");
  const identity = facts ? `<div class="identity"><div class="identity-title">${esc(t("sd.report.identity"))}</div><div class="fact-grid">${facts}</div></div>` : "";

  const badges = (protocol.badges ?? []).map((b) => badgeHtml(b, opts.badgeCategories ?? [], opts.locale)).join("");
  const meta = [gi.version ? `${t("sd.generalInfo.version")} ${gi.version}` : "", generated].filter(Boolean).join(" · ");

  return { sections, description: gi.description?.trim() ?? "", authors, identity, badges, meta };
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
