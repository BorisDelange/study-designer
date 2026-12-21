/**
 * Merging a list another author changed (a library on the server, written by someone else since
 * this page read it). Pure.
 *
 * Per item, by its `id`, against `base` (the list as this page last read it):
 *   - changed on one side only: that side's;
 *   - changed on both: this page's (the edit just made);
 *   - removed on one side: removed, unless the other side changed it since `base`;
 *   - new on one side: kept.
 * This page's order is kept, the other side's new items after it.
 */

type WithId = { id: string };

const same = (a: unknown, b: unknown): boolean => a === b || JSON.stringify(a) === JSON.stringify(b);

export function isListById(value: unknown): value is WithId[] {
  return Array.isArray(value) && value.every((v) => !!v && typeof v === "object" && typeof (v as WithId).id === "string");
}

export function mergeById<T extends WithId>(base: readonly T[], mine: readonly T[], theirs: readonly T[]): T[] {
  const byId = (list: readonly T[]) => new Map(list.map((x) => [x.id, x]));
  const baseById = byId(base);
  const theirsById = byId(theirs);
  const mineIds = new Set(mine.map((x) => x.id));
  const out: T[] = [];
  for (const item of mine) {
    const before = baseById.get(item.id);
    const other = theirsById.get(item.id);
    const changedHere = !same(item, before);
    if (!other) {
      if (before && !changedHere) continue;
      out.push(item);
      continue;
    }
    out.push(!changedHere && !same(other, before) ? other : item);
  }
  for (const item of theirs) {
    if (mineIds.has(item.id)) continue;
    const before = baseById.get(item.id);
    if (before && same(item, before)) continue;
    out.push(item);
  }
  return out;
}
