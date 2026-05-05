import type {
  StudyProtocol,
  CriteriaGroupNode,
  CriteriaTreeNode,
  CriterionNode,
  AgeCriteriaConfig,
  SexCriteriaConfig,
  DeathCriteriaConfig,
  PeriodCriteriaConfig,
  DurationCriteriaConfig,
  CareSiteCriteriaConfig,
  ConceptCriteriaConfig,
  TextCriteriaConfig,
  TemporalAnchor,
  VariableDefinition,
} from "./types";
import { formatReferenceCitation } from "./reference-utils";
import PizZip from "pizzip";
import Docxtemplater from "docxtemplater";

// ── Markdown stripping ──

function stripMarkdown(text: string): string {
  return text
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/\*\*\*(.+?)\*\*\*/g, "$1")
    .replace(/\*\*(.+?)\*\*/g, "$1")
    .replace(/\*(.+?)\*/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .trim();
}

// ── Criteria tree → plain text ──

function criterionDetailText(
  node: CriterionNode,
  t: (key: string) => string,
): string {
  const c = node.config;
  switch (node.type) {
    case "age": {
      const cfg = c as AgeCriteriaConfig;
      const parts: string[] = [];
      if (cfg.min != null) parts.push(`≥ ${cfg.min}`);
      if (cfg.max != null) parts.push(`≤ ${cfg.max}`);
      const ref = cfg.ageReference === "admission"
        ? t("sd.criteria.ageAdmission")
        : t("sd.criteria.ageCurrent");
      return parts.length > 0 ? `${parts.join(", ")} (${ref})` : ref;
    }
    case "sex": {
      const cfg = c as SexCriteriaConfig;
      return cfg.values.join(", ");
    }
    case "death": {
      const cfg = c as DeathCriteriaConfig;
      const status = cfg.isDead ? t("sd.criteria.deathDeceased") : t("sd.criteria.deathAlive");
      const ref = cfg.deathReference === "visit_detail" ? t("sd.criteria.deathVisitDetail") : t("sd.criteria.deathVisit");
      return `${status} (${ref.toLowerCase()})`;
    }
    case "period": {
      const cfg = c as PeriodCriteriaConfig;
      const parts: string[] = [];
      if (cfg.startDate) parts.push(cfg.startDate);
      if (cfg.endDate) parts.push(cfg.endDate);
      return parts.join(" → ");
    }
    case "duration": {
      const cfg = c as DurationCriteriaConfig;
      const parts: string[] = [];
      const u = cfg.durationUnit === "hours" ? "h" : "j";
      if (cfg.minDays != null) parts.push(`≥ ${cfg.minDays}${u}`);
      if (cfg.maxDays != null) parts.push(`≤ ${cfg.maxDays}${u}`);
      return parts.join(", ");
    }
    case "care_site": {
      const cfg = c as CareSiteCriteriaConfig;
      const items = cfg.items ?? [];
      return items.map((i) => i.label).join(", ");
    }
    case "concept": {
      const cfg = c as ConceptCriteriaConfig;
      const name = cfg.conceptSetName || cfg.eventTableLabel || "";
      const count = cfg.conceptIds.length;
      const suffix = count > 0 ? ` (${count})` : "";
      return `${name}${suffix}`;
    }
    case "text": {
      const cfg = c as TextCriteriaConfig;
      return cfg.description || "";
    }
    default:
      return "";
  }
}

function criteriaTreeToText(
  node: CriteriaTreeNode,
  t: (key: string) => string,
  depth: number,
): string {
  const indent = "  ".repeat(depth);

  if (node.kind === "group") {
    const group = node as CriteriaGroupNode;
    if (group.children.length === 0) return "";
    if (!group.enabled) return "";

    const label = group.label ? ` (${group.label})` : "";
    const prefix = group.exclude ? "NOT " : "";
    const header = depth > 0 ? `${indent}${prefix}${group.operator}${label}:` : "";
    const childLines = group.children
      .map((child) => criteriaTreeToText(child, t, depth > 0 ? depth + 1 : depth))
      .filter(Boolean);
    return header ? [header, ...childLines].join("\n") : childLines.join("\n");
  } else {
    const c = node as CriterionNode;
    if (!c.enabled) return "";
    const prefix = c.exclude ? "NOT: " : "";
    const typeLabel = t(`sd.criteria.type.${c.type}`);
    const detail = criterionDetailText(c, t);
    return `${indent}- ${prefix}${typeLabel}${detail ? ": " + detail : ""}`;
  }
}

