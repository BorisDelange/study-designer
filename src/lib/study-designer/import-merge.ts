import { generateId } from "./defaults";
import { copyAcronym } from "./project-names";
import type { StudyProtocol } from "./types";

/**
 * Importing a backup, on Linkr's model (ProjectsPage `handleImportSource`): a protocol
 * already here, recognized by its lineage (or, for the same browser, its id), is a
 * conflict the user settles, replacing the local one or keeping both. Renames do not
 * matter: the lineage survives them.
 */

/** The local protocol the imported one is a version of, if any. */
export function findExisting(projects: StudyProtocol[], incoming: StudyProtocol): StudyProtocol | undefined {
  return projects.find((p) => (incoming.lineageId && p.lineageId === incoming.lineageId) || p.id === incoming.id);
}

/** Split an import into protocols to add as they are, and conflicts to ask about. */
export function partitionImport(
  projects: StudyProtocol[],
  incoming: StudyProtocol[],
): { fresh: StudyProtocol[]; conflicts: { incoming: StudyProtocol; existing: StudyProtocol }[] } {
  const fresh: StudyProtocol[] = [];
  const conflicts: { incoming: StudyProtocol; existing: StudyProtocol }[] = [];
  for (const p of incoming) {
    const existing = findExisting(projects, p);
    if (existing) conflicts.push({ incoming: p, existing });
    else fresh.push(p);
  }
  return { fresh, conflicts };
}

/**
 * "Replace": the file's version takes the local one's place. It keeps the local id,
 * so links to the protocol still open it, and the shared lineage.
 */
export function asReplacement(incoming: StudyProtocol, existing: StudyProtocol): StudyProtocol {
  return { ...incoming, id: existing.id, lineageId: incoming.lineageId || existing.lineageId };
}

/**
 * "Keep both": the file's version arrives as a copy, a protocol of its own: new id,
 * new lineage (recording the one it came from), an acronym that is not taken.
 */
export function asCopy(incoming: StudyProtocol, projects: StudyProtocol[], copyLabel: string): StudyProtocol {
  const now = new Date().toISOString();
  const acronym = copyAcronym(projects, incoming.generalInfo?.acronym ?? "", copyLabel);
  return {
    ...incoming,
    id: generateId(),
    lineageId: generateId(),
    parentLineageId: incoming.lineageId,
    name: incoming.name ? `${incoming.name} (${copyLabel})` : incoming.name,
    generalInfo: { ...incoming.generalInfo, acronym },
    createdAt: now,
    updatedAt: now,
  };
}
