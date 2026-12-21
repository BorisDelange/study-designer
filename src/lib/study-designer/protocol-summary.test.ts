import { describe, expect, it } from "vitest";
import { createExampleProtocol } from "./example-study";
import { exportProjectsJson, importProjectsJson } from "./persistence";
import { licenseName, licenseUrl, loadLicenseText, parseProtocolLicense, parseProtocolTasks, taskProgress } from "./protocol-summary";

describe("a protocol's licence", () => {
  it("names a standard licence and links its text, in French when the page is", () => {
    expect(licenseName({ id: "CC-BY-4.0" })).toBe("Creative Commons Attribution 4.0");
    expect(licenseUrl({ id: "CC-BY-4.0" }, "fr")).toBe("https://creativecommons.org/licenses/by/4.0/deed.fr");
    expect(licenseUrl({ id: "CC0-1.0" }, "en")).toBe("https://creativecommons.org/publicdomain/zero/1.0/");
    expect(licenseName(undefined)).toBe("");
  });

  it("loads each standard licence's official text", async () => {
    expect(await loadLicenseText("CC-BY-4.0")).toContain("Attribution 4.0 International");
    expect(await loadLicenseText("CC-BY-SA-4.0")).toContain("ShareAlike");
    expect(await loadLicenseText("CC0-1.0")).toContain("CC0 1.0 Universal");
  });

  it("names a custom licence by its own name, with no address", () => {
    expect(licenseName({ id: "custom", name: "Licence CHU", text: "…" })).toBe("Licence CHU");
    expect(licenseUrl({ id: "custom", name: "Licence CHU" }, "fr")).toBeNull();
  });

  it("reads a licence from a file, dropping what is not one", () => {
    expect(parseProtocolLicense({ id: "CC-BY-SA-4.0", text: "Its text, edited" })).toEqual({ id: "CC-BY-SA-4.0", text: "Its text, edited" });
    expect(parseProtocolLicense({ id: "CC-BY-SA-4.0", text: 3 })).toEqual({ id: "CC-BY-SA-4.0" });
    expect(parseProtocolLicense({ id: "custom" })).toEqual({ id: "custom", name: "", text: "" });
    expect(parseProtocolLicense({ id: "MIT" })).toBeUndefined();
    expect(parseProtocolLicense("CC-BY-4.0")).toBeUndefined();
  });

  it("travels with the backup, with the README; a malformed one is dropped", () => {
    const p = { ...createExampleProtocol(), readme: { en: "# IMPACT\n\nWhat it is for.", fr: "# IMPACT\n\nÀ quoi il sert." }, license: { id: "CC-BY-4.0" as const } };
    const [back] = importProjectsJson(exportProjectsJson([p]));
    expect(back.readme).toEqual(p.readme);
    expect(back.license).toEqual({ id: "CC-BY-4.0" });
    const bad = { ...createExampleProtocol(), readme: 42, license: { id: "GPL" } } as unknown as typeof p;
    const [cleaned] = importProjectsJson(exportProjectsJson([bad]));
    expect(cleaned.readme).toBeUndefined();
    expect(cleaned.license).toBeUndefined();
  });
});

describe("a protocol's to-do list", () => {
  it("reads tasks from a file, dropping what is not one", () => {
    expect(parseProtocolTasks([{ id: "a", text: "Write", done: true }, { id: "a", text: "twice" }, { text: "no id" }, { id: "b", text: "Ask", done: "yes" }, 3])).toEqual([
      { id: "a", text: "Write", done: true },
      { id: "b", text: "Ask", done: false },
    ]);
    expect(parseProtocolTasks("tasks")).toEqual([]);
  });

  it("says how far it is", () => {
    expect(taskProgress([])).toEqual({ done: 0, total: 0, percent: 0 });
    expect(taskProgress([{ id: "a", text: "", done: true }, { id: "b", text: "", done: false }, { id: "c", text: "", done: false }])).toEqual({ done: 1, total: 3, percent: 33 });
  });

  it("travels with the backup, with the notes", () => {
    const p = { ...createExampleProtocol(), tasks: [{ id: "t", text: "Soumettre au CSE", done: false }], notes: "Réunion du 12/12" };
    const [back] = importProjectsJson(exportProjectsJson([p]));
    expect(back.tasks).toEqual(p.tasks);
    expect(back.notes).toBe(p.notes);
  });
});
