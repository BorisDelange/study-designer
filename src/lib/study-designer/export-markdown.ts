import { formatReferenceCitation } from "./reference-utils";
import type { StudyProtocol, ReferenceItem } from "./types";
import { localizedLabel } from "./localized-labels";
import { attachmentMarkdown, formatFileSize, protocolAttachments } from "./attachments";
import { licenseName, licenseUrl } from "./protocol-summary";
import { personAffiliation, professionLabel } from "./person";

function toSqlId(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "");
}


export function exportToMarkdown(
  protocol: StudyProtocol,
  t: (key: string) => string,
  /** The language of the labels written in each language (a variable's name). */
  locale = "fr",
): string {
  const lines: string[] = [];
  const { generalInfo: gi, context, objectives, criteria, variables, analysis, timeline, dataSources, regulatory, sampleSize, missingData, references, customSections, anchors, conceptSets } = protocol;
  const anchorName = (id: string) => {
    const a = anchors.find((x) => x.id === id);
    return (a && localizedLabel(a, "name", locale)) || id;
  };

  // Title
  const heading = gi.acronym ? `${gi.acronym} — ${gi.title}` : gi.title;
  lines.push(`# ${heading || t("sd.export.untitled")}`);
  lines.push("");
  if (gi.description?.trim()) {
    lines.push(`> ${gi.description.trim().split("\n").join("\n> ")}`);
    lines.push("");
  }

  // Metadata
  if (gi.studyType) {
    const typeLabel = gi.studyType === "other" && gi.studyTypeOther ? gi.studyTypeOther : t(`sd.studyType.${gi.studyType}`);
    lines.push(`**${t("sd.general.studyType")}**: ${typeLabel}`);
  }
  if (gi.studyObjective) {
    const objLabel = gi.studyObjective === "other" && gi.studyObjectiveOther ? gi.studyObjectiveOther : t(`sd.studyObjective.${gi.studyObjective}`);
    lines.push(`**${t("sd.generalInfo.studyObjective")}**: ${objLabel}`);
  }
  if (gi.startDate || gi.endDate) lines.push(`**${t("sd.general.period")}**: ${gi.startDate || "?"} — ${gi.endDate || "?"}`);
  if (gi.version) lines.push(`**${t("sd.general.version")}**: ${gi.version}`);
  if (protocol.license) {
    const url = licenseUrl(protocol.license, locale);
    const name = licenseName(protocol.license);
    if (name) lines.push(`**${t("sd.report.license")}**: ${url ? `[${name}](${url})` : name}`);
  }
  if (gi.status) lines.push(`**${t("sd.general.status")}**: ${t(`sd.status.${gi.status}`)}`);
  lines.push("");

  // Table of contents
  lines.push("---");
  lines.push("");
  lines.push("## Table of contents");
  lines.push("");
  const tocSections: [string, boolean][] = [];
  if (gi.authors.length > 0) tocSections.push([t("sd.general.authors"), true]);
  if (context.content) tocSections.push([t("sd.nav.context"), true]);
  if (objectives.primaryObjective || objectives.secondaryObjectives.length > 0) tocSections.push([t("sd.nav.objectives"), true]);
  if (dataSources.description || dataSources.studyDesign) tocSections.push([t("sd.nav.dataSources"), true]);
  if (criteria.children.length > 0) tocSections.push([t("sd.nav.criteria"), true]);
  if (conceptSets.length > 0) tocSections.push([t("sd.nav.conceptSets"), true]);
  if (variables.length > 0) tocSections.push([t("sd.nav.variables"), true]);
  if (sampleSize.content) tocSections.push([t("sd.nav.sampleSize"), true]);
  if (missingData.content) tocSections.push([t("sd.nav.missingData"), true]);
  if (analysis.analyses.length > 0 || analysis.software) tocSections.push([t("sd.nav.analysis"), true]);
  if (timeline.phases.length > 0) tocSections.push([t("sd.nav.timeline"), true]);
  if (regulatory.regulatoryProcedures) tocSections.push([t("sd.nav.regulatory"), true]);
  if (references.length > 0) tocSections.push([t("sd.nav.references"), true]);
  customSections.forEach((s) => { if (s.title || s.content) tocSections.push([s.title || t("sd.customSections.sectionTitle"), true]); });
  const attachments = protocolAttachments(protocol);
  if (attachments.length > 0) tocSections.push([t("sd.nav.attachments"), true]);

  tocSections.forEach(([title]) => {
    const anchor = title.toLowerCase().replace(/[^a-z0-9\s]/g, "").replace(/\s+/g, "-");
    lines.push(`- [${title}](#${anchor})`);
  });
  lines.push("");
  lines.push("---");
  lines.push("");

  // Authors
  if (gi.authors.length > 0) {
    lines.push(`## ${t("sd.general.authors")}`);
    lines.push("");
    lines.push(`| ${t("sd.generalInfo.authorName")} | ${t("sd.generalInfo.authorRole")} | ${t("sd.generalInfo.authorProfession")} | ${t("sd.generalInfo.authorInstitution")} | ${t("sd.generalInfo.authorEmail")} |`);
    lines.push("|---|---|---|---|---|");
    gi.authors.forEach((a) => {
      const fullName = [a.title, a.firstName, a.lastName].map((s) => s?.trim()).filter(Boolean).join(" ");
      const profLabel = professionLabel(a, t, locale);
      lines.push(`| ${fullName} | ${a.role} | ${profLabel} | ${personAffiliation(a, locale)} | ${a.email} |`);
    });
    lines.push("");
  }

  // Context
  if (context.content) {
    lines.push(`## ${t("sd.nav.context")}`);
    lines.push("");
    lines.push(context.content);
    lines.push("");
  }

  // Objectives
  if (objectives.primaryObjective || objectives.secondaryObjectives.length > 0) {
    lines.push(`## ${t("sd.nav.objectives")}`);
    lines.push("");
    if (objectives.primaryObjective) { lines.push(`### ${t("sd.objectives.primaryObjective")}`); lines.push(""); lines.push(objectives.primaryObjective); lines.push(""); }
    if (objectives.primaryEndpoint) { lines.push(`### ${t("sd.objectives.primaryEndpoint")}`); lines.push(""); lines.push(objectives.primaryEndpoint); lines.push(""); }
    if (objectives.secondaryObjectives.length > 0) {
      lines.push(`### ${t("sd.objectives.secondaryObjectives")}`);
      lines.push("");
      objectives.secondaryObjectives.forEach((o) => lines.push(`- ${o}`));
      lines.push("");
    }
    if (objectives.secondaryEndpoints.length > 0) {
      lines.push(`### ${t("sd.objectives.secondaryEndpoints")}`);
      lines.push("");
      objectives.secondaryEndpoints.forEach((e) => lines.push(`- ${e}`));
      lines.push("");
    }
  }

  // Data sources
  if (dataSources.description || dataSources.studyDesign) {
    lines.push(`## ${t("sd.nav.dataSources")}`);
    lines.push("");
    if (dataSources.studyDesign) {
      lines.push(`**${t("sd.dataSources.studyDesign")}**: ${t(`sd.dataSources.${dataSources.studyDesign}`)}`);
      lines.push("");
    }
    if (dataSources.description) {
      lines.push(dataSources.description);
      lines.push("");
    }
  }

  // Criteria
  if (criteria.children.length > 0) {
    lines.push(`## ${t("sd.nav.criteria")}`);
    lines.push("");
    renderCriteriaTree(criteria, lines, t, 0);
    lines.push("");
  }

  // Concept Sets
  if (conceptSets.length > 0) {
    lines.push(`## ${t("sd.nav.conceptSets")}`);
    lines.push("");
    conceptSets.forEach((cs) => {
      lines.push(`### ${cs.name}`);
      lines.push("");
      if (cs.metadata?.description) {
        lines.push(cs.metadata.description);
        lines.push("");
      }
      cs.expression.items.forEach((item) => {
        lines.push(`- ${item.concept.conceptName} (${item.concept.vocabularyId}: ${item.concept.conceptCode})`);
      });
      lines.push("");
    });
  }

  // Variables
  if (variables.length > 0) {
    lines.push(`## ${t("sd.nav.variables")}`);
    lines.push("");
    lines.push(`| ${t("sd.variables.identifier")} | ${t("sd.variables.name")} | ${t("sd.variables.dataType")} | ${t("sd.variables.unit")} | ${t("sd.variables.temporalAnchor")} | ${t("sd.variables.timeWindow")} | ${t("sd.variables.aggregateFunction")} |`);
    lines.push("|---|---|---|---|---|---|---|");
    [...variables].sort((a, b) => a.order - b.order).forEach((v) => {
      const tw = (v.timeWindowStart != null || v.timeWindowEnd != null)
        ? `${v.timeWindowStart ?? "∞"} → ${v.timeWindowEnd ?? "∞"} ${t(`sd.timeUnit.${v.timeWindowUnit}`)}`
        : "";
      lines.push(`| ${v.sqlId || toSqlId(v.name)} | ${localizedLabel(v, "name", locale)} | ${v.dataType ? t(`sd.dataType.${v.dataType}`) : ""} | ${v.unit} | ${v.temporalAnchor ? anchorName(v.temporalAnchor) : ""} | ${tw} | ${v.aggregateFunction ? t(`sd.agg.${v.aggregateFunction}`) : ""} |`);
    });
    lines.push("");
  }

  // Sample size
  if (sampleSize.content) {
    lines.push(`## ${t("sd.nav.sampleSize")}`);
    lines.push("");
    lines.push(sampleSize.content);
    lines.push("");
  }

  // Missing data
  if (missingData.content) {
    lines.push(`## ${t("sd.nav.missingData")}`);
    lines.push("");
    lines.push(missingData.content);
    lines.push("");
  }

  // Analysis
  if (analysis.analyses.length > 0 || analysis.software) {
    lines.push(`## ${t("sd.nav.analysis")}`);
    lines.push("");
    if (analysis.analyses.length > 0) {
      const sorted = [...analysis.analyses].sort((a, b) => a.order - b.order);
      sorted.forEach((item) => {
        lines.push(`### ${localizedLabel(item, "name", locale)}`);
        lines.push("");
        const endpointSuffix = item.endpointType ? ` — **${t("sd.analysis.endpointType")}**: ${t(`sd.analysis.endpointType.${item.endpointType}`)}` : "";
        lines.push(`**${t("sd.analysis.analysisType")}**: ${t(`sd.analysis.type.${item.type}`)}${endpointSuffix}`);
        lines.push("");
        const description = localizedLabel(item, "description", locale);
        if (description) { lines.push(description); lines.push(""); }
        const varRefs: string[] = [];
        if (item.outcomeVariableId) {
          const v = variables.find((vr) => vr.id === item.outcomeVariableId);
          if (v) varRefs.push(`- **${t("sd.analysis.outcome")}**: ${localizedLabel(v, "name", locale)}`);
        }
        if (item.covariateVariableIds.length > 0) {
          const names = item.covariateVariableIds
            .map((id) => variables.find((vr) => vr.id === id))
            .map((vr) => (vr ? localizedLabel(vr, "name", locale) : ""))
            .filter(Boolean);
          if (names.length > 0) varRefs.push(`- **${t("sd.analysis.covariates")}**: ${names.join(", ")}`);
        }
        if (varRefs.length > 0) { varRefs.forEach((ref) => lines.push(ref)); lines.push(""); }
      });
    }
    if (analysis.software) { lines.push(`### ${t("sd.analysis.software")}`); lines.push(""); lines.push(analysis.software); lines.push(""); }
  }

  // Timeline
  if (timeline.phases.length > 0) {
    lines.push(`## ${t("sd.nav.timeline")}`);
    lines.push("");
    lines.push(`| ${t("sd.timeline.phaseName")} | ${t("sd.general.startDate")} | ${t("sd.general.endDate")} | ${t("sd.variables.description")} |`);
    lines.push("|---|---|---|---|");
    [...timeline.phases].sort((a, b) => a.order - b.order).forEach((p) => {
      lines.push(`| ${localizedLabel(p, "name", locale)} | ${p.startDate || ""} | ${p.endDate || ""} | ${localizedLabel(p, "description", locale)} |`);
    });
    lines.push("");
  }

  // Regulatory
  if (regulatory.regulatoryProcedures) {
    lines.push(`## ${t("sd.nav.regulatory")}`);
    lines.push("");
    lines.push(regulatory.regulatoryProcedures);
    lines.push("");
  }

  // References
  if (references.length > 0) {
    lines.push(`## ${t("sd.nav.references")}`);
    lines.push("");
    references.forEach((r, i) => {
      const citation = formatReferenceCitation(r, protocol.citationStyle);
      lines.push(`${i + 1}. ${citation}`);
    });
    lines.push("");
  }

  // Custom sections
  customSections.forEach((s) => {
    if (s.title || s.content) {
      lines.push(`## ${s.title || t("sd.customSections.sectionTitle")}`);
      lines.push("");
      if (s.content) lines.push(s.content);
      lines.push("");
    }
  });

  // Attachments: links to the files, which the export puts beside the text (attachments/).
  if (attachments.length > 0) {
    lines.push(`## ${t("sd.nav.attachments")}`);
    lines.push("");
    for (const a of attachments) {
      const description = localizedLabel(a, "description", locale);
      const link = attachmentMarkdown({ ...a, mimeType: "" });
      lines.push(`- ${link} (${formatFileSize(a.size, locale)})${description ? ` ${locale === "fr" ? ":" : "—"} ${description}` : ""}`);
    }
    lines.push("");
  }

  return lines.join("\n");
}

function renderCriteriaTree(
  node: { kind: string; operator?: string; children?: unknown[]; label?: string; exclude?: boolean; enabled?: boolean; type?: string; config?: unknown },
  lines: string[],
  t: (key: string) => string,
  depth: number,
) {
  const indent = "  ".repeat(depth);
  if (node.kind === "group") {
    const group = node as { operator: string; children: unknown[]; exclude: boolean; label?: string };
    if (group.children.length === 0) return;
    const label = group.label ? ` (${group.label})` : "";
    lines.push(`${indent}- **${group.exclude ? "NOT " : ""}${group.operator}**${label}:`);
    (group.children as unknown[]).forEach((child) =>
      renderCriteriaTree(child as typeof node, lines, t, depth + 1),
    );
  } else {
    const c = node as { type: string; exclude: boolean; enabled: boolean };
    const prefix = c.exclude ? "NOT: " : "";
    const disabled = !c.enabled ? " ~~(disabled)~~" : "";
    const typeLabel = t(`sd.criteria.type.${c.type}`);
    lines.push(`${indent}- ${prefix}${typeLabel}${disabled}`);
  }
}
