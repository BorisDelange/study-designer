import { hasAnyBadge } from "./badges";
import type { StudyProtocol } from "./types";

/**
 * What the protocols page shows: the search words, the filters chosen in the
 * toolbar's popover (status, study type) and the sort, as Linkr's list pages do.
 */
export type ProjectSortKey = "name" | "updatedAt" | "createdAt";

export interface ProjectSort {
  key: ProjectSortKey;
  dir: "asc" | "desc";
}

export interface ProjectQuery {
  search: string;
  /** Statuses to keep; empty keeps every protocol. "" stands for "no status". */
  statuses: string[];
  /** Study types to keep; empty keeps every protocol. */
  studyTypes: string[];
  /** Badge labels: a protocol with any of them is kept; empty keeps every protocol. */
  badges: string[];
  /** Accounts (their ids, as text) a protocol is assigned to; empty keeps every protocol (server mode). */
  assignees: string[];
  /** Null keeps the store's order (most recently changed first). */
  sort: ProjectSort | null;
}

export const EMPTY_PROJECT_QUERY: ProjectQuery = { search: "", statuses: [], studyTypes: [], badges: [], assignees: [], sort: null };

function searchText(p: StudyProtocol): string {
  const g = p.generalInfo;
  const badges = (p.badges ?? []).map((b) => b.label).join(" ");
  return `${g?.acronym ?? ""} ${g?.title ?? ""} ${g?.description ?? ""} ${p.name ?? ""} ${p.createdBy ?? ""} ${badges}`.toLowerCase();
}

function sortName(p: StudyProtocol): string {
  return (p.generalInfo?.acronym || p.generalInfo?.title || p.name || "").toLowerCase();
}

/** `assigneesOf`: the accounts a protocol is assigned to (server mode), for the *Assigned to* filter. */
export function filterProjects(projects: StudyProtocol[], query: ProjectQuery, locale = "fr", assigneesOf: (p: StudyProtocol) => readonly number[] = () => []): StudyProtocol[] {
  const words = query.search.toLowerCase().split(/\s+/).filter(Boolean);
  const kept = projects.filter((p) => {
    if (query.statuses.length && !query.statuses.includes(p.generalInfo?.status ?? "")) return false;
    if (query.studyTypes.length && !query.studyTypes.includes(p.generalInfo?.studyType ?? "")) return false;
    if (!hasAnyBadge(p, query.badges)) return false;
    if (query.assignees.length && !assigneesOf(p).some((id) => query.assignees.includes(String(id)))) return false;
    if (!words.length) return true;
    const text = searchText(p);
    return words.every((w) => text.includes(w));
  });
  const { sort } = query;
  if (!sort) return kept;
  const sign = sort.dir === "asc" ? 1 : -1;
  return [...kept].sort((a, b) => {
    const cmp =
      sort.key === "name"
        ? sortName(a).localeCompare(sortName(b), locale, { numeric: true })
        : (a[sort.key] ?? "").localeCompare(b[sort.key] ?? "");
    return sign * cmp;
  });
}

/** How many filters and sorts are on: the count on the toolbar's filter button. */
export function activeQueryCount(query: ProjectQuery): number {
  return query.statuses.length + query.studyTypes.length + query.badges.length + query.assignees.length + (query.sort ? 1 : 0);
}
