/**
 * Version numbers as Linkr writes them (`major.minor.patch`), and the bump its
 * version fields offer. A value that is not a version counts as 0.0.0, so a bump
 * still gives a valid one.
 */
export type BumpType = "major" | "minor" | "patch";

export function parseVersion(version: string): [number, number, number] {
  const m = /^\s*v?(\d+)\.(\d+)\.(\d+)/.exec(version ?? "");
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : [0, 0, 0];
}

export function bumpVersion(version: string, type: BumpType): string {
  const [major, minor, patch] = parseVersion(version);
  if (type === "major") return `${major + 1}.0.0`;
  if (type === "minor") return `${major}.${minor + 1}.0`;
  return `${major}.${minor}.${patch + 1}`;
}
