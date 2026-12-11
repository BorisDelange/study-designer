/*
 * What Study Designer writes and reads of Linkr's export format, and which Linkr
 * release that format is taken from.
 *
 * Parts copied from Linkr's format package (packages/linkr-format, Apache-2.0,
 * Copyright 2021-2026 The Linkr contributors):
 *   - compareVersions, minAppVersionFor, isAppTooOld, MIN_APP_VERSION: src/app-version.ts
 *   - slugify: src/ids.ts
 *   - orderKeys, canonicalSchemaMapping and the field orders: src/schema-mapping.ts
 *   - ENTITY_MANIFEST, LEGACY_MANIFEST, CONTENT_FILE names: src/layout.ts
 * Only what Study Designer uses is kept; the code is otherwise unchanged, save
 * that MIN_APP_VERSION lists the two kinds exchanged here.
 */

/**
 * The Linkr release whose export format Study Designer writes and reads. Every
 * file Study Designer makes for Linkr is stamped with it (`appVersion`), and the
 * export page names it. Raise it, and check the format against that release,
 * together.
 */
export const LINKR_TARGET_VERSION = "2.4.7";

/** The kinds Study Designer exchanges with Linkr. */
export type LinkrEntityKind = "project" | "schema-preset";

/** The shared manifest name of every Linkr entity tree. */
export const ENTITY_MANIFEST = "entity.json";

/** The per-kind manifest names trees published before `entity.json` still carry. */
export const LEGACY_MANIFEST: Record<LinkrEntityKind, string> = {
  project: "project.json",
  "schema-preset": "preset.json",
};

/** A schema preset's mapping and DDL, beside its manifest. */
export const CONTENT_FILE = {
  schemaMapping: "mapping.json",
  schemaDdl: "schema.ddl",
} as const;

/**
 * The oldest Linkr able to read an entity, per kind (Linkr 2.4.7's table).
 * 'schema-preset': mapping.json format v2. 'project': the 2.4.5 concept criterion
 * (`eventTableLabels`) and the 2.4.6 dataset analyses.
 */
export const MIN_APP_VERSION: Record<LinkrEntityKind, string> = {
  "schema-preset": "2.4.3",
  project: "2.4.6",
};

/**
 * Compare two `X.Y.Z` versions numerically (`2.10.0` > `2.9.0`). A pre-release or
 * build suffix is ignored, a segment counts its leading digits, and a missing
 * segment reads as 0.
 */
export function compareVersions(a: string, b: string): number {
  const parts = (v: string) =>
    v.trim().replace(/^v/i, "").split(/[-+]/)[0]!.split(".").map((n) => Number(/^\d+/.exec(n)?.[0] ?? 0));
  const pa = parts(a);
  const pb = parts(b);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const diff = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (diff !== 0) return diff < 0 ? -1 : 1;
  }
  return 0;
}

/** The `minAppVersion` to stamp on an export of `kind` written as `appVersion`. */
export function minAppVersionFor(kind: LinkrEntityKind, appVersion: string): string {
  const declared = MIN_APP_VERSION[kind];
  return compareVersions(declared, appVersion) > 0 ? appVersion : declared;
}

/** Whether a reader at `appVersion` is too old for a tree requiring `minAppVersion`. */
export function isAppTooOld(minAppVersion: unknown, appVersion: string): boolean {
  return typeof minAppVersion === "string" && minAppVersion.trim() !== ""
    && compareVersions(minAppVersion, appVersion) > 0;
}

/** `appVersion` then `minAppVersion`: the tail of every manifest Study Designer writes. */
export function versionStamp(kind: LinkrEntityKind): { appVersion: string; minAppVersion: string } {
  return { appVersion: LINKR_TARGET_VERSION, minAppVersion: minAppVersionFor(kind, LINKR_TARGET_VERSION) };
}

