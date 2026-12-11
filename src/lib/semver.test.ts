import { describe, expect, it } from "vitest";
import { bumpVersion, parseVersion } from "./semver";

describe("version bumps", () => {
  it("bumps major, minor or patch, resetting what follows", () => {
    expect(bumpVersion("1.2.3", "major")).toBe("2.0.0");
    expect(bumpVersion("1.2.3", "minor")).toBe("1.3.0");
    expect(bumpVersion("1.2.3", "patch")).toBe("1.2.4");
    expect(bumpVersion("0.9.12", "patch")).toBe("0.9.13");
  });

  it("reads a leading v and ignores a suffix; anything else counts as 0.0.0", () => {
    expect(parseVersion("v2.0.1-rc1")).toEqual([2, 0, 1]);
    expect(parseVersion("draft")).toEqual([0, 0, 0]);
    expect(bumpVersion("", "minor")).toBe("0.1.0");
  });
});
