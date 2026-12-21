import { describe, expect, it } from "vitest";
import { createExampleProtocol } from "./example-study";
import { linkrProjectFiles } from "./export-linkr";
import {
  addScript,
  defaultScripts,
  deleteScript,
  generatedSql,
  isEditedGenerated,
  isScriptDirty,
  nextScriptName,
  normalizeScripts,
  protocolScripts,
  renameScript,
  resolvedScripts,
  scriptNameError,
  scriptSql,
  setScriptSql,
  withSqlExtension,
} from "./scripts";
import type { StudyProtocol } from "./types";

const t = (key: string) => key;

describe("protocol scripts", () => {
  it("are the three generated files until the user changes them, following the protocol", () => {
    const protocol = createExampleProtocol();
    expect(protocol.scripts).toBeUndefined();
    expect(protocolScripts(protocol).map((s) => s.name)).toEqual(["0_cohort.sql", "1_filtered_views.sql", "2_wide_format.sql"]);
    const generated = generatedSql(protocol);
    expect(resolvedScripts(protocol).map((s) => s.sql)).toEqual([generated.cohort, generated.filteredViews, generated.wideFormat]);

    // The protocol changes: the generated files change with it.
    const renamed: StudyProtocol = { ...protocol, generalInfo: { ...protocol.generalInfo, acronym: "RENAMED" } };
    expect(resolvedScripts(renamed)[0].sql).toContain("RENAMED");
  });

  it("keep the user's SQL in an edited generated file, and generate the others", () => {
    const protocol = createExampleProtocol();
    const scripts = setScriptSql(defaultScripts(), "cohort", "SELECT 1;");
    expect(isEditedGenerated(scripts[0])).toBe(true);
    expect(isEditedGenerated(scripts[1])).toBe(false);
    const generated = generatedSql(protocol);
    expect(scriptSql(scripts[0], generated)).toBe("SELECT 1;");
    expect(scriptSql(scripts[1], generated)).toBe(generated.filteredViews);
  });

  it("have unsaved edits only when the editor's draft differs from what the file holds", () => {
    const generated = generatedSql(createExampleProtocol());
    const [cohort] = defaultScripts();
    expect(isScriptDirty(undefined, cohort, generated)).toBe(false);
    expect(isScriptDirty(generated.cohort, cohort, generated)).toBe(false);
    expect(isScriptDirty(`${generated.cohort}\n-- more`, cohort, generated)).toBe(true);
    const own = { id: "a", name: "a.sql", sql: "SELECT 1;" };
    expect(isScriptDirty("SELECT 1;", own, generated)).toBe(false);
    expect(isScriptDirty("SELECT 2;", own, generated)).toBe(true);
  });

  it("are added, renamed and deleted, a name getting .sql when it has no extension", () => {
    let scripts = addScript(defaultScripts(), { id: "a", name: "checks", sql: "" });
    expect(scripts.at(-1)).toEqual({ id: "a", name: "checks.sql", sql: "" });
    scripts = renameScript(scripts, "cohort", "cohort_v2");
    expect(scripts[0].name).toBe("cohort_v2.sql");
    expect(scripts[0].generated).toBe("cohort");
    scripts = renameScript(scripts, "a", "notes.txt");
    expect(scripts.at(-1)!.name).toBe("notes.txt");
    scripts = deleteScript(scripts, "filteredViews");
    expect(scripts.map((s) => s.id)).toEqual(["cohort", "wideFormat", "a"]);
    expect(withSqlExtension("  x  ")).toBe("x.sql");
  });

  it("refuse an empty name, a path and a name taken by another file, whatever its case", () => {
    const scripts = defaultScripts();
    expect(scriptNameError("  ", scripts)).toBe("empty");
    expect(scriptNameError("a/b", scripts)).toBe("invalid");
    expect(scriptNameError("a\\b", scripts)).toBe("invalid");
    expect(scriptNameError("0_COHORT", scripts)).toBe("taken");
    expect(scriptNameError("0_cohort.sql", scripts, "cohort")).toBeNull();
    expect(scriptNameError("extra", scripts)).toBeNull();
  });

  it("propose a free name for a new file", () => {
    expect(nextScriptName(defaultScripts())).toBe("script.sql");
    const scripts = addScript(addScript(defaultScripts(), { id: "a", name: "script.sql", sql: "" }), { id: "b", name: "Script_2.sql", sql: "" });
    expect(nextScriptName(scripts)).toBe("script_3.sql");
  });

  it("read back a stored list, repairing what is malformed", () => {
    expect(normalizeScripts(undefined)).toBeUndefined();
    expect(normalizeScripts("x")).toBeUndefined();
    expect(
      normalizeScripts([
        { id: "cohort", name: "0_cohort.sql", generated: "cohort" },
        { id: "x", name: "x.sql", generated: "nope", sql: "SELECT 2;" },
        { id: "y", name: "y.sql" },
        { id: "", name: "z.sql" },
        { id: "w" },
        null,
      ]),
    ).toEqual([
      { id: "cohort", name: "0_cohort.sql", generated: "cohort" },
      { id: "x", name: "x.sql", sql: "SELECT 2;" },
      { id: "y", name: "y.sql", sql: "" },
    ]);
  });

  it("read back names that stay one file each in the ZIP", () => {
    const names = normalizeScripts([
      { id: "a", name: "../../x.sql", sql: "" },
      { id: "b", name: "dir\\y.sql", sql: "" },
      { id: "c", name: "Y.SQL", sql: "" },
      { id: "d", name: "..", sql: "" },
      { id: "e", name: "dir_y.sql", sql: "" },
    ])!.map((s) => s.name);
    expect(names).toEqual([".._.._x.sql", "dir_y.sql", "Y.SQL", "script.sql", "dir_y_2.sql"]);
    expect(names.filter((n) => /[/\\]/.test(n))).toEqual([]);
    expect(new Set(names.map((n) => n.toLowerCase())).size).toBe(names.length);
  });

  it("are what the Linkr export writes, an empty file left out", () => {
    const protocol: StudyProtocol = {
      ...createExampleProtocol(),
      scripts: [
        { id: "cohort", name: "cohort.sql", generated: "cohort", sql: "SELECT 'edited';" },
        { id: "a", name: "extra.sql", sql: "SELECT 3;" },
        { id: "b", name: "empty.sql", sql: "  " },
      ],
    };
    const files = linkrProjectFiles(protocol, t);
    expect(files["scripts/cohort.sql"]).toBe("SELECT 'edited';");
    expect(files["scripts/extra.sql"]).toBe("SELECT 3;");
    expect(files["scripts/empty.sql"]).toBeUndefined();
    expect(files["scripts/0_cohort.sql"]).toBeUndefined();
    expect(JSON.parse(files["scripts/_tree.json"]).map((e: { path: string }) => e.path)).toEqual(["cohort.sql", "extra.sql"]);
  });
});
