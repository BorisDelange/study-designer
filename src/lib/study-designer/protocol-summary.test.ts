import { describe, expect, it } from "vitest";
import { createExampleProtocol } from "./example-study";
import { exportProjectsJson, importProjectsJson } from "./persistence";
import { licenseName, licenseUrl, parseProtocolLicense, protocolCounts } from "./protocol-summary";

describe("a protocol's licence", () => {
  it("names a standard licence and links its text, in French when the page is", () => {
    expect(licenseName({ id: "CC-BY-4.0" })).toBe("Creative Commons Attribution 4.0");
    expect(licenseUrl({ id: "CC-BY-4.0" }, "fr")).toBe("https://creativecommons.org/licenses/by/4.0/deed.fr");
    expect(licenseUrl({ id: "CC0-1.0" }, "en")).toBe("https://creativecommons.org/publicdomain/zero/1.0/");
    expect(licenseName(undefined)).toBe("");
  });

  it("names a custom licence by its own name, with no address", () => {
    expect(licenseName({ id: "custom", name: "Licence CHU", text: "…" })).toBe("Licence CHU");
    expect(licenseUrl({ id: "custom", name: "Licence CHU" }, "fr")).toBeNull();
  });

  it("reads a licence from a file, dropping what is not one", () => {
    expect(parseProtocolLicense({ id: "CC-BY-SA-4.0", text: "ignored" })).toEqual({ id: "CC-BY-SA-4.0" });
    expect(parseProtocolLicense({ id: "custom" })).toEqual({ id: "custom", name: "", text: "" });
    expect(parseProtocolLicense({ id: "MIT" })).toBeUndefined();
    expect(parseProtocolLicense("CC-BY-4.0")).toBeUndefined();
  });

  it("travels with the backup, with the README; a malformed one is dropped", () => {
    const p = { ...createExampleProtocol(), readme: "# IMPACT\n\nWhat it is for.", license: { id: "CC-BY-4.0" as const } };
    const [back] = importProjectsJson(exportProjectsJson([p]));
    expect(back.readme).toBe(p.readme);
    expect(back.license).toEqual({ id: "CC-BY-4.0" });
    const bad = { ...createExampleProtocol(), readme: 42, license: { id: "GPL" } } as unknown as typeof p;
    const [cleaned] = importProjectsJson(exportProjectsJson([bad]));
    expect(cleaned.readme).toBeUndefined();
    expect(cleaned.license).toBeUndefined();
  });
});

describe("a protocol's counts", () => {
  it("counts what each page holds, criteria inside their groups", () => {
    const p = createExampleProtocol();
    const counts = Object.fromEntries(protocolCounts(p).map((c) => [c.key, c.count]));
    expect(counts.variables).toBe(p.variables.length);
    expect(counts.conceptSets).toBe(p.conceptSets.length);
    expect(counts.attachments).toBe(0);
    const leaves = (nodes: typeof p.criteria.children): number => nodes.reduce((n, x) => n + (x.kind === "group" ? leaves(x.children) : 1), 0);
    expect(counts.criteria).toBe(leaves(p.criteria.children));
    expect(counts.criteria).toBeGreaterThan(p.criteria.children.length - 1);
    expect(protocolCounts(p).map((c) => c.section)).toEqual(["general-info", "concept-sets", "criteria", "variables", "analysis", "timeline", "references", "attachments"]);
  });
});
