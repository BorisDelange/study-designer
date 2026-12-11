/**
 * Which of the two deployments this build is, decided at build time as in Linkr
 * (`isServerMode()` in apps/web/src/lib/api-client.ts): an API URL means a
 * server is behind the app. Study Designer has no server yet, so today this is
 * always false; the footer already shows the mode so both apps read the same.
 */
export function isServerMode(): boolean {
  return !!import.meta.env.PUBLIC_API_URL;
}
