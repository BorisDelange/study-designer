import { budgetTotals, readBudget, readBudgetConfig } from "./budget";
import { protocolTemplate, templateFields, type LocalizedText } from "./protocol-template";
import { BUDGET_BLOCK } from "./template-builtins";
import { isOwnField, readFieldValue, type TemplateField } from "./template-fields";
import type { CriteriaTreeNode, StudyProtocol } from "./types";

/**
 * What the statistics count of a protocol (docs/planning/research-portfolio-plan.md §5): its
 * status and history, template, badges, the values of its typed fields, and indicators read from
 * its content. Worked out by the page from the document and its template; in server mode sent
 * with each write and kept by the server (`Protocol.facets`), which never reads the template logic.
 * A pure function of the document: the same protocol gives the same facets.
 */

export const FACETS_VERSION = 1;

/** The field types a statistic groups by: a choice, several, yes or no, a number, a date. */
export const COUNTED_FIELD_TYPES = ["choice", "multi-choice", "yes-no", "number", "date"] as const;
export type CountedFieldType = (typeof COUNTED_FIELD_TYPES)[number];

export interface FacetField {
  /**
   * The field across templates: `tag:<tag>` when it has a tag (a "multicentre" field tagged
   * alike in every template is one dimension), else `field:<template lineage>:<field id>`.
   */
  key: string;
  type: CountedFieldType;
  label: LocalizedText;
  /** A choice's or a multiple choice's ids; a yes-no's boolean; a number; an ISO date. Absent: not filled. */
  value?: string[] | boolean | number | string;
  /** The choices' labels, by id (a statistic names the groups with them). */
  options?: Record<string, LocalizedText>;
  unit?: string;
}

export interface FacetIndicators {
  variables: number;
  conceptSets: number;
  criteria: number;
  /** The budget's total, in cents, and its currency; absent when the template has no budget or it has no line. */
  budget?: { total: number; currency: string };
}

export interface ProtocolFacets {
  v: typeof FACETS_VERSION;
  name: string;
  status: string;
  /** The dated status changes, oldest first. */
  history: { status: string; at: string }[];
  createdAt: string;
  updatedAt: string;
  template: { id: string; name: LocalizedText };
  studyType: string;
  /** The badges' labels as written (`AAP::Datae`). */
  badges: string[];
  fields: FacetField[];
  indicators: FacetIndicators;
}

const counted = (f: TemplateField): f is TemplateField & { type: CountedFieldType } => isOwnField(f) && (COUNTED_FIELD_TYPES as readonly string[]).includes(f.type);

/** A field's key across templates. */
export function facetFieldKey(field: Pick<TemplateField, "id" | "tag">, templateLineage: string): string {
  return field.tag ? `tag:${field.tag}` : `field:${templateLineage}:${field.id}`;
}

function countCriteria(node: CriteriaTreeNode | undefined): number {
  if (!node) return 0;
  return node.kind === "group" ? (node.children ?? []).reduce((n, c) => n + countCriteria(c), 0) : 1;
}

function budgetIndicator(protocol: StudyProtocol, fields: readonly TemplateField[]): FacetIndicators["budget"] {
  const block = fields.find((f) => f.block === BUDGET_BLOCK);
  if (!block || !protocol.budget) return undefined;
  const config = readBudgetConfig(block.budget);
  const budget = readBudget(protocol.budget);
  if (budget.lines.length === 0) return undefined;
  return { total: budgetTotals(config, budget).total, currency: config.currency };
}

export function protocolFacets(protocol: StudyProtocol): ProtocolFacets {
  const template = protocolTemplate(protocol);
  const all = templateFields(template);
  const fields: FacetField[] = all.filter(counted).map((f) => {
    const value = readFieldValue(f, protocol.fields?.[f.id]) as FacetField["value"];
    const out: FacetField = { key: facetFieldKey(f, template.lineageId), type: f.type, label: f.label };
    if (value !== undefined && !(Array.isArray(value) && value.length === 0)) out.value = f.type === "choice" ? [value as string] : value;
    if (f.options?.length) out.options = Object.fromEntries(f.options.map((o) => [o.id, o.label]));
    if (f.unit) out.unit = f.unit;
    return out;
  });
  const info = protocol.generalInfo;
  return {
    v: FACETS_VERSION,
    name: info?.acronym?.trim() || info?.title?.trim() || protocol.name || "",
    status: info?.status ?? "",
    history: (protocol.statusHistory ?? []).filter((h) => h.at).map((h) => ({ status: h.status, at: h.at })),
    createdAt: protocol.createdAt ?? "",
    updatedAt: protocol.updatedAt ?? "",
    template: { id: template.lineageId, name: template.name },
    studyType: info?.studyType ?? "",
    badges: (protocol.badges ?? []).map((b) => b.label),
    fields,
    indicators: {
      variables: protocol.variables?.length ?? 0,
      conceptSets: protocol.conceptSets?.length ?? 0,
      criteria: countCriteria(protocol.criteria),
      ...(budgetIndicator(protocol, all) ? { budget: budgetIndicator(protocol, all) } : {}),
    },
  };
}

/** Facets as stored (a server's row, perhaps from an older page): null when they are not this version's. */
export function readFacets(raw: unknown): ProtocolFacets | null {
  if (!raw || typeof raw !== "object") return null;
  const f = raw as Partial<ProtocolFacets>;
  if (f.v !== FACETS_VERSION || typeof f.status !== "string" || !Array.isArray(f.fields) || !f.template || !f.indicators) return null;
  return f as ProtocolFacets;
}
