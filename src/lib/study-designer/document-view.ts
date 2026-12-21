import { appSectionTitle, holdsAppSection, protocolTemplate, targetTitle, templateFields, type ProtocolTemplate } from "./protocol-template";
import { BUILTIN_SECTIONS, BUILTIN_SECTION_IDS } from "./sections-config";
import { BLOCK_IDS, BUDGET_BLOCK, FIELD_TARGET_IDS, targetUpdate, type BlockId, type FieldTarget } from "./template-builtins";
import type { StudyProtocol } from "./types";

/**
 * The protocol as the built-in documents (the report, the Word and Markdown exports) write it
 * under its template: what the template leaves out is not written, and what it renames is
 * written under its new name. Pure. A protocol on the default template is written as before:
 * the default template holds every section, under the names the documents already use.
 */

/** The labels of the app the documents title its tied fields with, by target. */
const TARGET_LABEL_KEYS: Record<FieldTarget, string> = {
  "context.content": "sd.context.title",
  "objectives.primaryObjective": "sd.objectives.primaryObjective",
  "objectives.primaryEndpoint": "sd.objectives.primaryEndpoint",
  "objectives.secondaryObjectives": "sd.objectives.secondaryObjectives",
  "objectives.secondaryEndpoints": "sd.objectives.secondaryEndpoints",
  "dataSources.studyDesign": "sd.dataSources.studyDesign",
  "dataSources.description": "sd.dataSources.description",
  "sampleSize.content": "sd.sampleSize.contentLabel",
  "missingData.content": "sd.missingData.contentLabel",
  "analysis.software": "sd.analysis.software",
  "regulatory.regulatoryProcedures": "sd.regulatory.regulatoryProcedures",
};

/**
 * The documents' labels under the template: a page of the app's, or a tied field, the template
 * renamed takes its new name (`sd.nav.<section>`, the field's label key); every other key is
 * the app's.
 */
export function documentLabels(t: (key: string) => string, template: ProtocolTemplate, locale: string): (key: string) => string {
  const renamed = new Map<string, string>();
  for (const id of BUILTIN_SECTION_IDS) {
    const title = appSectionTitle(template, id, locale);
    if (title) renamed.set(BUILTIN_SECTIONS[id].labelKey, title);
  }
  for (const target of FIELD_TARGET_IDS) {
    const title = targetTitle(template, target, locale);
    if (title) renamed.set(TARGET_LABEL_KEYS[target], title);
  }
  return renamed.size ? (key) => renamed.get(key) ?? t(key) : t;
}

/**
 * The protocol with what its template leaves out emptied: a tied field's text, a fact of the
 * study, the authors, the timeline's phases, the analyses, the criteria, the data collection's
 * columns. What another part points to stays: the references (cited in the
 * texts), the attachments (linked from them), the variables while the analyses use them, the
 * concept sets while the criteria or the variables do.
 */
export function documentProtocol(protocol: StudyProtocol): StudyProtocol {
  const template = protocolTemplate(protocol);
  const items = templateFields(template);
  const hasBlock = (block: BlockId) => items.some((f) => f.block === block);
  const holds = (section: Parameters<typeof holdsAppSection>[1]) => holdsAppSection(template, section);
  // Every block and tied field held (the default template): the protocol as it is.
  // (The budget is written on its template page, as a field of the template's own: a template holding it or not changes nothing here.)
  if (BLOCK_IDS.every((b) => b === BUDGET_BLOCK || hasBlock(b)) && FIELD_TARGET_IDS.every((target) => items.some((f) => f.target === target))) return protocol;
  let out: StudyProtocol = protocol;
  const patch = (changes: Partial<StudyProtocol>) => (out = { ...out, ...changes });

  for (const target of FIELD_TARGET_IDS) {
    if (items.some((f) => f.target === target)) continue;
    const { section, data } = targetUpdate(out, target, undefined);
    patch({ [section]: data } as Partial<StudyProtocol>);
  }

  const gi = { ...out.generalInfo };
  if (!hasBlock("study-type")) Object.assign(gi, { studyType: "", studyTypeOther: "" });
  if (!hasBlock("study-objective")) Object.assign(gi, { studyObjective: "", studyObjectiveOther: "" });
  if (!hasBlock("version")) gi.version = "";
  if (!hasBlock("study-period")) Object.assign(gi, { startDate: "", endDate: "" });
  if (!hasBlock("authors")) gi.authors = [];
  patch({ generalInfo: gi });

  if (!hasBlock("timeline")) patch({ timeline: { ...out.timeline, phases: [] } });
  if (!hasBlock("analyses")) patch({ analysis: { ...out.analysis, analyses: [] } });
  if (!hasBlock("criteria")) patch({ criteria: { ...out.criteria, children: [] } });
  if (!hasBlock("data-collection") && out.dataCollection) patch({ dataCollection: { ...out.dataCollection, columns: [] } });
  if (!holds("variables") && !hasBlock("analyses")) patch({ variables: [] });
  if (!holds("concept-sets") && !hasBlock("criteria") && !holds("variables")) patch({ conceptSets: [] });
  return out;
}
