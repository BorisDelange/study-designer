/**
 * Which of the two deployments this build is, decided at build time as in Linkr
 * (`isServerMode()` in apps/web/src/lib/api-client.ts): an API URL means a
 * server is behind the app: true for a build with `PUBLIC_API_URL` (`/` for the
 * site's own origin; docs/architecture.md, *Server mode*).
 */
export function isServerMode(): boolean {
  // `import.meta.env` is Vite's: absent when a module is loaded by Node itself (the journeys' helpers).
  return !!import.meta.env?.PUBLIC_API_URL;
}
