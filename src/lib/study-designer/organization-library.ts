import { generateId } from "./defaults";
import type { Authored } from "@/lib/user-profile";
import { localizedText, type LocalizedText } from "./protocol-template";
import { readAuthorDetails } from "./person";

/**
 * The organisations of the people directory: hospitals, universities, research bodies,
 * companies, consortia, kept in this browser (`localStorage` `linkr-sd-organizations`) beside
 * the people. Their fields are Linkr's `Organization` (`name`, `type`, `customType`, `location`,
 * `country`, `website`, `email`, `referenceId`), so the two apps read each other's.
 *
 * A person of the directory may be linked to organisations (`LibraryAuthor.organizations`, their
 * lineages); a person's affiliations stay free text, as an article's author list gives them
 * (decided 2026-12-12). A budget's lines name the organisations they are for (`BudgetShare`, their lineage).
 */

/** Linkr's organisation types, in its order. */
export const ORGANIZATION_TYPES = ["hospital", "university", "research_institute", "company", "consortium", "other"] as const;
export type OrganizationType = (typeof ORGANIZATION_TYPES)[number];

export interface OrganizationFields {
  /** In each language, as Linkr's `LocalizedString`. */
  name: LocalizedText;
  type?: OrganizationType;
  /** The type in words, when `type` is `other`. */
  customType?: LocalizedText;
  /** City (Linkr's `location`). */
  location?: string;
  country?: string;
  website?: string;
  email?: string;
  /** A registry identifier: ROR, FINESS, SIRET… (Linkr's `referenceId`). */
  referenceId?: string;
}

export interface Organization extends OrganizationFields, Authored {
  id: string;
  lineageId: string;
  parentLineageId?: string;
  /** The user's own notes; never copied anywhere. */
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export const ORGANIZATION_LIBRARY_KEY = "linkr-sd-organizations";
/** Sent on `window` when the organisations are saved, so every screen of this tab follows. */
export const ORGANIZATION_LIBRARY_CHANGED_EVENT = "study-designer:organizations-changed";
export const ORGANIZATION_LIBRARY_VERSION = 1;

const str = (v: unknown): string | undefined => (typeof v === "string" ? v : undefined);
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

/** A localized text read from outside data: `{ fr, en }`, or a plain string (Linkr's older entries), trimmed. */
function readText(v: unknown): LocalizedText {
  if (typeof v === "string") return v.trim() ? { en: v.trim() } : {};
  if (!isObj(v)) return {};
  const out: LocalizedText = {};
  for (const lang of ["fr", "en"] as const) {
    const s = str(v[lang])?.trim();
    if (s) out[lang] = s;
  }
  return out;
}

/** The organisation's name in `locale`, else in the other language. */
export function organizationName(org: Pick<OrganizationFields, "name">, locale: string): string {
  return localizedText(org.name, locale);
}

/** The fields, trimmed, empty ones left out. */
export function cleanOrganizationFields(source: Partial<Record<keyof OrganizationFields, unknown>>): OrganizationFields {
  const out: OrganizationFields = { name: readText(source.name) };
  const type = str(source.type);
  if (type && (ORGANIZATION_TYPES as readonly string[]).includes(type)) out.type = type as OrganizationType;
  const customType = readText(source.customType);
  if (out.type === "other" && Object.keys(customType).length) out.customType = customType;
  for (const key of ["location", "country", "website", "email", "referenceId"] as const) {
    const v = typeof source[key] === "string" ? (source[key] as string).trim() : isObj(source[key]) ? localizedText(readText(source[key]), "fr") : "";
    if (v) out[key] = v;
  }
  return out;
}

export function isNamed(fields: Pick<OrganizationFields, "name">): boolean {
  return Object.values(fields.name).some((v) => v?.trim());
}

export function newOrganization(fields: OrganizationFields, options: { now?: Date; authored?: Authored; notes?: string } = {}): Organization {
  const stamp = (options.now ?? new Date()).toISOString();
  const notes = options.notes?.trim();
  return {
    id: generateId(),
    lineageId: generateId(),
    ...cleanOrganizationFields(fields),
    ...(notes ? { notes } : {}),
    createdAt: stamp,
    updatedAt: stamp,
    ...options.authored,
  };
}

export function updateOrganization(org: Organization, fields: OrganizationFields, now = new Date(), notes?: string): Organization {
  const { id, lineageId, parentLineageId, createdAt, createdBy, createdByDetails } = org;
  const kept = notes === undefined ? org.notes : notes.trim() || undefined;
  return {
    id,
    lineageId,
    ...(parentLineageId ? { parentLineageId } : {}),
    ...cleanOrganizationFields(fields),
    ...(kept ? { notes: kept } : {}),
    createdAt,
    updatedAt: now.toISOString(),
    ...(createdBy ? { createdBy } : {}),
    ...(createdByDetails ? { createdByDetails } : {}),
  };
}

export function upsertOrganization(list: Organization[], org: Organization): Organization[] {
  return list.some((o) => o.id === org.id) ? list.map((o) => (o.id === org.id ? org : o)) : [...list, org];
}

/** By name in `locale`, case and accents ignored. */
export function sortOrganizations(list: Organization[], locale = "fr"): Organization[] {
  return [...list].sort((a, b) => organizationName(a, locale).localeCompare(organizationName(b, locale), locale, { sensitivity: "base" }));
}

/** Organisations whose names (both languages), city, country or identifier hold every word of `search`. */
export function matchesOrganizationSearch(org: Organization, search: string): boolean {
  const words = search.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const haystack = [org.name.fr, org.name.en, org.location, org.country, org.referenceId, org.customType?.fr, org.customType?.en]
    .filter(Boolean)
    .join(" ")
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "");
  return words.every((w) => haystack.includes(w));
}

