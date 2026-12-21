import type { StudyProtocol } from "./types";

/**
 * Two tabs of the protocol app on one browser share the stored state: when another tab saves,
 * this one merges what it saved into its own protocols (`storage` event), so that neither erases
 * the other's edits. Pure.
 *
 * The same merge serves the server mode, where the other side is a co-author's save
 * (dual-mode-plan.md, §3.4).
 *
 * The rule, per protocol, against `base` (the stored protocols as this tab last read or wrote
 * them):
 *   - changed on one side only since `base`: that side's;
 *   - changed on both: merged section by section (`mergeProtocolSections`);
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
    if (!changedThere || same(other, p)) {
      out.push(p);
      continue;
    }
    const merged = changedHere && before ? mergeProtocolSections(before, p, other).merged : other;
    if (!same(merged, p)) changed = true;
    out.push(same(merged, p) ? p : merged);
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

/**
 * A protocol changed on both sides since `base`, merged section by section: a section is one of
 * the protocol's fields (`context`, `criteria`, `variables`… the key `UPDATE_SECTION` writes). A
 * section changed on one side only takes that side's; changed on both, the side changed last
 * (`updatedAt`, this side's on a tie), and it is named in `conflicts`. The texts in each language
 * (`texts`) and the values of the template's own pages (`fields`) are merged text by text and value
 * by value. Pure.
 */
export function mergeProtocolSections(base: StudyProtocol, mine: StudyProtocol, theirs: StudyProtocol): { merged: StudyProtocol; conflicts: string[] } {
  const conflicts: string[] = [];
  const mineLast = (mine.updatedAt ?? "") >= (theirs.updatedAt ?? "");
  const pick = (b: unknown, m: unknown, t: unknown, name: string): unknown => {
    if (sameValue(m, t) || sameValue(t, b)) return m;
    if (sameValue(m, b)) return t;
    conflicts.push(name);
    return mineLast ? m : t;
  };
  /** An object merged key by key, `depth` levels down (a section of texts: language, then text). */
  const byKey = (b: unknown, m: unknown, t: unknown, name: string, depth: number): unknown => {
    if (sameValue(m, t) || sameValue(t, b)) return m;
    if (sameValue(m, b)) return t;
    if (!isRecord(m) || !isRecord(t)) return pick(b, m, t, name);
    const bb = isRecord(b) ? b : {};
    const out: Record<string, unknown> = {};
    for (const key of unionKeys(m, t, bb)) {
      const value = depth > 1 ? byKey(bb[key], m[key], t[key], `${name}.${key}`, depth - 1) : pick(bb[key], m[key], t[key], `${name}.${key}`);
      if (value !== undefined) out[key] = value;
    }
    return out;
  };
  const b = base as unknown as Record<string, unknown>;
  const m = mine as unknown as Record<string, unknown>;
  const t = theirs as unknown as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const key of unionKeys(m, t, b)) {
    if (key === "updatedAt") continue;
    const value = key === "texts" ? byKey(b[key], m[key], t[key], key, 2) : key === "fields" ? byKey(b[key], m[key], t[key], key, 1) : pick(b[key], m[key], t[key], key);
    if (value !== undefined) out[key] = value;
  }
  out.updatedAt = mineLast ? mine.updatedAt : theirs.updatedAt;
  return { merged: out as unknown as StudyProtocol, conflicts };
}

function sameValue(a: unknown, b: unknown): boolean {
  return a === b || JSON.stringify(a) === JSON.stringify(b);
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return !!v && typeof v === "object" && !Array.isArray(v);
}

/** The keys of the objects, this side's order first. */
function unionKeys(...objects: Record<string, unknown>[]): string[] {
  const keys = new Set<string>();
  for (const o of objects) for (const k of Object.keys(o)) keys.add(k);
  return [...keys];
}
