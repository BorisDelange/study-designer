// Set by the build (astro.config.mjs, vitest.config.ts); read outside it (an end-to-end test
// filling an export in Node), unknown.
export const APP_VERSION: string = typeof __APP_VERSION__ === "string" ? __APP_VERSION__ : "";
export const APP_COMMIT: string = typeof __APP_COMMIT__ === "string" ? __APP_COMMIT__ : "";

export const SOURCE_URL = "https://framagit.org/interhop/linkr/study-designer";
export const GITHUB_MIRROR_URL = "https://github.com/BorisDelange/study-designer";

export function commitUrl(commit: string): string {
  return `${SOURCE_URL}/-/commit/${commit}`;
}