// ── Storage ──

/** One organisation read from outside data (storage or a file); null when it is not one (no name). */
export function readOrganization(raw: unknown, now: string): Organization | null {
  if (!isObj(raw)) return null;
  const fields = cleanOrganizationFields(raw);
  if (!isNamed(fields)) return null;
  const notes = str(raw.notes)?.trim();
  const parentLineageId = str(raw.parentLineageId);
  const createdBy = str(raw.createdBy);
  const createdByDetails = readAuthorDetails(raw.createdByDetails);
  return {
    id: str(raw.id) || generateId(),
    lineageId: str(raw.lineageId) || generateId(),
    ...(parentLineageId ? { parentLineageId } : {}),
    ...fields,
    ...(notes ? { notes } : {}),
    createdAt: str(raw.createdAt) || now,
    updatedAt: str(raw.updatedAt) || str(raw.createdAt) || now,
    ...(createdBy ? { createdBy } : {}),
    ...(createdByDetails ? { createdByDetails } : {}),
  };
}

/** The organisations of a list read from outside data; the ones that are not dropped. */
export function readOrganizations(list: unknown, now = new Date()): Organization[] {
  if (!Array.isArray(list)) return [];
  const stamp = now.toISOString();
  return list.map((o) => readOrganization(o, stamp)).filter((o): o is Organization => o !== null);
}

/** The stored organisations; empty when nothing (or nothing readable) is stored. */
export function parseOrganizationLibrary(raw: string | null, now = new Date()): Organization[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    return readOrganizations(isObj(parsed) ? parsed.organizations : parsed, now);
  } catch {
    return [];
  }
}

export function serializeOrganizationLibrary(list: Organization[]): string {
  return JSON.stringify({ version: ORGANIZATION_LIBRARY_VERSION, organizations: list });
}

export function loadOrganizationLibrary(): Organization[] {
  try {
    return parseOrganizationLibrary(localStorage.getItem(ORGANIZATION_LIBRARY_KEY));
  } catch {
    return [];
  }
}

/** Throws when the browser refuses to store (private browsing, quota). */
export function saveOrganizationLibrary(list: Organization[]): void {
  localStorage.setItem(ORGANIZATION_LIBRARY_KEY, serializeOrganizationLibrary(list));
  window.dispatchEvent(new Event(ORGANIZATION_LIBRARY_CHANGED_EVENT));
}

// ── Import: conflicts by lineage ──

export interface OrganizationConflict {
  incoming: Organization;
  existing: Organization;
}

/** Split imported organisations into ones to add and ones already here (same lineage). */
export function partitionOrganizationImport(list: Organization[], incoming: Organization[]): { fresh: Organization[]; conflicts: OrganizationConflict[] } {
  const fresh: Organization[] = [];
  const conflicts: OrganizationConflict[] = [];
  const seen = new Set<string>();
  for (const o of incoming) {
    const existing = list.find((x) => x.lineageId === o.lineageId);
    if (existing) conflicts.push({ incoming: o, existing });
    // The same one twice in one file: the second becomes one of its own.
    else if (seen.has(o.lineageId)) fresh.push({ ...o, id: generateId(), lineageId: generateId(), parentLineageId: o.lineageId });
    else fresh.push({ ...o, id: generateId() });
    seen.add(o.lineageId);
  }
  return { fresh, conflicts };
}

/** "Replace": the imported one takes the local one's place, under the local id and lineage. */
export function organizationAsReplacement(incoming: Organization, existing: Organization): Organization {
  return { ...incoming, id: existing.id, lineageId: existing.lineageId };
}

/**
 * "Keep both": the imported one arrives as one of its own, recording its source. People linked
 * to it in the same file stay linked to the one already here (its lineage).
 */
export function organizationAsCopy(incoming: Organization): Organization {
  return { ...incoming, id: generateId(), lineageId: generateId(), parentLineageId: incoming.lineageId };
}

// ── People's links ──

/** The organisations a person is linked to, in the order linked; links to an organisation not here are left out. */
export function linkedOrganizations(lineages: readonly string[] | undefined, list: readonly Organization[]): Organization[] {
  return (lineages ?? []).map((l) => list.find((o) => o.lineageId === l)).filter((o): o is Organization => !!o);
}

/** How many people of the directory are linked to an organisation. */
export function peopleLinkedTo(org: Organization, people: readonly { organizations?: string[] }[]): number {
  return people.filter((p) => p.organizations?.includes(org.lineageId)).length;
}
