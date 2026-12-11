import { navigate } from "@/hooks/use-location";

export type VocabSection = "home" | "ohdsi" | "dictionaries";

/** The section a location (`/vocabularies?section=ohdsi&tab=library`) shows. */
export function sectionOf(location: string): VocabSection {
  const query = location.includes("?") ? location.slice(location.indexOf("?")) : "";
  const section = new URLSearchParams(query).get("section");
  return section === "ohdsi" || section === "dictionaries" ? section : "home";
}

/** The page's address for a section, and a tab of it. */
export function sectionHref(section: VocabSection, tab?: string): string {
  const path = typeof window === "undefined" ? "" : window.location.pathname;
  const params = new URLSearchParams();
  if (section !== "home") params.set("section", section);
  if (tab) params.set("tab", tab);
  const query = params.toString();
  return `${path}${query ? `?${query}` : ""}`;
}

/** Open a section: a Back step, as a page change is. */
export function goToSection(section: VocabSection, tab?: string) {
  navigate(sectionHref(section, tab));
}
