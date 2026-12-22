import { describe, expect, it, vi } from "vitest";

const files = vi.hoisted(() => ({ impact: true }));
vi.mock("./default-content", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./default-content")>();
  return { ...actual, defaultProtocolFile: (folder: string) => (files.impact ? actual.defaultProtocolFile(folder) : undefined) };
});

import { createExampleProtocol } from "./example-study";

describe("createExampleProtocol", () => {
  it("is IMPACT, under a new id each time", () => {
    files.impact = true;
    const a = createExampleProtocol();
    const b = createExampleProtocol();
    expect(a.name).not.toBe("");
    expect(a.id).not.toBe(b.id);
    expect(a.lineageId).toBe(b.lineageId);
  });

  it("is an empty protocol when the default content installs no IMPACT", () => {
    files.impact = false;
    const p = createExampleProtocol();
    expect(p.name).toBe("");
    expect(p.variables).toEqual([]);
  });
});
