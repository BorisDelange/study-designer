import { describe, expect, it } from "vitest";
import JSZip from "jszip";
import { appendToReadmes, readmeShownLanguage, readmeText, readmeWithFiles, readReadme, withReadme, writeReadmeFiles } from "./readme";

describe("an entity's README in each language", () => {
  it("is read from its JSON; a bare string of before stands for both, an empty one for none", () => {
    expect(readReadme({ en: "# Hello", fr: "# Bonjour", de: "# Hallo" })).toEqual({ en: "# Hello", fr: "# Bonjour" });
    expect(readReadme("# Étude")).toEqual({ fr: "# Étude", en: "# Étude" });
    expect(readReadme({ en: " ", fr: "" })).toBeUndefined();
    expect(readReadme("  ")).toBeUndefined();
    expect(readReadme(42)).toBeUndefined();
  });

  it("shows the app's language, else the other one, and says which", () => {
    const fr = { fr: "# Bonjour" };
    expect(readmeText({ en: "# Hello", fr: "# Bonjour" }, "en")).toBe("# Hello");
    expect(readmeText(fr, "en")).toBe("# Bonjour");
    expect(readmeShownLanguage(fr, "en")).toBe("fr");
    expect(readmeShownLanguage(fr, "fr")).toBe("fr");
    expect(readmeShownLanguage(undefined, "fr")).toBeUndefined();
    expect(readmeText(undefined, "fr")).toBe("");
  });

  it("is edited one language at a time", () => {
    expect(withReadme({ fr: "# Bonjour" }, "en", "# Hello")).toEqual({ fr: "# Bonjour", en: "# Hello" });
    expect(withReadme({ fr: "# Bonjour", en: "# Hello" }, "en", "")).toEqual({ fr: "# Bonjour" });
    expect(withReadme({ fr: "# Bonjour" }, "fr", " ")).toBeUndefined();
  });

  it("takes a text at the end of each language it has, both when it has none", () => {
    expect(appendToReadmes({ fr: "# Étude\n" }, "## Plan")).toEqual({ fr: "# Étude\n\n## Plan" });
    expect(appendToReadmes(undefined, "## Plan")).toEqual({ fr: "## Plan", en: "## Plan" });
    expect(appendToReadmes({ fr: "# Étude" }, "")).toEqual({ fr: "# Étude" });
  });

  it("is a file per language in a folder, README.md the English one, as Linkr writes them", async () => {
    const zip = new JSZip();
    writeReadmeFiles(zip, "t/", { en: "# Hello", fr: "# Bonjour" });
    writeReadmeFiles(zip, "u/", { fr: "# Seul" });
    expect(await zip.file("t/README.md")!.async("string")).toBe("# Hello");
    expect(await zip.file("t/README.fr.md")!.async("string")).toBe("# Bonjour");
    expect(zip.file("u/README.md")).toBeNull();
    expect(zip.file("u/README.fr.md")).not.toBeNull();
  });

  it("takes a language its JSON lacks from the folder's file, the JSON winning where both have one", async () => {
    const zip = new JSZip();
    zip.file("t/README.md", "# Hello");
    zip.file("t/README.fr.md", "# Fichier");
    expect(await readmeWithFiles(zip, "t/", { fr: "# JSON" })).toEqual({ fr: "# JSON", en: "# Hello" });
    expect(await readmeWithFiles(zip, "t/", undefined)).toEqual({ fr: "# Fichier", en: "# Hello" });
    expect(await readmeWithFiles(zip, "none/", undefined)).toBeUndefined();
  });
});