function getInclusionCriteriaText(tree: CriteriaGroupNode, t: (key: string) => string): string {
  const inclusionChildren = tree.children.filter((c) => !c.exclude);
  if (inclusionChildren.length === 0) return "";
  return inclusionChildren
    .map((child) => criteriaTreeToText(child, t, 0))
    .filter(Boolean)
    .join("\n");
}

function getExclusionCriteriaText(tree: CriteriaGroupNode, t: (key: string) => string): string {
  const exclusionChildren = tree.children.filter((c) => c.exclude);
  if (exclusionChildren.length === 0) return "";
  return exclusionChildren
    .map((child) => criteriaTreeToText(child, t, 0))
    .filter(Boolean)
    .join("\n");
}

// ── Variables / anchors → plain text ──

function variablesToText(
  variables: VariableDefinition[],
  anchors: TemporalAnchor[],
  t: (key: string) => string,
): string {
  const anchorName = (id: string) => anchors.find((a) => a.id === id)?.name || id;
  const sorted = [...variables].sort((a, b) => a.order - b.order);
  return sorted
    .map((v) => {
      const parts = [v.name];
      if (v.dataType) parts.push(t(`sd.dataType.${v.dataType}`));
      if (v.unit) parts.push(`[${v.unit}]`);
      if (v.temporalAnchor) parts.push(anchorName(v.temporalAnchor));
      if (v.timeWindowStart != null || v.timeWindowEnd != null) {
        parts.push(
          `${v.timeWindowStart ?? "..."} → ${v.timeWindowEnd ?? "..."} ${t(`sd.timeUnit.${v.timeWindowUnit}`)}`,
        );
      }
      if (v.aggregateFunction) parts.push(t(`sd.agg.${v.aggregateFunction}`));
      return `- ${parts.join(" | ")}`;
    })
    .join("\n");
}

function anchorsToText(anchors: TemporalAnchor[]): string {
  if (anchors.length === 0) return "";
  return [...anchors]
    .sort((a, b) => a.order - b.order)
    .map((a) => `- ${a.name}${a.description ? ": " + a.description : ""}`)
    .join("\n");
}

// ── Data mapping ──

function buildTemplateData(
  protocol: StudyProtocol,
  t: (key: string) => string,
): Record<string, string> {
  const {
    generalInfo: gi,
    context,
    objectives,
    criteria,
    variables,
    analysis,
    dataSources,
    sampleSize,
    missingData,
    regulatory,
    references,
    anchors,
    conceptSets,
  } = protocol;

  // Authors
  const authors = gi.authors
    .map((a) => {
      const name = `${a.firstName} ${a.lastName}`.trim();
      const parts = [name];
      if (a.role) parts.push(a.role);
      if (a.institution) parts.push(a.institution);
      if (a.email) parts.push(a.email);
      return parts.join(", ");
    })
    .join("\n");

  // Concept sets
  const conceptSetsText = conceptSets
    .map((cs) => {
      const items = cs.expression.items
        .map(
          (item) =>
            `  - ${item.concept.conceptName} (${item.concept.vocabularyId}: ${item.concept.conceptCode})`,
        )
        .join("\n");
      const desc = cs.metadata?.description ? `\n  ${cs.metadata.description}` : "";
      return `- ${cs.name}${desc}${items ? "\n" + items : ""}`;
    })
    .join("\n\n");

  // References
  const referencesText = [...references]
    .sort((a, b) => a.order - b.order)
    .map((r, i) => `${i + 1}. ${formatReferenceCitation(r, protocol.citationStyle)}`)
    .join("\n");

  return {
    // Simple fields
    acronym: gi.acronym || "",
    title: gi.title || "",
    version: gi.version || "",
    status: gi.status ? t(`sd.status.${gi.status}`) : "",
    study_type: gi.studyType
      ? gi.studyType === "other" && gi.studyTypeOther
        ? gi.studyTypeOther
        : t(`sd.studyType.${gi.studyType}`)
      : "",
    start_date: gi.startDate || "",
    end_date: gi.endDate || "",
    authors,

    // Multi-line markdown content
    context: stripMarkdown(context.content || ""),
    primary_objective: stripMarkdown(objectives.primaryObjective || ""),
    primary_endpoint: stripMarkdown(objectives.primaryEndpoint || ""),
    secondary_objectives: objectives.secondaryObjectives
      .map((o) => `- ${stripMarkdown(o)}`)
      .join("\n"),
    secondary_endpoints: objectives.secondaryEndpoints
      .map((e) => `- ${stripMarkdown(e)}`)
      .join("\n"),

    // Complex structures
    inclusion_criteria: getInclusionCriteriaText(criteria, t),
    non_inclusion_criteria: getExclusionCriteriaText(criteria, t),
    anchors: anchorsToText(anchors),
    variables: variablesToText(variables, anchors, t),

    // Other markdown sections
    software: stripMarkdown(analysis.software || ""),
    sample_size: stripMarkdown(sampleSize.content || ""),
    missing_data: stripMarkdown(missingData.content || ""),
    regulatory: stripMarkdown(regulatory.regulatoryProcedures || ""),
    data_sources: stripMarkdown(dataSources.description || ""),
    references: referencesText,
    concept_sets: conceptSetsText,
  };
}

