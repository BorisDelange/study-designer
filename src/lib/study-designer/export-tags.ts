import type { BlockId, FieldTarget } from "./template-builtins";
import type { ProtocolTemplate } from "./protocol-template";
import type { TemplateField } from "./template-fields";
import { TEMPLATE_PLACEHOLDERS } from "./template-placeholders";

/**
 * The tags (placeholders) an export template writes a protocol's values with, `[[tag]]`, on two
 * levels: the app's items (its blocks and tied fields) come with theirs, named once and for all;
 * a template's own field takes the tag chosen in its settings (`TemplateField.tag`), and is in
 * the exports only then. A tag is a lowercase name, unique in the template and never one of the
 * app's. Pure; `export-data.ts` writes the values, `export-starters.ts` the default exports.
 */

export const TAG_PATTERN = /^[a-z][a-z0-9_]{0,39}$/;

/** The loops of the HTML and Markdown exports, and the tags of each item. */
export const LOOP_TAGS = {
  authors_list: ["name", "role", "profession", "affiliations", "email", "orcid"],
  references_list: ["number", "citation"],
  secondary_objectives_list: ["text"],
} as const;
export type LoopTag = keyof typeof LOOP_TAGS;

/** The tags each tied field writes. */
export const TARGET_TAGS: Record<FieldTarget, readonly string[]> = {
  "context.content": ["context"],
  "objectives.primaryObjective": ["primary_objective"],
  "objectives.primaryEndpoint": ["primary_endpoint"],
  "objectives.secondaryObjectives": ["secondary_objectives", "secondary_objectives_list"],
  "objectives.secondaryEndpoints": ["secondary_endpoints"],
  "dataSources.studyDesign": [],
  "dataSources.description": ["data_sources"],
  "sampleSize.content": ["sample_size"],
  "missingData.content": ["missing_data"],
  "analysis.software": ["software"],
  "regulatory.regulatoryProcedures": ["regulatory"],
};

/** The tags each block writes; a block with none is not in the exports (a timeline, scripts…). */
export const BLOCK_TAGS: Partial<Record<BlockId, readonly string[]>> = {
  identity: ["acronym", "title"],
  "study-type": ["study_type"],
  status: ["status"],
  version: ["version"],
  "study-period": ["start_date", "end_date"],
  authors: ["authors", "authors_list"],
  criteria: ["inclusion_criteria", "non_inclusion_criteria"],
  variables: ["variables", "anchors"],
  "concept-sets": ["concept_sets"],
  references: ["references", "references_list"],
};

/** The tags written in Markdown (rendered in an HTML export, as written in a Markdown one). */
export const MARKDOWN_TAGS = new Set(["context", "primary_objective", "primary_endpoint", "software", "sample_size", "missing_data", "regulatory", "data_sources", "readme"]);

/** The app's tags: never a field's. Each loop's item tags too, so that a field's tag never hides one inside a loop. */
export const RESERVED_TAGS: ReadonlySet<string> = new Set<string>([
  ...TEMPLATE_PLACEHOLDERS.map((p) => p.tag),
  ...Object.keys(LOOP_TAGS),
  ...Object.values(LOOP_TAGS).flat(),
  "readme",
  "fields",
  "pages",
]);

/** The tags an item of a template writes: the app's for a block or a tied field, the chosen one for a field of its own. */
export function itemTags(field: Pick<TemplateField, "block" | "target" | "tag" | "type">): readonly string[] {
  if (field.block) return BLOCK_TAGS[field.block] ?? [];
  if (field.target) return TARGET_TAGS[field.target];
  return field.tag ? [field.tag] : [];
}

/** Every tag of the template's own fields, with the field that holds it. */
function ownTags(template: ProtocolTemplate): Map<string, string> {
  const out = new Map<string, string>();
  for (const page of template.sections) {
    const fields = page.kind === "fields" ? [...(page.fields ?? []), ...(page.tabs ?? []).flatMap((x) => x.fields)] : [];
    for (const f of fields) if (f.tag && !f.block && !f.target) out.set(f.tag, f.id);
  }
  return out;
}

export type TagProblem = "format" | "reserved" | "taken";

/** Why `tag` cannot be the field's: not a tag's form, one of the app's, or another field's. */
export function tagProblem(template: ProtocolTemplate, fieldId: string, tag: string): TagProblem | null {
  if (!TAG_PATTERN.test(tag)) return "format";
  if (RESERVED_TAGS.has(tag)) return "reserved";
  const holder = ownTags(template).get(tag);
  return holder && holder !== fieldId ? "taken" : null;
}

/** A free tag made from a field's label: `Organisme financeur` → `organisme_financeur`. */
export function suggestTag(template: ProtocolTemplate, label: string, fieldId = ""): string {
  const slug =
    label
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "")
      .replace(/^(\d)/, "f_$1")
      .slice(0, 36) || "field";
  let tag = slug;
  for (let i = 2; tagProblem(template, fieldId, tag); i++) tag = `${slug}_${i}`;
  return tag;
}
