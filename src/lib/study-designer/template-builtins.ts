import type { SectionId, StudyProtocol } from "./types";

/**
 * What a template's page holds besides its own fields: the app's **fields tied to the
 * protocol's data** (a target: the context's text, the primary objective…), stored where the
 * app has always kept them so the exports, the SQL and older backups read them as before; and
 * the app's **blocks**, the parts with behaviour behind them (the criteria tree, the variables,
 * the authors, the study period…), which a template places but does not redefine. Each comes
 * at most once in a template. Pure. The plan: docs/planning/protocol-templates-plan.md (*Two
 * kinds of content*).
 */

/** The protocol's sections a field can be tied to, and the property it reads and writes. */
type TargetKey = "context" | "objectives" | "dataSources" | "sampleSize" | "missingData" | "analysis" | "regulatory";

export interface FieldTargetSpec {
  /** The app's page it belongs to (where the built-in documents write it). */
  section: SectionId;
  key: TargetKey;
  prop: string;
  /** Its field type, fixed: the protocol's data has that shape. */
  type: "markdown" | "list" | "choice";
  /** A choice's ids, fixed too. */
  options?: readonly string[];
}

export const FIELD_TARGETS = {
  "context.content": { section: "context", key: "context", prop: "content", type: "markdown" },
  "objectives.primaryObjective": { section: "objectives", key: "objectives", prop: "primaryObjective", type: "markdown" },
  "objectives.primaryEndpoint": { section: "objectives", key: "objectives", prop: "primaryEndpoint", type: "markdown" },
  "objectives.secondaryObjectives": { section: "objectives", key: "objectives", prop: "secondaryObjectives", type: "list" },
  "objectives.secondaryEndpoints": { section: "objectives", key: "objectives", prop: "secondaryEndpoints", type: "list" },
  "dataSources.studyDesign": { section: "data-sources", key: "dataSources", prop: "studyDesign", type: "choice", options: ["monocentric", "multicentric"] },
  "dataSources.description": { section: "data-sources", key: "dataSources", prop: "description", type: "markdown" },
  "sampleSize.content": { section: "sample-size", key: "sampleSize", prop: "content", type: "markdown" },
  "missingData.content": { section: "missing-data", key: "missingData", prop: "content", type: "markdown" },
  "analysis.software": { section: "analysis", key: "analysis", prop: "software", type: "markdown" },
  "regulatory.regulatoryProcedures": { section: "regulatory", key: "regulatory", prop: "regulatoryProcedures", type: "markdown" },
} as const satisfies Record<string, FieldTargetSpec>;

export type FieldTarget = keyof typeof FIELD_TARGETS;
export const FIELD_TARGET_IDS = Object.keys(FIELD_TARGETS) as FieldTarget[];

export function isFieldTarget(v: unknown): v is FieldTarget {
  return typeof v === "string" && Object.prototype.hasOwnProperty.call(FIELD_TARGETS, v);
}

export function targetSpec(target: FieldTarget): FieldTargetSpec {
  return FIELD_TARGETS[target];
}

/** The protocol's value for a tied field, as stored in its section. */
export function targetValue(protocol: Pick<StudyProtocol, TargetKey>, target: FieldTarget): unknown {
  const spec = targetSpec(target);
  const section = protocol[spec.key] as unknown as Record<string, unknown> | undefined;
  return section?.[spec.prop];
}

/**
 * The section a tied field's new value goes into (the action's `section` and `data`): its
 * other properties kept, an emptied value written back as the section's empty one.
 */
export function targetUpdate(protocol: Pick<StudyProtocol, TargetKey>, target: FieldTarget, value: unknown): { section: TargetKey; data: Record<string, unknown> } {
  const spec = targetSpec(target);
  const empty = spec.type === "list" ? [] : "";
  const current = (protocol[spec.key] ?? {}) as unknown as Record<string, unknown>;
  return { section: spec.key, data: { ...current, [spec.prop]: value === undefined ? empty : value } };
}

/** A block of the app: the page it comes from, how it lays out, its icon in the editor. */
export interface BlockSpec {
  /** The app's page it comes from; none for a block of no page of the app (the budget). */
  section?: SectionId;
  icon: string;
  /** A whole page's tool (criteria, variables…): alone on its page, it lays the page out itself. */
  whole?: boolean;
  /** Half the page's width by default (a fact of the study: its type, status…). */
  half?: boolean;
  /** Shown while editing only (the sample size calculator). */
  editOnly?: boolean;
}

export const BLOCKS = {
  identity: { section: "general-info", icon: "ClipboardList" },
  "study-type": { section: "general-info", icon: "FlaskConical", half: true },
  "study-objective": { section: "general-info", icon: "Compass", half: true },
  status: { section: "general-info", icon: "CircleDot", half: true },
  version: { section: "general-info", icon: "Tag", half: true },
  "study-period": { section: "general-info", icon: "CalendarRange" },
  authors: { section: "general-info", icon: "Users" },
  schema: { section: "schema", icon: "Network", whole: true },
  "concept-sets": { section: "concept-sets", icon: "Library", whole: true },
  criteria: { section: "criteria", icon: "Filter", whole: true },
  variables: { section: "variables", icon: "Variable", whole: true },
  "data-collection": { section: "data-collection", icon: "Sheet", whole: true },
  "sample-size-calculator": { section: "sample-size", icon: "Calculator", editOnly: true },
  analyses: { section: "analysis", icon: "BarChart3" },
  timeline: { section: "timeline", icon: "Calendar", whole: true },
  references: { section: "references", icon: "BookMarked", whole: true },
  attachments: { section: "attachments", icon: "Paperclip", whole: true },
  scripts: { section: "scripts", icon: "Code", whole: true },
  export: { section: "export", icon: "Download", whole: true },
  /** The protocol's budget, set up in the template (`budget.ts`): on no page of the app. */
  budget: { icon: "Wallet", whole: true },
} as const satisfies Record<string, BlockSpec>;

export type BlockId = keyof typeof BLOCKS;

/**
 * Blocks the app no longer has. *Custom sections* (free sections, a title and a text) went
 * once templates could add pages of their own: a page that held only it is dropped when a
 * template is read; a protocol's sections were moved to its README (`persistence.ts`).
 */
export const RETIRED_BLOCKS: readonly string[] = ["custom-sections"];
export const BLOCK_IDS = Object.keys(BLOCKS) as BlockId[];

export function isBlockId(v: unknown): v is BlockId {
  return typeof v === "string" && Object.prototype.hasOwnProperty.call(BLOCKS, v);
}

export function blockSpec(block: BlockId): BlockSpec {
  return BLOCKS[block];
}

/** The block of the protocol's budget, set up in the template's field (`TemplateField.budget`). */
export const BUDGET_BLOCK: BlockId = "budget";

/** The block that names the protocol (its acronym and title): every template has it. */
export const IDENTITY_BLOCK: BlockId = "identity";
/** The block through which a protocol leaves the browser: every template has it, on its locked last page. */
export const EXPORT_BLOCK: BlockId = "export";
