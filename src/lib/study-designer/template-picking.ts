import { hasAnyBadge } from "./badges";
import { DEFAULT_TEMPLATE_ID, localizedText, type ProtocolTemplate } from "./protocol-template";
import { defaultTemplateEntry, ownTemplates, type LibraryTemplate } from "./protocol-template-library";

/**
 * Choosing a template: the one a new protocol starts with (*Use by default*, a mark on one
 * library entry), and the list of templates as the Templates page and the new protocol's
 * template picker show it, searched, filtered and sorted. Pure, unit tested.
 */

/** The id of the template a new protocol starts with: the entry marked, else the default template. */
export function preferredTemplateId(library: readonly LibraryTemplate[]): string {
  return library.find((e) => e.preferred)?.template.id ?? DEFAULT_TEMPLATE_ID;
}

/**
 * The library with `id` as the template new protocols start with: the mark on its entry alone.
 * The default template needs no mark (it is the choice when none is marked), so choosing it
 * clears them all. An id the library lacks clears them too.
 */
export function withPreferredTemplate(library: readonly LibraryTemplate[], id: string): LibraryTemplate[] {
  const target = id === DEFAULT_TEMPLATE_ID ? undefined : library.find((e) => e.template.id === id);
  return library.map((e) => {
    const { preferred: _, ...rest } = e;
    return e === target ? { ...rest, preferred: true as const } : rest;
  });
}

/** A template as a list shows it, with its library entry when it has one (the default template unchanged has none). */
export interface TemplateItem {
  entry: LibraryTemplate | null;
  template: ProtocolTemplate;
}

/** Every template: the default one first (as the user changed it, or the app's), then the others, the last changed first. */
export function templateItems(library: readonly LibraryTemplate[]): TemplateItem[] {
  const defaults = defaultTemplateEntry(library);
  return [
    { entry: defaults.changed ? defaults.entry : null, template: defaults.entry.template },
    ...ownTemplates(library)
      .sort((a, b) => (b.template.updatedAt ?? "").localeCompare(a.template.updatedAt ?? ""))
      .map((entry) => ({ entry, template: entry.template })),
  ];
}

/** Who made a template, as the cards name them; empty when unknown. */
export function templateAuthor(template: ProtocolTemplate): string {
  return template.createdBy?.trim() ?? "";
}

export interface TemplateQuery {
  search: string;
  /** Badge labels, any of them (case aside); none: no filter. */
  badges: string[];
  /** Authors, any of them; none: no filter. */
  authors: string[];
  sort: { key: "name" | "updated" | "created"; dir: "asc" | "desc" } | null;
}

export const EMPTY_TEMPLATE_QUERY: TemplateQuery = { search: "", badges: [], authors: [], sort: null };

/**
 * The templates the query keeps: every word of the search in the name or the description (in the
 * page's language), one of the badges asked, one of the authors asked. With no sort the order
 * is the list's; sorted, the default template stays first only if it sorts there.
 */
export function filterTemplates<T extends TemplateItem>(items: readonly T[], query: TemplateQuery, locale: string): T[] {
  const words = query.search.toLowerCase().split(/\s+/).filter(Boolean);
  const kept = items.filter(({ template }) => {
    const text = `${localizedText(template.name, locale)} ${localizedText(template.description, locale)}`.toLowerCase();
    if (!words.every((w) => text.includes(w))) return false;
    if (!hasAnyBadge(template, query.badges)) return false;
    if (query.authors.length && !query.authors.includes(templateAuthor(template))) return false;
    return true;
  });
  const sort = query.sort;
  if (!sort) return kept;
  const value = (t: ProtocolTemplate) => (sort.key === "name" ? localizedText(t.name, locale) : sort.key === "updated" ? (t.updatedAt ?? "") : (t.createdAt ?? ""));
  const sign = sort.dir === "asc" ? 1 : -1;
  return [...kept].sort((a, b) => sign * value(a.template).localeCompare(value(b.template), locale, { sensitivity: "base" }));
}

/** The authors the templates name, sorted, for the filter's choices. */
export function templateAuthors(items: readonly TemplateItem[], locale: string): string[] {
  return [...new Set(items.map(({ template }) => templateAuthor(template)).filter(Boolean))].sort((a, b) => a.localeCompare(b, locale));
}