/** A name as a URL-safe slug, Linkr's rule (entity ids, cohort file names). */
export function slugify(name: string): string {
  return (
    name
      .normalize("NFD")
      .replace(/\p{Mn}/gu, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "export"
  );
}

/**
 * The provenance block of a Linkr manifest, in the order Linkr 2.4.7 writes it:
 * after the entity's own fields, before `appVersion`. (Not part of the format
 * package; read off Linkr's exported files.)
 */
export const PROVENANCE_ORDER = [
  "createdAt", "createdBy", "createdByDetails", "organization",
  "lineageId", "parentLineageId", "version", "license",
] as const;

/**
 * A profile's author details as Linkr's manifests hold them (`types/author.ts`):
 * affiliation and profession bilingual, empty fields left out.
 * (Not part of the format package.)
 */
export function linkrAuthorDetails(d: {
  firstName?: string;
  lastName?: string;
  email?: string;
  affiliation?: string;
  profession?: string;
  orcid?: string;
}): Record<string, unknown> {
  const both = (v: string) => ({ en: v, fr: v });
  return {
    ...(d.firstName ? { firstName: d.firstName } : {}),
    ...(d.lastName ? { lastName: d.lastName } : {}),
    ...(d.email ? { email: d.email } : {}),
    ...(d.affiliation ? { affiliation: both(d.affiliation) } : {}),
    ...(d.profession ? { profession: both(d.profession) } : {}),
    ...(d.orcid ? { orcid: d.orcid } : {}),
  };
}

/** The manifest with its provenance keys moved last, in `PROVENANCE_ORDER`. */
export function withProvenanceLast(meta: Record<string, unknown>): Record<string, unknown> {
  const isProvenance = (key: string) => (PROVENANCE_ORDER as readonly string[]).includes(key);
  return {
    ...Object.fromEntries(Object.entries(meta).filter(([key]) => !isProvenance(key))),
    ...Object.fromEntries(PROVENANCE_ORDER.filter((key) => key in meta).map((key) => [key, meta[key]])),
  };
}

// ── Canonical mapping order (src/schema-mapping.ts) ──

const MAPPING_FIELD_ORDER = [
  "presetId", "presetLabel", "patientTable", "deathTable", "visitTable", "noteTable",
  "visitDetailTable", "conceptTables", "eventTables", "genderValues", "knownTables",
  "erdGroups", "templateId", "description",
] as const;

const EVENT_TABLE_FIELD_ORDER = [
  "schema", "table", "conceptIdColumn", "sourceConceptIdColumn", "conceptVocabularyColumn",
  "conceptCodeColumn", "conceptDictionaryKey", "patientIdColumn", "dateColumn", "endDateColumn",
  "valueColumn", "valueStringColumn", "valueUnitColumn", "valueUnitConceptIdColumn",
  "routeColumn", "routeConceptIdColumn",
] as const;

const MAPPING_V2_FIELD_ORDER = [
  "formatVersion", "presetId", "presetLabel", "patient", "visit", "visitDetail", "note",
  "concepts", "events", "drugs", "knownTables", "erdGroups", "description",
] as const;

const RELATION_FIELD_ORDER = [
  "key", "label", "drugKind", "conceptDictionaryKey", "genderValues", "from", "joins",
  "where", "fields", "customSql", "sqlColumns",
] as const;

const TABLE_FIELD_ORDER = ["type", "schema", "table", "alias", "on"] as const;

/** Contract columns per relation key, in contract order. */
export const RELATION_COLUMN_ORDER: Record<string, readonly string[]> = {
  patient: ["patient_id", "birth_date", "birth_year", "gender", "gender_source_value", "death_datetime"],
  visit: ["visit_id", "patient_id", "start_datetime", "end_datetime", "visit_type", "care_site_id", "care_site_name"],
  visitDetail: ["visit_detail_id", "visit_id", "patient_id", "start_datetime", "end_datetime", "unit_id", "unit_name", "unit_category"],
  note: ["note_id", "patient_id", "visit_id", "note_datetime", "title", "text", "note_type"],
  concepts: ["concept_id", "concept_terminology", "concept_name", "concept_code", "terminology_id", "terminology_name", "category", "subcategory", "record_count", "patient_count"],
  events: [
    "patient_id", "concept_id", "start_datetime", "visit_id", "visit_detail_id", "concept_terminology", "concept_code",
    "source_concept_id", "concept_name", "end_datetime", "value_number", "value_string", "unit", "unit_concept_id",
    "route", "route_concept_id",
  ],
  drugs: [
    "patient_id", "concept_id", "start_datetime", "drug_kind", "drug_id", "visit_id", "visit_detail_id",
    "concept_terminology", "concept_code", "source_concept_id", "concept_name", "end_datetime", "value_number",
    "value_string", "unit", "unit_concept_id", "quantity", "amount_value", "amount_unit", "rate_value", "rate_unit",
    "concentration_value", "concentration_unit", "duration_value", "duration_unit", "is_continuous", "route",
    "route_concept_id", "dose_source_value",
  ],
};

/** One object's keys in a declared order, with unlisted keys appended sorted. */
export function orderKeys(obj: Record<string, unknown>, order: readonly string[]): Record<string, unknown> {
  const rest = Object.keys(obj).filter((k) => !order.includes(k)).sort();
  const out: Record<string, unknown> = {};
  for (const k of [...order, ...rest]) if (k in obj) out[k] = obj[k];
  return out;
}

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

function canonicalRelation(rel: unknown, columns: readonly string[]): unknown {
  if (!isObj(rel)) return rel;
  const out = orderKeys(rel, RELATION_FIELD_ORDER);
  if (isObj(out.from)) out.from = orderKeys(out.from, TABLE_FIELD_ORDER);
  if (Array.isArray(out.joins)) out.joins = out.joins.map((j) => (isObj(j) ? orderKeys(j, TABLE_FIELD_ORDER) : j));
  if (isObj(out.fields)) out.fields = orderKeys(out.fields, columns);
  return out;
}

function canonicalSchemaMappingV2(mapping: Record<string, unknown>): Record<string, unknown> {
  const out = orderKeys(mapping, MAPPING_V2_FIELD_ORDER);
  for (const key of ["patient", "visit", "visitDetail", "note"]) {
    if (key in out) out[key] = canonicalRelation(out[key], RELATION_COLUMN_ORDER[key]);
  }
  for (const key of ["concepts", "events", "drugs"]) {
    const list = out[key];
    if (Array.isArray(list)) out[key] = list.map((r) => canonicalRelation(r, RELATION_COLUMN_ORDER[key]));
  }
  return out;
}

/**
 * A mapping in the deterministic order Linkr writes it, so a file exported here
 * and re-exported from Linkr differs only where the content does. Reads both the
 * v2 shape (`formatVersion: 2`) and the v1 one.
 */
export function canonicalSchemaMapping(mapping: Record<string, unknown>): Record<string, unknown> {
  if (mapping.formatVersion === 2) return canonicalSchemaMappingV2(mapping);
  const out = orderKeys(mapping, MAPPING_FIELD_ORDER);
  const tables = out.eventTables;
  if (!tables || typeof tables !== "object") return out;
  const src = tables as Record<string, Record<string, unknown>>;
  const ordered: Record<string, unknown> = {};
  for (const label of Object.keys(src).sort()) {
    const et = src[label];
    ordered[label] = et && typeof et === "object" ? orderKeys(et, EVENT_TABLE_FIELD_ORDER) : et;
  }
  return { ...out, eventTables: ordered };
}
