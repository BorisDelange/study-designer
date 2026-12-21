/**
 * Where the site is served: its root, or under a path (an SPE serves it under `/docker-<id>/`).
 * Astro's build-time `base` (astro.config.mjs, from `BASE_PATH`), as `import.meta.env.BASE_URL`.
 * Every internal address goes through it: the locale's base (`localeBase`, routes.ts), the
 * localized paths (`getLocalizedPath`), the assets the layout names.
 */

/** The base without its trailing slash: "" at the root, "/docker-42" under a path. */
export const SITE_BASE: string = ((import.meta.env?.BASE_URL as string | undefined) ?? "/").replace(/\/+$/, "");

/** A path of the site (`/people`), under the base. */
export function withBase(path: string, base = SITE_BASE): string {
  if (!base || !path.startsWith("/") || path === base || path.startsWith(`${base}/`)) return path;
  return `${base}${path}`;
}

/** A path as the site names it, without the base (`/docker-42/en/people` → `/en/people`). */
export function withoutBase(path: string, base = SITE_BASE): string {
  if (!base) return path;
  if (path === base) return "/";
  return path.startsWith(`${base}/`) ? path.slice(base.length) : path;
}
