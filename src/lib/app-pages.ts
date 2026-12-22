import { SITE_BASE, withoutBase } from "@/lib/base-path";

/**
 * The site's pages, one application (docs/planning/single-page-app-plan.md): the page shown is a
 * function of the address. `/` and a protocol's address (`/protocols/…`) are the protocols' page;
 * the others are their key (`/templates`, `/en/templates/`…). The address under each page (a
 * protocol, a tab, `?id=`) is the page's own.
 */

export const APP_PAGES = [
  "summary",
  "protocols",
  "statistics",
  "templates",
  "people",
  "cost-references",
  "vocabularies",
  "data-models",
  "catalog",
  "versioning",
  "settings",
  "about",
  "profile",
] as const;

export type AppPage = (typeof APP_PAGES)[number];
export type AppLocale = "fr" | "en";

/** The pages that fill the window and scroll inside their own panes (the others scroll as a whole). */
const FULL_HEIGHT: ReadonlySet<AppPage> = new Set(["protocols", "templates"]);

export function isFullHeightPage(page: AppPage | null): boolean {
  return page !== null && FULL_HEIGHT.has(page);
}

/**
 * The page and language an address names, the site's base taken off. A path that names no page
 * (a file, an old address that redirects, a mistyped one) gives `page: null`.
 */
export function pageOfPath(pathname: string, base = SITE_BASE): { locale: AppLocale; page: AppPage | null } {
  let path = withoutBase(pathname, base);
  const en = path === "/en" || path.startsWith("/en/");
  if (en) path = path.slice(3) || "/";
  const locale: AppLocale = en ? "en" : "fr";
  const first = path.split("/").filter(Boolean)[0];
  if (first === undefined) return { locale, page: "protocols" };
  if (first === "protocols") return { locale, page: "protocols" };
  // A page's own address, with or without its trailing slash; nothing under it (the pages use the query).
  const rest = path.replace(/\/+$/, "").split("/").filter(Boolean);
  const page = rest.length === 1 ? APP_PAGES.find((p) => p === first && p !== "protocols") : undefined;
  return { locale, page: page ?? null };
}

/** The address of a page in a language, under the site's base. */
export function pagePath(page: AppPage, locale: AppLocale, base = SITE_BASE): string {
  const prefix = `${base}${locale === "en" ? "/en" : ""}`;
  return page === "protocols" ? `${prefix}/` : `${prefix}/${page}`;
}

/** The label key of a page's name, the sidebar's (`sd.nav.*`). */
export function pageLabelKey(page: AppPage): string {
  switch (page) {
    case "people":
      return "sd.nav.authors";
    case "cost-references":
      return "sd.nav.costReferences";
    case "data-models":
      return "sd.nav.dataModels";
    case "profile":
      return "sd.profile.title";
    default:
      return `sd.nav.${page}`;
  }
}

/** The window's title: the page's name and the site's ("Study Designer" alone for the protocols). */
export function pageTitle(page: AppPage | null, labels: Record<string, string>): string {
  if (page === null) return `${labels["sd.notFound.title"]} · Study Designer`;
  if (page === "protocols") return "Study Designer";
  return `${labels[pageLabelKey(page)]} · Study Designer`;
}
