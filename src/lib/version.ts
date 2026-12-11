export const APP_VERSION: string = __APP_VERSION__;
export const APP_COMMIT: string = __APP_COMMIT__;

export const SOURCE_URL = "https://framagit.org/interhop/linkr/study-designer";
export const GITHUB_MIRROR_URL = "https://github.com/BorisDelange/study-designer";

export function commitUrl(commit: string): string {
  return `${SOURCE_URL}/-/commit/${commit}`;
}
