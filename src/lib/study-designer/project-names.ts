import type { StudyProtocol } from "./types";

/** The protocol's short name: its acronym, else its full title, else the legacy project name. */
export function projectDisplayName(project: StudyProtocol, fallback: string): string {
  return project.generalInfo?.acronym || project.generalInfo?.title || project.name || fallback;
}

/** True when another protocol already uses this acronym (case and surrounding spaces ignored). */
export function isAcronymTaken(projects: StudyProtocol[], projectId: string, acronym: string): boolean {
  const wanted = acronym.trim().toLowerCase();
  return wanted !== "" && projects.some((p) => p.id !== projectId && p.generalInfo?.acronym?.trim().toLowerCase() === wanted);
}

/**
 * The acronym a duplicate gets: "IMPACT (copy)", then "IMPACT (copy 2)"… so the copy
 * never shares its name with an existing protocol. `copyLabel` is the localized word.
 */
export function copyAcronym(projects: StudyProtocol[], source: string, copyLabel: string): string {
  const base = source.trim();
  if (!base) return "";
  const taken = new Set(projects.map((p) => p.generalInfo?.acronym?.trim().toLowerCase() ?? ""));
  let candidate = `${base} (${copyLabel})`;
  for (let i = 2; taken.has(candidate.toLowerCase()); i++) candidate = `${base} (${copyLabel} ${i})`;
  return candidate;
}
