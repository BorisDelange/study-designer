import JSZip from "jszip";
import { describe, expect, it } from "vitest";
import { createExampleProtocol } from "./example-study";
import { exportToLinkrZip, linkrProjectFiles } from "./export-linkr";
import { getStudyDesignerLabels } from "@/lib/i18n";
import { LINKR_TARGET_VERSION } from "./linkr-format";
import { validateProjectTree } from "./testing/linkr-validator";
import type { CriterionNode, StudyProtocol } from "./types";

type Obj = Record<string, unknown>;
const labels = getStudyDesignerLabels("en");
const t = (key: string) => labels[key] ?? key;
const NOW = new Date("2026-12-11T10:00:00Z");

/** The example study, with a concept criterion on the built-in OMOP's "Measurements". */
function protocol(): StudyProtocol {
  const p = createExampleProtocol();
  const concept: CriterionNode = {
    kind: "criterion", id: "crit-hr", type: "concept", operator: "AND", exclude: false, enabled: true,
    config: {
      eventTableLabel: "Measurements",
      conceptIds: ["3027018", "not-a-number"],
      conceptNames: { "3027018": "Heart rate", "not-a-number": "?" },
      valueOperator: "between", valueMin: 40, valueMax: 180,
      minOccurrences: 2,
    },
  };
  p.criteria.children.push(concept);
  return p;
}

function findCriterion(node: Obj, id: string): Obj | undefined {
  if (node.id === id) return node;
  for (const child of (node.children as Obj[] | undefined) ?? []) {
    const found = findCriterion(child, id);
    if (found) return found;
  }
  return undefined;
}

