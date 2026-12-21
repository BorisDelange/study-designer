import { generateId } from "./defaults";
import { LABEL_LANGUAGES, localizedLabel, type LabelTranslations } from "./localized-labels";
import type { AuthorDetails } from "@/lib/user-profile";

/**
 * A person, as the people directory and a protocol's authors hold one: who they are, their
 * affiliations, how to reach them, their identifiers. Pure helpers shared by the screens and
 * the exports. The role is not here: it is set in each protocol (people-directory-plan.md).
 */

/** The professions offered; `other` is written by hand, in each language. */
export const PROFESSIONS = [
  "clinician",
  "nurse",
  "pharmacist",
  "researcher",
  "epidemiologist",
  "statistician",
  "data_scientist",
  "data_manager",
  "health_informatician",
  "research_engineer",
  "clinical_research_associate",
  "project_manager",
  "other",
] as const;

/** The fields written in each language. */
export type PersonTranslatedField = "professionOther" | "specialty";
export type PersonTranslations = LabelTranslations<PersonTranslatedField>;

/**
 * One affiliation, written as an article's author line gives it ("Intensive care unit, Rennes
 * University Hospital, Rennes, France"), in each language: `text` holds the English one,
 * else the French one (`localized-labels.ts`).
 */
export interface PersonAffiliation {
  id: string;
  text: string;
  translations?: LabelTranslations<"text">;
}

type PersonLike = {
  profession?: string;
  professionOther?: string;
  specialty?: string;
  affiliations?: PersonAffiliation[];
  translations?: PersonTranslations;
};

/** The labelled shape `localizedLabel` reads, with the person's own values. */
function labelled(p: PersonLike) {
  return { professionOther: p.professionOther ?? "", specialty: p.specialty ?? "", translations: p.translations };
}

/** A field written in each language, in `locale`, else as stored. */
export function personText(p: PersonLike, field: PersonTranslatedField, locale: string): string {
  return localizedLabel(labelled(p), field, locale).trim();
}

/**
 * The profession as people read it: a listed one by its label, `other` by what was typed
 * (else "Other"), a value from before the list (free text) as it is.
 */
export function professionLabel(p: PersonLike, t: (key: string) => string, locale: string): string {
  const value = p.profession?.trim() ?? "";
  if (!value) return "";
  if (value === "other") return personText(p, "professionOther", locale) || t("sd.profession.other");
  return (PROFESSIONS as readonly string[]).includes(value) ? t(`sd.profession.${value}`) : value;
}

/** The person's affiliations in `locale` (else as stored), empty ones left out, in order. */
export function personAffiliations(p: PersonLike, locale: string): string[] {
  return (p.affiliations ?? [])
    .map((a) => localizedLabel({ text: a.text ?? "", translations: a.translations }, "text", locale).trim())
    .filter(Boolean);
}

/** The affiliations on one line, separated by semicolons, as a table cell reads them. */
export function personAffiliation(p: PersonLike, locale: string): string {
  return personAffiliations(p, locale).join("; ");
}

function cleanTranslations<F extends string>(raw: unknown, fields: readonly F[]): LabelTranslations<F> | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const out: LabelTranslations<F> = {};
  for (const lang of LABEL_LANGUAGES) {
    const values = (raw as Record<string, unknown>)[lang];
    if (!values || typeof values !== "object") continue;
    const kept: Partial<Record<F, string>> = {};
    for (const field of fields) {
      const v = (values as Record<string, unknown>)[field];
      if (typeof v === "string" && v.trim()) kept[field] = v.trim();
    }
    if (Object.keys(kept).length) out[lang] = kept;
  }
  return Object.keys(out).length ? out : undefined;
}

/** A clean copy of the translations: trimmed, empty values and languages dropped; undefined if none. */
export function cleanPersonTranslations(raw: unknown): PersonTranslations | undefined {
  return cleanTranslations(raw, ["professionOther", "specialty"] as const);
}

/** A new, empty affiliation line. */
export function newAffiliation(text = ""): PersonAffiliation {
  return { id: generateId(), text };
}

/**
 * The affiliations read from outside data (storage, a file, a form): each with an id, its
 * text and translations trimmed, the empty ones dropped.
 */
export function cleanAffiliations(raw: unknown): PersonAffiliation[] {
  if (!Array.isArray(raw)) return [];
  const out: PersonAffiliation[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const a = item as Record<string, unknown>;
    const translations = cleanTranslations(a.translations, ["text"] as const);
    const text = (typeof a.text === "string" ? a.text.trim() : "") || translations?.en?.text || translations?.fr?.text || "";
    if (!text) continue;
    out.push({ id: typeof a.id === "string" && a.id ? a.id : generateId(), text, ...(translations ? { translations } : {}) });
  }
  return out;
}

/** The affiliations as compared between a protocol author and its directory entry: texts, not ids. */
export function affiliationsKey(list: PersonAffiliation[] | undefined): string {
  return JSON.stringify(cleanAffiliations(list).map(({ text, translations }) => ({ text, translations: translations ?? {} })));
}

/**
 * The affiliations of a person read from outside data. One saved before affiliations were
 * lines has an `institution` (and, for a few days of development, a department, city and
 * country): those become one line, narrowest first.
 */
export function readPersonAffiliations(raw: Record<string, unknown>): PersonAffiliation[] {
  if (Array.isArray(raw.affiliations)) return cleanAffiliations(raw.affiliations);
  const legacy = ["department", "institution", "city", "country"]
    .map((k) => (typeof raw[k] === "string" ? (raw[k] as string).trim() : ""))
    .filter(Boolean)
    .join(", ");
  return legacy ? [newAffiliation(legacy)] : [];
}

/** Fields a person no longer has: the affiliation's parts (now lines) and the national identifiers. */
const RETIRED_FIELDS = ["institution", "department", "position", "address", "postalCode", "city", "country", "idhal", "idref", "rpps"];

/**
 * A protocol author as stored before affiliations were lines, brought up to date: its
 * `institution` (and parts) become its first affiliation, the retired fields go. One already
 * up to date is returned as it is, its affiliations cleaned.
 */
export function migratePerson(raw: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = { ...raw };
  const affiliations = readPersonAffiliations(raw);
  for (const key of RETIRED_FIELDS) delete out[key];
  if (affiliations.length) out.affiliations = affiliations;
  else delete out.affiliations;
  if ("translations" in out) {
    const translations = cleanPersonTranslations(out.translations);
    if (translations) out.translations = translations;
    else delete out.translations;
  }
  return out;
}

/**
 * Who made an entity (`Authored.createdByDetails`), read from outside data (storage, a file):
 * its known fields that are text, the others dropped; none when nothing is left.
 */
export function readAuthorDetails(value: unknown): AuthorDetails | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  const v = value as Record<string, unknown>;
  const details: AuthorDetails = {};
  for (const key of ["firstName", "lastName", "email", "affiliation", "profession", "orcid"] as const) {
    const s = typeof v[key] === "string" ? (v[key] as string) : "";
    if (s) details[key] = s;
  }
  return Object.keys(details).length ? details : undefined;
}
