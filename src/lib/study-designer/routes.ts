import { resolveByIdPrefix, shortenIdAmong } from "@/lib/short-id";
import { isBuiltinSectionId } from "./sections-config";
import { firstSection, PAGE_ID, protocolTemplate, templateSectionIds } from "./protocol-template";
import type { StudyDesignerState, StudyProtocol } from "./types";
import { SITE_BASE } from "@/lib/base-path";

/**
 * The app's URLs, on Linkr's model: one path per page, the protocol named by a short
 * id (the first 8 characters of its UUID, longer only if two protocols share them),
 * and the open tab in `?tab=`.
 *
 *   /                                       the dashboard
 *   /protocols/1a2b3c4d                     a protocol (its first section)
 *   /protocols/1a2b3c4d/objectives          a section
 *   /protocols/1a2b3c4d/general-info?tab=authors
 *
 * English pages carry the `/en` prefix the rest of the site uses.
 *
 * The site is static: a protocol URL has no file behind it. The 404 page sends it to
 * the app page with the path in `?p=`, and the app puts the path back in the address
 * bar (`takeRedirectedPath`).
 */

export type Route =
  | { view: "dashboard" }
  | { view: "editor"; projectParam: string; sectionId: string | null };


/** "/en" for English pages, "" for French ones (served at the root), under the site's base (`base-path.ts`). */
export function localeBase(locale: string): string {
  return `${SITE_BASE}${locale === "en" ? "/en" : ""}`;
}

export function parseRoute(pathname: string, base: string): Route {
  let path = pathname;
  if (base && (path === base || path.startsWith(`${base}/`))) path = path.slice(base.length);
  let parts: string[];
  try {
    parts = path.split("/").filter(Boolean).map(decodeURIComponent);
  } catch {
    // A malformed escape (`%E0`) names no page.
    return { view: "dashboard" };
  }
  if (parts[0] === "protocols" && parts[1]) {
    // A built-in page, or one of a template's own (checked against the protocol's template).
    const sectionId = isBuiltinSectionId(parts[2]) || PAGE_ID.test(parts[2] ?? "") ? parts[2] : null;
    return { view: "editor", projectParam: parts[1], sectionId };
  }
  return { view: "dashboard" };
}

export function dashboardPath(base: string): string {
  return `${base}/`;
}

export function protocolPath(base: string, project: StudyProtocol, projects: StudyProtocol[], sectionId: string): string {
  const short = shortenIdAmong(project.id, projects.map((p) => p.id));
  return `${base}/protocols/${encodeURIComponent(short)}/${sectionId}`;
}

export function resolveProtocol(projects: StudyProtocol[], param: string): StudyProtocol | undefined {
  return resolveByIdPrefix(projects, param, (p) => p.id);
}

/** Stands for the page's own origin: only whether a path stays on it matters. */
const SAME_ORIGIN = "https://same-origin.invalid";

/**
 * The path the 404 page carried over in `?p=`, if this page load is one of those
 * redirects. Only a path that resolves on the page's own origin is returned (the
 * browser reads `\` as `/`, so a text starting with `/` may still name another host):
 * `history.replaceState` refuses any other, which would leave the app blank.
 */
export function takeRedirectedPath(search: string): string | null {
  const p = new URLSearchParams(search).get("p");
  if (!p || !p.startsWith("/")) return null;
  try {
    const url = new URL(p, SAME_ORIGIN);
    if (url.origin !== SAME_ORIGIN) return null;
    return url.pathname + url.search + url.hash;
  } catch {
    return null;
  }
}

/**
 * The app state a route asks for. A protocol the URL names but this browser does not
 * hold (a link from someone else, a deleted protocol) leads to the dashboard.
 */
export function applyRoute(state: StudyDesignerState, route: Route): StudyDesignerState {
  if (route.view === "dashboard") return { ...state, view: "dashboard" };
  const project = resolveProtocol(state.projects, route.projectParam);
  if (!project) return { ...state, view: "dashboard" };
  return {
    ...state,
    view: "editor",
    activeProjectId: project.id,
    // A section the protocol's template does not have opens its first one.
    activeSectionId:
      route.sectionId && templateSectionIds(protocolTemplate(project)).includes(route.sectionId) ? route.sectionId : firstSection(),
  };
}

/** The path that shows this state. */
export function pathForState(state: StudyDesignerState, base: string): string {
  const project = state.view === "editor" ? state.projects.find((p) => p.id === state.activeProjectId) : undefined;
  if (!project) return dashboardPath(base);
  return protocolPath(base, project, state.projects, state.activeSectionId || firstSection());
}
