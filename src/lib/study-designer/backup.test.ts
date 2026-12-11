import { describe, expect, it } from "vitest";
import { allBackupFileName, backupFileName, fileSlug } from "./backup";

describe("backup file names", () => {
  it("strips accents and punctuation", () => {
    expect(fileSlug("Étude IMPACT — v2 (Rennes)")).toBe("etude-impact-v2-rennes");
  });
  it("falls back when nothing is left", () => {
    expect(fileSlug("—")).toBe("protocol");
  });
  it("names a single-protocol backup", () => {
    expect(backupFileName("IMPACT")).toBe("study-designer-impact.json");
  });
  it("dates the full backup", () => {
    expect(allBackupFileName(new Date("2026-03-04T10:00:00Z"))).toBe("study-designer-backup-2026-03-04.json");
  });
});
