import { localizedLabel, type LabelTranslations } from "./localized-labels";

/**
 * A person, as the people directory and a protocol's authors hold one: who they are, where
 * they work, how to reach them, their identifiers. Pure helpers shared by the screens and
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
export type PersonTranslatedField = "professionOther" | "specialty" | "position";
export type PersonTranslations = LabelTranslations<PersonTranslatedField>;

type PersonLike = {
  profession?: string;
  professionOther?: string;
  specialty?: string;
  position?: string;
  institution?: string;
  department?: string;
  city?: string;
  country?: string;
  translations?: PersonTranslations;
};

/** The labelled shape `localizedLabel` reads, with the person's own values. */
function labelled(p: PersonLike) {
  return { professionOther: p.professionOther ?? "", specialty: p.specialty ?? "", position: p.position ?? "", translations: p.translations };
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

/** Where the person works, from the narrowest: department, institution, city, country. */
export function personAffiliation(p: PersonLike): string {
  return [p.department, p.institution, p.city, p.country].map((s) => s?.trim()).filter(Boolean).join(", ");
}

/** A clean copy of the translations: trimmed, empty values and languages dropped; undefined if none. */
export function cleanPersonTranslations(raw: unknown): PersonTranslations | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const out: PersonTranslations = {};
  for (const lang of ["fr", "en"] as const) {
    const values = (raw as Record<string, unknown>)[lang];
    if (!values || typeof values !== "object") continue;
    const kept: Partial<Record<PersonTranslatedField, string>> = {};
    for (const field of ["professionOther", "specialty", "position"] as const) {
      const v = (values as Record<string, unknown>)[field];
      if (typeof v === "string" && v.trim()) kept[field] = v.trim();
    }
    if (Object.keys(kept).length) out[lang] = kept;
  }
  return Object.keys(out).length ? out : undefined;
}
