/**
 * Short labels written in each language (a variable's name and description…), stored
 * beside the item's own fields: `translations: { fr: { name }, en: { name } }`. The item's
 * own field stays the label shown where a language has none, and the one software reads
 * (SQL, exports without a language): the English label, else the French one.
 */

import type { StudyProtocol } from "./types";

export const LABEL_LANGUAGES = ["fr", "en"] as const;
export type LabelLanguage = (typeof LABEL_LANGUAGES)[number];

export type LabelTranslations<F extends string> = Partial<Record<LabelLanguage, Partial<Record<F, string>>>>;

type Labelled<F extends string> = Record<F, string> & { translations?: LabelTranslations<F> };

export function asLabelLanguage(locale: string): LabelLanguage {
  return locale === "en" ? "en" : "fr";
}

/** The label shown in a language: its translation there, else the item's own. */
export function localizedLabel<F extends string>(item: Labelled<F>, field: F, locale: string): string {
  const written = item.translations?.[asLabelLanguage(locale)]?.[field];
  return written?.trim() ? written : item[field] ?? "";
}

/**
 * The label as written in one language, for its field in a form. An item with no
 * translation at all (made before labels had languages) shows its own label in every
 * language; once it has translations, a language not yet written is empty.
 */
export function labelInLanguage<F extends string>(item: Labelled<F>, field: F, lang: LabelLanguage): string {
  const translations = item.translations;
  if (!translations || !LABEL_LANGUAGES.some((l) => translations[l])) return item[field] ?? "";
  return translations[lang]?.[field] ?? "";
}

/**
 * The item with one label changed in one language. Its own field follows: the English
 * label, else the French one. An item made before labels had languages keeps its own
 * label until an English one is written.
 */
export function withLabel<F extends string, T extends Labelled<F>>(item: T, field: F, lang: LabelLanguage, value: string): T {
  const before = item.translations ?? {};
  const translations: LabelTranslations<F> = { ...before, [lang]: { ...before[lang], [field]: value } };
  const own = item[field] ?? "";
  const follows = !own || LABEL_LANGUAGES.some((l) => before[l]?.[field] === own);
  // The one rule of `protocol-texts.ts`: the English label when it is written, else the French one.
  const en = translations.en?.[field];
  const next = en?.trim() ? en : follows ? translations.fr?.[field] ?? "" : own;
  return { ...item, translations, [field]: next };
}

type WithLabels = { name: string; description: string; translations?: LabelTranslations<"name" | "description"> };

function inLanguage<T extends WithLabels>(item: T, locale: string): T {
  return { ...item, name: localizedLabel(item, "name", locale), description: localizedLabel(item, "description", locale) };
}

/**
 * The protocol with its variables', anchors', analyses' and phases' names and descriptions
 * in one language, for a document written in it (the report): code that reads `name` reads
 * the label of that language.
 */
export function protocolInLanguage(protocol: StudyProtocol, locale: string): StudyProtocol {
  return {
    ...protocol,
    variables: protocol.variables.map((v) => inLanguage(v, locale)),
    anchors: (protocol.anchors ?? []).map((a) => inLanguage(a, locale)),
    analysis: { ...protocol.analysis, analyses: protocol.analysis.analyses.map((a) => inLanguage(a, locale)) },
    timeline: { ...protocol.timeline, phases: protocol.timeline.phases.map((p) => inLanguage(p, locale)) },
  };
}
