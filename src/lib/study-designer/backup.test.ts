import { describe, expect, it } from "vitest";
import { backupFileName, fileSlug } from "./backup";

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
});
