import { BADGE_COLORS, badgeChipClass } from "./badges";
import { updateStoredProtocols } from "./persistence";
import type { BadgeColor, ProtocolBadge, StudyProtocol } from "./types";

/**
 * Badge categories, as Linkr's workspaces declare them (GitLab's scoped labels).
 * A category is a naming convention, not a container: a badge keeps the whole
 * `Category::value` text in its own label, and its category is found again from
 * that prefix on every read. So:
 * - renaming a category rewrites the badges that use it (otherwise they would keep
 *   the old prefix and belong to nothing);
 * - deleting one rewrites nothing: its badges keep their label and lose the
 *   two-tone display;
 * - an exclusive category holds one value per protocol: adding a second replaces
 *   the first.
 *
 * Study Designer has no workspaces: the categories are the browser's, for every
 * protocol. Kept in `localStorage` `linkr-sd-badge-categories` as
 * `{ version: 1, categories }`, in the order they were declared.
 *
 * A category is named in French and English; it shows in the page's language, else
 * the other one. A badge carries the prefix it was written with (one language), and
 * a prefix in either language finds its category.
 */

export const BADGE_CATEGORIES_KEY = "linkr-sd-badge-categories";
/** Sent on `window` when the categories are saved, so every screen of this tab follows. */
export const BADGE_CATEGORIES_CHANGED_EVENT = "study-designer:badge-categories-changed";
export const BADGE_CATEGORIES_VERSION = 1;

/** Separates a category from its value inside a badge label, as in GitLab: `Phase::III`. */
export const CATEGORY_SEPARATOR = "::";

export const BADGE_CATEGORY_LANGUAGES = ["fr", "en"] as const;
export type BadgeCategoryLanguage = (typeof BADGE_CATEGORY_LANGUAGES)[number];

export interface BadgeCategory {
  id: string;
  /** Written before the separator; at least one language is filled. */
  name: Record<BadgeCategoryLanguage, string>;
  color: BadgeColor;
  /** One value of this category per protocol: choosing a second replaces the first. */
  exclusive: boolean;
}

const fold = (s: string) => s.trim().toLocaleLowerCase();

export function asCategoryLanguage(locale: string): BadgeCategoryLanguage {
  return locale === "fr" ? "fr" : "en";
}

// --- Storage ---

function isColor(v: unknown): v is BadgeColor {
  return BADGE_COLORS.some((c) => c.value === v);
}

function readCategory(value: unknown): BadgeCategory | null {
  if (!value || typeof value !== "object") return null;
  const v = value as Record<string, unknown>;
  if (typeof v.id !== "string" || !v.name || typeof v.name !== "object") return null;
  const raw = v.name as Record<string, unknown>;
  const name = { fr: typeof raw.fr === "string" ? raw.fr : "", en: typeof raw.en === "string" ? raw.en : "" };
  if (!name.fr.trim() && !name.en.trim()) return null;
  return { id: v.id, name, color: isColor(v.color) ? v.color : "blue", exclusive: v.exclusive === true };
}

/** The stored categories; empty when nothing (or nothing readable) is stored. */
export function parseBadgeCategories(raw: string | null): BadgeCategory[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    const list = Array.isArray(parsed) ? parsed : (parsed as { categories?: unknown })?.categories;
    if (!Array.isArray(list)) return [];
    return list.map(readCategory).filter((c): c is BadgeCategory => c !== null);
  } catch {
    return [];
  }
}

export function serializeBadgeCategories(categories: BadgeCategory[]): string {
  return JSON.stringify({ version: BADGE_CATEGORIES_VERSION, categories });
}

export function loadBadgeCategories(): BadgeCategory[] {
  try {
    return parseBadgeCategories(localStorage.getItem(BADGE_CATEGORIES_KEY));
  } catch {
    return [];
  }
}