// ── Main export function ──

export async function exportFromTemplate(
  protocol: StudyProtocol,
  t: (key: string) => string,
  templateArrayBuffer: ArrayBuffer,
): Promise<Blob> {
  const zip = new PizZip(templateArrayBuffer);
  const doc = new Docxtemplater(zip, {
    paragraphLoop: true,
    linebreaks: true,
    delimiters: { start: "[[", end: "]]" },
  });

  const data = buildTemplateData(protocol, t);
  doc.render(data);

  return doc.getZip().generate({
    type: "blob",
    mimeType:
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  });
}

// ── Placeholder reference for UI ──

export const TEMPLATE_PLACEHOLDERS = [
  { tag: "acronym", descKey: "sd.export.tpl.acronym" },
  { tag: "title", descKey: "sd.export.tpl.title" },
  { tag: "version", descKey: "sd.export.tpl.version" },
  { tag: "status", descKey: "sd.export.tpl.status" },
  { tag: "study_type", descKey: "sd.export.tpl.studyType" },
  { tag: "start_date", descKey: "sd.export.tpl.startDate" },
  { tag: "end_date", descKey: "sd.export.tpl.endDate" },
  { tag: "authors", descKey: "sd.export.tpl.authors" },
  { tag: "context", descKey: "sd.export.tpl.context" },
  { tag: "primary_objective", descKey: "sd.export.tpl.primaryObjective" },
  { tag: "primary_endpoint", descKey: "sd.export.tpl.primaryEndpoint" },
  { tag: "secondary_objectives", descKey: "sd.export.tpl.secondaryObjectives" },
  { tag: "secondary_endpoints", descKey: "sd.export.tpl.secondaryEndpoints" },
  { tag: "inclusion_criteria", descKey: "sd.export.tpl.inclusionCriteria" },
  { tag: "non_inclusion_criteria", descKey: "sd.export.tpl.nonInclusionCriteria" },
  { tag: "anchors", descKey: "sd.export.tpl.anchors" },
  { tag: "variables", descKey: "sd.export.tpl.variables" },
  { tag: "software", descKey: "sd.export.tpl.software" },
  { tag: "sample_size", descKey: "sd.export.tpl.sampleSize" },
  { tag: "missing_data", descKey: "sd.export.tpl.missingData" },
  { tag: "regulatory", descKey: "sd.export.tpl.regulatory" },
  { tag: "data_sources", descKey: "sd.export.tpl.dataSources" },
  { tag: "references", descKey: "sd.export.tpl.references" },
  { tag: "concept_sets", descKey: "sd.export.tpl.conceptSets" },
] as const;