describe("linkrProjectFiles", () => {
  it("writes Linkr 2.4.7's project layout", () => {
    const files = linkrProjectFiles(protocol(), t, { locale: "fr", now: NOW });
    expect(Object.keys(files).sort()).toEqual([
      ".gitignore",
      "README.md",
      "cohorts/impact.json",
      "entity.json",
      "scripts/0_cohort.sql",
      "scripts/1_filtered_views.sql",
      "scripts/2_wide_format.sql",
      "scripts/_tree.json",
    ]);
  });

  it("stamps the project with its identity and the Linkr version it follows", () => {
    const p = protocol();
    const manifest = JSON.parse(linkrProjectFiles(p, t, { locale: "fr", now: NOW })["entity.json"]) as Obj;
    expect(manifest).toMatchObject({
      entityId: "impact",
      type: "project",
      name: { en: "IMPACT — ICU Mortality Prediction And Clinical Trajectories", fr: "IMPACT — Prédiction de la mortalité en réanimation et trajectoires cliniques" },
      config: {},
      status: "draft",
      readmeLang: "fr",
      createdAt: p.createdAt,
      lineageId: p.lineageId,
      parentLineageId: null,
      version: p.generalInfo.version,
      appVersion: LINKR_TARGET_VERSION,
      minAppVersion: "2.4.6",
    });
    expect((manifest.description as Obj).en).toMatch(/^Retrospective ICU cohort/);
    expect((manifest.description as Obj).fr).toMatch(/^Cohorte rétrospective de réanimation/);
    // Instance fields Linkr strips from its own exports.
    for (const key of ["uid", "ownerId", "updatedAt", "projectId"]) expect(manifest).not.toHaveProperty(key);
    const keys = Object.keys(manifest);
    expect(keys.slice(0, 2)).toEqual(["entityId", "type"]);
    expect(keys.slice(-2)).toEqual(["appVersion", "minAppVersion"]);
  });

  it("credits the protocol's creator (its profile), else its first author", () => {
    const p = protocol();
    p.generalInfo.authors = [{ id: "a1", firstName: "Grace", lastName: "Hopper", role: "", profession: "", email: "", orcid: "" }];
    const first = JSON.parse(linkrProjectFiles(p, t, { locale: "fr", now: NOW })["entity.json"]) as Obj;
    expect(first.createdBy).toBe("Grace Hopper");

    p.createdBy = "Ada Lovelace";
    p.createdByDetails = { firstName: "Ada", lastName: "Lovelace", profession: "Data scientist" };
    const signed = JSON.parse(linkrProjectFiles(p, t, { locale: "fr", now: NOW })["entity.json"]) as Obj;
    expect(signed).toMatchObject({
      createdBy: "Ada Lovelace",
      createdByDetails: { firstName: "Ada", lastName: "Lovelace", profession: { en: "Data scientist", fr: "Data scientist" } },
    });
    expect(validateProjectTree(linkrProjectFiles(p, t, { locale: "fr", now: NOW })).filter((i) => i.severity === "error")).toEqual([]);
  });

  it("carries the protocol's badges, and no empty list", () => {
    const p = protocol();
    const files = linkrProjectFiles(p, t, { locale: "fr", now: NOW });
    expect((JSON.parse(files["entity.json"]) as Obj).badges).toEqual([
      { id: "badge-icu", label: "ICU", color: "violet" },
      { id: "badge-prediction", label: "Prediction", color: "blue" },
    ]);
    p.badges = [];
    expect(JSON.parse(linkrProjectFiles(p, t, { locale: "fr", now: NOW })["entity.json"])).not.toHaveProperty("badges");
  });

  it("records no README language for an English page", () => {
    const manifest = JSON.parse(linkrProjectFiles(protocol(), t, { locale: "en", now: NOW })["entity.json"]) as Obj;
    expect(manifest).not.toHaveProperty("readmeLang");
  });

  it("writes the README in the page's language, the protocol's texts included", () => {
    const en = linkrProjectFiles(createExampleProtocol(), t, { locale: "en", now: NOW })["README.md"];
    expect(en).toContain("In-hospital mortality remains a major challenge");
    expect(en).not.toContain("La mortalité hospitalière");
    const fr = getStudyDesignerLabels("fr");
    const frReadme = linkrProjectFiles(createExampleProtocol(), (k) => fr[k] ?? k, { locale: "fr", now: NOW })["README.md"];
    expect(frReadme).toContain("La mortalité hospitalière reste un enjeu majeur");
  });

  it("writes the criteria as a Linkr cohort, under Linkr's event table labels", () => {
    const p = protocol();
    const cohort = JSON.parse(linkrProjectFiles(p, t, { now: NOW })["cohorts/impact.json"]) as Obj;
    expect(cohort).toMatchObject({
      name: { en: "IMPACT", fr: "IMPACT" },
      level: "visit",
      customSql: null,
      schemaVersion: 5,
      createdAt: p.createdAt,
    });
    expect(Object.keys(cohort)).not.toContain("id");
    const criterion = findCriterion(cohort.criteriaTree as Obj, "crit-hr")!;
    expect(criterion.config).toEqual({
      eventTableLabels: ["Measurement"],
      conceptIds: [3027018],
      conceptNames: { 3027018: "Heart rate" },
      valueFilters: [{ operator: "between", value: 40, value2: 180 }],
      occurrenceCount: { operator: ">=", count: 2 },
    });
    expect(findCriterion(cohort.criteriaTree as Obj, p.criteria.children[0].id)?.type).toBe("age");
  });

  it("lists the SQL scripts in scripts/_tree.json, sorted by path", () => {
    const files = linkrProjectFiles(protocol(), t, { now: NOW });
    expect(JSON.parse(files["scripts/_tree.json"])).toEqual([
      { path: "0_cohort.sql", type: "file", language: "sql", createdAt: "" },
      { path: "1_filtered_views.sql", type: "file", language: "sql", createdAt: "" },
      { path: "2_wide_format.sql", type: "file", language: "sql", createdAt: "" },
    ]);
    expect(files["scripts/0_cohort.sql"]).toContain("CREATE");
  });

  it("writes no cohort for a protocol without criteria", () => {
    const p = protocol();
    p.criteria = { ...p.criteria, children: [] };
    expect(Object.keys(linkrProjectFiles(p, t, { now: NOW })).some((f) => f.startsWith("cohorts/"))).toBe(false);
  });

  it("passes Linkr's import checks with no error and no warning", () => {
    expect(validateProjectTree(linkrProjectFiles(protocol(), t, { locale: "fr", now: NOW }))).toEqual([]);
  });
});

describe("exportToLinkrZip", () => {
  it("zips the same files under a dated name", async () => {
    const p = protocol();
    const { blob, filename } = await exportToLinkrZip(p, t, { locale: "en", now: NOW });
    expect(filename).toMatch(/^impact-icu-mortality-prediction-and-clinical-trajectories-\d{4}-\d{2}-\d{2}_\d{2}-\d{2}-\d{2}\.zip$/);
    const zip = await JSZip.loadAsync(await blob.arrayBuffer());
    const paths = Object.keys(zip.files).filter((f) => !zip.files[f].dir).sort();
    expect(paths).toEqual(Object.keys(linkrProjectFiles(p, t, { locale: "en", now: NOW })).sort());
    const manifest = JSON.parse(await zip.file("entity.json")!.async("string")) as Obj;
    expect(manifest.appVersion).toBe("2.4.7");
    // The pre-2.4 layout Linkr ignores is gone.
    for (const old of ["project.json", "_ide_tree.json", "_cohorts/cohort.json"]) expect(zip.file(old)).toBeNull();
  });
});