/** Throws when the browser refuses to store (private browsing, quota). */
export function saveBadgeCategories(categories: BadgeCategory[]): void {
  localStorage.setItem(BADGE_CATEGORIES_KEY, serializeBadgeCategories(categories));
  window.dispatchEvent(new Event(BADGE_CATEGORIES_CHANGED_EVENT));
}

// --- Names ---

/** The category's name in `lang`, else in the other language. */
export function categoryName(category: BadgeCategory, lang: string): string {
  const own = category.name[asCategoryLanguage(lang)]?.trim();
  if (own) return own;
  return BADGE_CATEGORY_LANGUAGES.map((l) => category.name[l]?.trim()).find(Boolean) ?? "";
}

export type CategoryNameError = "colon" | "taken" | null;

/**
 * Why a name cannot be given to a category, or null. A colon would break the
 * separator. A name is unique across every language of the other categories:
 * a badge's prefix is looked up in either language, so two categories sharing a
 * name would claim the same badges. An empty name is not an error here.
 */
export function categoryNameError(categories: BadgeCategory[], name: string, exceptId?: string): CategoryNameError {
  if (name.includes(":")) return "colon";
  const key = fold(name);
  if (!key) return null;
  const taken = categories.some((c) => c.id !== exceptId && BADGE_CATEGORY_LANGUAGES.some((l) => fold(c.name[l] ?? "") === key));
  return taken ? "taken" : null;
}

export function newBadgeCategory(id: string, name: Partial<Record<BadgeCategoryLanguage, string>>, color: BadgeColor): BadgeCategory {
  return { id, name: { fr: name.fr?.trim() ?? "", en: name.en?.trim() ?? "" }, color, exclusive: false };
}

// --- Labels ---

/**
 * `Phase::III` split on its FIRST separator (`Phase::a::b` is `Phase`, `a::b`).
 * Nothing on either side means no category: `::x` and `x::` stay plain labels.
 */
export function splitBadgeLabel(label: string): { prefix: string | null; value: string } {
  const at = label.indexOf(CATEGORY_SEPARATOR);
  if (at <= 0) return { prefix: null, value: label };
  const prefix = label.slice(0, at);
  const value = label.slice(at + CATEGORY_SEPARATOR.length);
  if (!prefix.trim() || !value.trim()) return { prefix: null, value: label };
  return { prefix, value };
}

export function joinBadgeLabel(category: string, value: string): string {
  return `${category.trim()}${CATEGORY_SEPARATOR}${value.trim()}`;
}

/** The category named `name` in any of its languages, case aside. */
export function findCategoryByName(categories: BadgeCategory[], name: string): BadgeCategory | undefined {
  const key = fold(name);
  if (!key) return undefined;
  return categories.find((c) => BADGE_CATEGORY_LANGUAGES.some((l) => fold(c.name[l] ?? "") === key));
}

/** The category a label belongs to: its prefix names a declared category. */
export function categoryOfLabel(label: string, categories: BadgeCategory[]): BadgeCategory | undefined {
  const { prefix } = splitBadgeLabel(label);
  return prefix ? findCategoryByName(categories, prefix) : undefined;
}

/** How a badge shows: its category and the value after the prefix, or its whole label when it has none. */
export function describeBadge(
  label: string,
  categories: BadgeCategory[],
  lang: string,
): { category: BadgeCategory; categoryLabel: string; value: string } | { category: undefined; value: string } {
  const { prefix, value } = splitBadgeLabel(label);
  const category = prefix ? findCategoryByName(categories, prefix) : undefined;
  if (!category) return { category: undefined, value: label };
  return { category, categoryLabel: categoryName(category, lang), value: value.trim() };
}

/**
 * The badges with one more. An exact duplicate (case aside) or an empty label leaves
 * the same list. A badge of an exclusive category replaces the one this category
 * already holds.
 */
export function addCategorizedBadge(badges: ProtocolBadge[], badge: ProtocolBadge, categories: BadgeCategory[]): ProtocolBadge[] {
  const label = badge.label.trim();
  if (!label || badges.some((b) => fold(b.label) === fold(label))) return badges;
  const added = { ...badge, label };
  const category = categoryOfLabel(label, categories);
  if (!category?.exclusive) return [...badges, added];
  return [...badges.filter((b) => categoryOfLabel(b.label, categories)?.id !== category.id), added];
}

