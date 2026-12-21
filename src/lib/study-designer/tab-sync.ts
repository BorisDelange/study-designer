import type { StudyProtocol } from "./types";

/**
 * Two tabs of the protocol app on one browser share the stored state: when another tab saves,
 * this one merges what it saved into its own protocols (`storage` event), so that neither erases
 * the other's edits. Pure.
 *
 * The rule, per protocol, against `base` (the stored protocols as this tab last read or wrote
 * them):
 *   - changed on one side only since `base`: that side's;
 *   - changed on both: the one changed last (`updatedAt`), this tab's on a tie;
 *   - deleted on one side: deleted, unless the other side changed it since `base` (an edit is
 *     never lost to a deletion);
 *   - new on one side: kept.
 * This tab's order is kept, the other tab's new protocols after it.
 */

const same = (a: StudyProtocol | undefined, b: StudyProtocol | undefined): boolean => a === b || (!!a && !!b && JSON.stringify(a) === JSON.stringify(b));

/** The merged protocols; `mine` itself when the other tab's state changes nothing here. */
export function mergeStoredProtocols(mine: readonly StudyProtocol[], base: readonly StudyProtocol[], theirs: readonly StudyProtocol[]): StudyProtocol[] {
  const byId = (list: readonly StudyProtocol[]) => new Map(list.map((p) => [p.id, p]));
  const baseById = byId(base);
  const theirsById = byId(theirs);
  const mineIds = new Set(mine.map((p) => p.id));
  let changed = false;
  const out: StudyProtocol[] = [];

  for (const p of mine) {
    const before = baseById.get(p.id);
    const other = theirsById.get(p.id);
    const changedHere = !same(p, before);
    if (!other) {
      // Deleted there (it was stored), unless changed here since; new here otherwise.
      if (before && !changedHere) {
        changed = true;
        continue;
      }
      out.push(p);
      continue;
    }
    const changedThere = !same(other, before);
    const takeTheirs = changedThere && (!changedHere || (other.updatedAt ?? "") > (p.updatedAt ?? ""));
    if (takeTheirs && !same(other, p)) changed = true;
    out.push(takeTheirs ? other : p);
  }

  for (const p of theirs) {
    if (mineIds.has(p.id)) continue;
    const before = baseById.get(p.id);
    // Deleted here (it was stored), unless changed there since; new there otherwise.
    if (before && same(p, before)) continue;
    out.push(p);
    changed = true;
  }
  return changed ? out : (mine as StudyProtocol[]);
}
