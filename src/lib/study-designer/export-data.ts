import type { StudyProtocol, CriteriaGroupNode, TemporalAnchor, VariableDefinition, ConceptSet } from "./types";
import { personAffiliation } from "./person";
import { formatReferenceCitation } from "./reference-utils";
import { localizedLabel } from "./localized-labels";
import { pageFields, protocolTemplate, protocolFieldValues } from "./protocol-template";
import { fieldValueText, readFieldValue, tableCellText, type TableRow } from "./template-fields";
import { fieldsPageOutput, type PageOutput } from "./fields-output";
import { budgetTables } from "./budget-output";
import { BUDGET_BLOCK } from "./template-builtins";
import { protocolView } from "./protocol-texts";
import { stripMarkdown } from "./markdown-blocks";
import { criteriaLines } from "./report/describe-criteria";
import { getConceptSetName } from "./concept-sets";
import { statusLabel } from "./protocol-statuses";

export { stripMarkdown };

// ── Criteria → plain text ──

/**
 * The criteria a list holds as plain text, as the report writes them (`describeCriterion`): the
 * top-level ones that exclude (`exclusion`) or not, each group with its criteria indented under
 * it. What is turned off is left out; the list's own title says which it is, so its first level
 * carries no NOT.
 */
function criteriaText(tree: CriteriaGroupNode, t: (key: string) => string, exclusion: boolean): string {
  const nodes = tree.children.filter((c) => c.exclude === exclusion);
  return criteriaLines(nodes, t, { skipDisabled: true, plainTop: exclusion })
    .map((l) => `${"  ".repeat(l.depth)}- ${l.text}${l.group ? t("sd.report.colon").trimEnd() : ""}`)
    .join("\n");
}

/** A concept as the documents list it: its name, and its vocabulary and code when it has one. */
export function conceptLine(concept: ConceptSet["expression"]["items"][number]["concept"]): string {
  const code = concept.conceptCode ? `${concept.vocabularyId ? `${concept.vocabularyId}: ` : ""}${concept.conceptCode}` : concept.vocabularyId ?? "";
  return code ? `${concept.conceptName} (${code})` : concept.conceptName;
}

// ── Variables / anchors → plain text ──

function variablesToText(
  variables: VariableDefinition[],
  anchors: TemporalAnchor[],
  t: (key: string) => string,
  locale: string,
): string {
  const anchorName = (id: string) => {
    const a = anchors.find((x) => x.id === id);
    return (a && localizedLabel(a, "name", locale)) || id;
  };
  const sorted = [...variables].sort((a, b) => a.order - b.order);
  return sorted
    .map((v) => {
      const parts = [localizedLabel(v, "name", locale)];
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

function anchorsToText(anchors: TemporalAnchor[], locale: string): string {
  if (anchors.length === 0) return "";
  return [...anchors]
    .sort((a, b) => a.order - b.order)
    .map((a) => {
      const description = localizedLabel(a, "description", locale);
      return `- ${localizedLabel(a, "name", locale)}${description ? ": " + description : ""}`;
    })
    .join("\n");
}

// ── Data mapping ──

/**
 * The values of the placeholders, as plain text: the Word export's, and the base of the HTML
 * and Markdown exports' (`export-render.ts`). Besides the fixed tags, each field of the
 * template's own pages is `fields.<id>` and each such page `pages.<id>` (its written fields).
 */
export function buildTemplateData(
  source: StudyProtocol,
  t: (key: string) => string,
  locale: string,
): Record<string, string> {
  // Its free texts in that language (`protocol-texts.ts`).
  const protocol = protocolView(source, locale);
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
      const name = [a.title, a.firstName, a.lastName].map((s) => s?.trim()).filter(Boolean).join(" ");
      const parts = [name];
      if (a.role) parts.push(a.role);
      const affiliation = personAffiliation(a, locale);
      if (affiliation) parts.push(affiliation);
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
            `  - ${conceptLine(item.concept)}`,
        )
        .join("\n");
      const desc = cs.metadata?.description ? `\n  ${cs.metadata.description}` : "";
      return `- ${getConceptSetName(cs, locale) || cs.name}${desc}${items ? "\n" + items : ""}`;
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
    status: gi.status ? statusLabel(gi.status, t) : "",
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
    inclusion_criteria: criteriaText(criteria, t, false),
    non_inclusion_criteria: criteriaText(criteria, t, true),
    anchors: anchorsToText(anchors, locale),
    variables: variablesToText(variables, anchors, t, locale),

    // Other markdown sections
    software: stripMarkdown(analysis.software || ""),
    sample_size: stripMarkdown(sampleSize.content || ""),
    missing_data: stripMarkdown(missingData.content || ""),
    regulatory: stripMarkdown(regulatory.regulatoryProcedures || ""),
    data_sources: stripMarkdown(dataSources.description || ""),
    references: referencesText,
    concept_sets: conceptSetsText,
    ...fieldsData(protocol, t, locale),
  };
}

/** `fields.<id>` and `pages.<id>` for the template's pages (their fields, tied ones included), as plain text. */
export function fieldsData(protocol: StudyProtocol, t: (key: string) => string, locale: string): Record<string, string> {
  const out: Record<string, string> = {};
  const template = protocolTemplate(protocol);
  const values = protocolFieldValues(template, protocol);
  for (const page of template.sections) {
    for (const field of pageFields(page)) {
      // The budget: its tables as text, each under its name.
      if (field.block === BUDGET_BLOCK) out[`fields.${field.id}`] = budgetTables(field.id, field.budget, protocol.budget, t, locale).map((x) => [x.label, x.headers.join(" | "), ...x.rows.map((r) => r.join(" | "))].join("\n")).join("\n\n");
      if (field.type === "block") continue;
      const value = readFieldValue(field, values[field.id]);
      if (field.type === "table") {
        const rows = (value as TableRow[] | undefined) ?? [];
        const columns = field.columns ?? [];
        out[`fields.${field.id}`] = rows
          .filter((r) => Object.values(r.cells).some((c) => c.trim()))
          .map((r) => columns.map((c) => tableCellText(c, r.cells[c.id], t, locale)).join(" | "))
          .join("\n");
      } else {
        const text = fieldValueText(field, value, t, locale);
        out[`fields.${field.id}`] = field.type === "markdown" ? stripMarkdown(text) : text;
      }
      // Its tag, when the template gave it one (`export-tags.ts`): the same value.
      if (field.tag && !field.target) out[field.tag] = out[`fields.${field.id}`];
    }
    const written = fieldsPageOutput(page, values, t, locale, protocol.budget);
    out[`pages.${page.id}`] = written ? pageOutputText(written) : "";
  }
  return out;
}

/** A template page's written fields as plain text: a tab's name, then each field's label and value. */
export function pageOutputText(out: PageOutput): string {
  return out.parts
    .map((part) => {
      const fields = part.fields.map((f) => {
        const value = f.kind === "list" ? f.items.map((x) => `- ${x}`).join("\n") : f.kind === "table" ? [f.headers.join(" | "), ...f.rows.map((r) => r.join(" | "))].join("\n") : f.kind === "markdown" ? stripMarkdown(f.text) : f.text;
        return `${f.label}\n${value}`;
      });
      return [part.title, ...fields].filter(Boolean).join("\n\n");
    })
    .join("\n\n");
}

