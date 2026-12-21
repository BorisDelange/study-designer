import { BUILTIN_SECTIONS, isBuiltinSectionId } from "./sections-config";

/**
 * The page a section of a merge names (`mergeProtocolSections`'s `conflicts`), in the page's words:
 * `context` the Context, `texts.fr.criteria.notes` the Criteria, `fields.aims` the template's own
 * pages, the protocol's name or badges its card.
 */
export function conflictSectionLabel(name: string, t: (key: string) => string): string {
  const parts = name.split(".");
  if (parts[0] === "fields") return t("sd.merge.fields");
  const key = parts[0] === "texts" ? (parts[2] ?? "") : parts[0];
  const id = key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
  if (isBuiltinSectionId(id)) return t(BUILTIN_SECTIONS[id].labelKey);
  if (key === "name" || key === "badges" || key === "") return t("sd.merge.identity");
  return key;
}