/** The badge an exclusive category would replace if `label` were added, or undefined. */
export function badgeReplacedBy(badges: ProtocolBadge[], label: string, categories: BadgeCategory[]): ProtocolBadge | undefined {
  const category = categoryOfLabel(label, categories);
  if (!category?.exclusive || badges.some((b) => fold(b.label) === fold(label))) return undefined;
  return badges.find((b) => categoryOfLabel(b.label, categories)?.id === category.id);
}

// --- Usage, rename ---

/** How many badges, across the protocols, belong to the category (a prefix in any of its languages). */
export function countCategoryBadges(projects: StudyProtocol[], category: BadgeCategory): number {
  let count = 0;
  for (const p of projects) for (const b of p.badges ?? []) if (categoryOfLabel(b.label, [category])) count++;
  return count;
}

/**
 * A label rewritten for a renamed category, or the same text when it does not use it.
 * A badge carries one prefix: the language it matches keeps its language, with the
 * new name there (else the other language's). A prefix that is both languages' name
 * is taken as `lang`'s, the page's.
 */
export function renameCategoryInLabel(label: string, previous: BadgeCategory, next: BadgeCategory, lang: string): string {
  const { prefix, value } = splitBadgeLabel(label);
  if (!prefix) return label;
  const key = fold(prefix);
  const matched = BADGE_CATEGORY_LANGUAGES.filter((l) => fold(previous.name[l] ?? "") === key);
  if (!matched.length) return label;
  const preferred = asCategoryLanguage(lang);
  const own = matched.includes(preferred) ? preferred : matched[0];
  const name = next.name[own]?.trim() || categoryName(next, own);
  if (!name || name === prefix.trim()) return label;
  return joinBadgeLabel(name, value);
}

/**
 * The protocols with a category renamed in their badges, and how many badges changed.
 * Protocols left as they were are the same objects. A rename that would give a
 * protocol the same label twice keeps the first.
 */
export function renameCategoryInProtocols(
  projects: StudyProtocol[],
  previous: BadgeCategory,
  next: BadgeCategory,
  lang: string,
): { projects: StudyProtocol[]; changed: number } {
  let changed = 0;
  const out = projects.map((p) => {
    if (!p.badges?.length) return p;
    let touched = false;
    const seen = new Set<string>();
    const badges: ProtocolBadge[] = [];
    for (const b of p.badges) {
      const label = renameCategoryInLabel(b.label, previous, next, lang);
      if (label !== b.label) {
        touched = true;
        changed++;
      }
      if (seen.has(fold(label))) {
        touched = true;
        continue;
      }
      seen.add(fold(label));
      badges.push(label === b.label ? b : { ...b, label });
    }
    return touched ? { ...p, badges } : p;
  });
  return { projects: out, changed };
}

/**
 * Renames a category for good: the stored protocols' badges first (so none is left
 * on the old prefix), then the categories. Works from a page that does not run the
 * protocol app. Returns how many badges were rewritten; throws when the browser
 * refuses to store.
 */
export function renameBadgeCategory(categories: BadgeCategory[], previous: BadgeCategory, next: BadgeCategory, lang: string): number {
  let changed = 0;
  updateStoredProtocols((projects) => {
    const result = renameCategoryInProtocols(projects, previous, next, lang);
    changed = result.changed;
    return result.changed ? result.projects : projects;
  });
  saveBadgeCategories(categories.map((c) => (c.id === previous.id ? { ...c, name: next.name } : c)));
  return changed;
}

// --- Filter ---

export interface BadgeFilterOption {
  /** The full label: what the filter matches. */
  value: string;
  /** Shown: the value alone under its category's heading, else the whole label. */
  label: string;
  /** The chip's colour classes. */
  badgeClass: string;
  /** The heading of the run the option belongs to (its category, or "no category"). */
  subheading?: string;
}

/**
 * The protocols page's badge filter: one option per label in use (case aside),
 * grouped under their category in declared order, then the others. With no
 * category in use the list is flat, as before categories.
 */
export function badgeFilterOptions(
  projects: StudyProtocol[],
  categories: BadgeCategory[],
  lang: string,
  uncategorizedLabel: string,
): BadgeFilterOption[] {
  const seen = new Set<string>();
  const scoped = new Map<string, BadgeFilterOption[]>();
  const loose: BadgeFilterOption[] = [];
  for (const p of projects) {
    for (const b of p.badges ?? []) {
      const label = b.label.trim();
      if (!label || seen.has(fold(label))) continue;
      seen.add(fold(label));
      const shown = describeBadge(label, categories, lang);
      if (!shown.category) {
        loose.push({ value: label, label, badgeClass: badgeChipClass(b.color) });
        continue;
      }
      const option = { value: label, label: shown.value, badgeClass: badgeChipClass(shown.category.color), subheading: shown.categoryLabel };
      scoped.set(shown.category.id, [...(scoped.get(shown.category.id) ?? []), option]);
    }
  }
  const byLabel = (a: BadgeFilterOption, b: BadgeFilterOption) => a.label.localeCompare(b.label);
  const out = categories.flatMap((c) => (scoped.get(c.id) ?? []).sort(byLabel));
  loose.sort(byLabel);
  return out.length ? [...out, ...loose.map((o) => ({ ...o, subheading: uncategorizedLabel }))] : loose;
}

// --- Import (the archive of Versioning & export) ---

/** The local category an imported one is a version of: the same id, or a name taken in either language. */
export function findExistingCategory(local: BadgeCategory[], incoming: BadgeCategory): BadgeCategory | undefined {
  return (
    local.find((c) => c.id === incoming.id) ??
    BADGE_CATEGORY_LANGUAGES.map((l) => findCategoryByName(local, incoming.name[l])).find((c) => c !== undefined)
  );
}

/** Categories to add as they are, and those already here, to ask about. */
export function partitionCategoryImport(
  local: BadgeCategory[],
  incoming: BadgeCategory[],
): { fresh: BadgeCategory[]; conflicts: { incoming: BadgeCategory; existing: BadgeCategory }[] } {
  const fresh: BadgeCategory[] = [];
  const conflicts: { incoming: BadgeCategory; existing: BadgeCategory }[] = [];
  for (const c of incoming) {
    const existing = findExistingCategory([...local, ...fresh], c);
    if (existing) conflicts.push({ incoming: c, existing });
    else fresh.push(c);
  }
  return { fresh, conflicts };
}

/** "Replace": the file's names, colour and rule, under the local id. */
export function categoryAsReplacement(incoming: BadgeCategory, existing: BadgeCategory): BadgeCategory {
  return { ...incoming, id: existing.id };
}

/** "Keep both": a copy with a new id, each name followed by `(copy)`, `(copy 2)`… until no category has it. */
export function categoryAsCopy(incoming: BadgeCategory, local: BadgeCategory[], copyLabel: string, id: string): BadgeCategory {
  const name = { ...incoming.name };
  for (const lang of BADGE_CATEGORY_LANGUAGES) {
    const base = incoming.name[lang].trim();
    if (!base) continue;
    let candidate = `${base} (${copyLabel})`;
    for (let i = 2; findCategoryByName(local, candidate); i++) candidate = `${base} (${copyLabel} ${i})`;
    name[lang] = candidate;
  }
  return { ...incoming, id, name };
}

/** How a category is named where both languages may show: "Spécialité · Specialty", or the one name. */
export function categoryBothNames(category: BadgeCategory): string {
  const names = BADGE_CATEGORY_LANGUAGES.map((l) => category.name[l].trim()).filter(Boolean);
  return [...new Set(names)].join(" · ");
}
