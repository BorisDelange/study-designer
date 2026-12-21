import { describe, expect, it } from "vitest";
import { getStudyDesignerLabels } from "@/lib/i18n";
import legacyFile from "./testing/legacy-study-file.json";
import { isLegacyStudyFile, legacyToProtocol } from "./legacy-import";
import { importProjectsJson } from "./persistence";
import { createDefaultProtocol } from "./defaults";
import type {
  AgeCriteriaConfig,
  CareSiteCriteriaConfig,
  CriteriaGroupNode,
  CriterionNode,
  DurationCriteriaConfig,
  StudyProtocol,
  TextCriteriaConfig,
} from "./types";

const fr = getStudyDesignerLabels("fr");
const en = getStudyDesignerLabels("en");
const tFr = (key: string) => fr[key] ?? key;
const tEn = (key: string) => en[key] ?? key;

function importLegacy(data: unknown = legacyFile, t = tEn): StudyProtocol {
  const projects = importProjectsJson(JSON.stringify(data), t);
  expect(projects).toHaveLength(1);
  return projects[0];
}

function groups(p: StudyProtocol): CriteriaGroupNode[] {
  return p.criteria.children as CriteriaGroupNode[];
}

const variable = (p: StudyProtocol, name: string) => p.variables.find((v) => v.name === name)!;
/** The README's part listing what found no place, from its heading on. */
const fallbackSection = (p: StudyProtocol) => {
  const heading = `## ${en["sd.legacyImport.sectionTitle"]}`;
  // Written in the labels' language (English here), and in it only.
  expect(p.readme?.fr).toBeUndefined();
  return p.readme?.en?.startsWith(heading) ? p.readme.en : undefined;
};

describe("detection", () => {
  it("recognizes the previous Study Designer's saved file, even with keys missing", () => {
    expect(isLegacyStudyFile(legacyFile)).toBe(true);
    expect(isLegacyStudyFile({ metadata: { title: "", acronym: "" } })).toBe(true);
    expect(isLegacyStudyFile({ inclusion: [], variables: [] })).toBe(true);
  });

  it("does not take a current backup, a protocol or unrelated JSON for one", () => {
    expect(isLegacyStudyFile({ version: 2, projects: [] })).toBe(false);
    expect(isLegacyStudyFile([])).toBe(false);
    expect(isLegacyStudyFile(createDefaultProtocol())).toBe(false);
    expect(isLegacyStudyFile({ foo: 1 })).toBe(false);
    expect(isLegacyStudyFile({ variables: [] })).toBe(false);
    expect(isLegacyStudyFile(null)).toBe(false);
  });
});

describe("conversion of the saved file", () => {
  it("gives one complete protocol with a new id and lineage", () => {
    const p = importLegacy();
    const again = importLegacy();
    expect(p.id).not.toBe(again.id);
    expect(p.lineageId).not.toBe(again.lineageId);
    // Every section of a current protocol is there.
    for (const key of Object.keys(createDefaultProtocol())) expect(p).toHaveProperty(key);
    expect(p.name).toBe("LEGACY-TEST");
  });

  it("maps the metadata to general information, context, objectives and sample size", () => {
    const p = importLegacy();
    expect(p.generalInfo).toMatchObject({ acronym: "LEGACY-TEST", title: "Synthetic study for import tests" });
    expect(p.context.content).toBe(legacyFile.metadata.description);
    expect(p.objectives.primaryObjective).toBe("Describe the invented cohort");
    expect(p.objectives.primaryEndpoint).toBe("Invented endpoint at day 3");
    expect(p.sampleSize.content).toBe("120 stays (invented)");
  });

  it("keeps inclusion and non-inclusion apart, non-inclusion as NOT (A OR B …)", () => {
    const [inclusion, nonInclusion] = groups(importLegacy());
    expect(inclusion).toMatchObject({ kind: "group", label: "Inclusion criteria", operator: "AND", exclude: false });
    expect(nonInclusion).toMatchObject({ kind: "group", label: "Non-inclusion criteria", operator: "OR", exclude: true });
    // Empty criteria (an empty custom text, an empty string) are skipped.
    expect(inclusion.children).toHaveLength(9);
    expect(nonInclusion.children).toHaveLength(5);
  });

  it("maps age, length of stay and unit to structured criteria with the same bounds", () => {
    const [inclusion, nonInclusion] = groups(importLegacy());
    const inc = inclusion.children as CriterionNode[];
    const non = nonInclusion.children as CriterionNode[];
    expect(inc[0]).toMatchObject({ type: "care_site" });
    expect((inc[0].config as CareSiteCriteriaConfig)).toMatchObject({ careSiteLevel: "visit_detail", items: [{ label: "Médecine interne" }] });
    expect(inc[2]).toMatchObject({ type: "age", config: { ageReference: "admission", min: 18 } });
    expect((inc[2].config as AgeCriteriaConfig).max).toBeUndefined();
    expect(inc[3]).toMatchObject({ type: "age", config: { min: 30, max: 60 } });
    expect(inc[6]).toMatchObject({ type: "duration", config: { durationLevel: "visit", durationUnit: "hours", minDays: 12 } });
    expect(non[0]).toMatchObject({ type: "duration", config: { durationUnit: "days", maxDays: 1 } });
    expect((non[0].config as DurationCriteriaConfig).minDays).toBeUndefined();
    // Weeks become days, exactly.
    expect(non[1]).toMatchObject({ type: "duration", config: { durationUnit: "days", minDays: 7, maxDays: 14 } });
    expect(non[2]).toMatchObject({ type: "duration", config: { minDays: 3, maxDays: 3 } });
  });

  it("keeps as text what has no exact structured equivalent, in the previous version's words", () => {
    const [inclusion, nonInclusion] = groups(importLegacy());
    const text = (c: CriteriaGroupNode["children"][number]) => ((c as CriterionNode).config as TextCriteriaConfig).description;
    const inc = inclusion.children as CriterionNode[];
    expect(inc[1]).toMatchObject({ type: "text" });
    expect(text(inc[1])).toBe("Admission en Autre");
    // Strict comparisons have no inclusive bound; months are not years.
    expect(text(inc[4])).toBe("Âge > 17 années");
    expect(text(inc[5])).toBe("Âge < 6 mois");
    expect(text(inc[7])).toBe("Invented free-text criterion");
    expect(text(inc[8])).toBe("Invented criterion saved as a plain string");
    expect(text(nonInclusion.children[3])).toBe("Criterion of an unknown type");
    expect(text(nonInclusion.children[4])).toBe("Second invented string criterion");
  });

  it("imports the anchors as free-text anchors and links each variable to its anchor", () => {
    const p = importLegacy();
    expect(p.anchors).toMatchObject([
      { name: "Unit admission", description: "Invented anchor description", type: "text", order: 0 },
      { name: "Unit discharge", description: "", type: "text", order: 1 },
    ]);
    expect(variable(p, "Var first").temporalAnchor).toBe(p.anchors[0].id);
    expect(variable(p, "Var last").temporalAnchor).toBe(p.anchors[1].id);
    expect(variable(p, "Var lower case").temporalAnchor).toBe(p.anchors[1].id);
  });

  it("maps every aggregate function", () => {
    const p = importLegacy();
    const agg = (name: string) => variable(p, name).aggregateFunction;
    expect(["Var first", "Var last", "Var min", "Var max", "Var mean", "Var median", "Var count", "Var sum", "Var any", "Var lower case", "Var bare"].map(agg))
      .toEqual(["first", "last", "min", "max", "mean", "median", "count", "sum", "presence", "first", ""]);
  });

  it("converts the time windows relative to the anchor", () => {
    const p = importLegacy();
    const w = (name: string) => {
      const v = variable(p, name);
      return [v.timeWindowStart, v.timeWindowEnd, v.timeWindowUnit];
    };
    expect(w("Var first")).toEqual([0, 24, "hours"]);
    expect(w("Var last")).toEqual([undefined, 0, "hours"]);
    expect(w("Var min")).toEqual([2, undefined, "days"]);
    expect(w("Var max")).toEqual([0.5, 2, "hours"]);
    expect(w("Var median")).toEqual([1, 12, "months"]);
    expect(w("Var sum")).toEqual([0, 3, "days"]);
    expect(w("Var bare")).toEqual([undefined, undefined, "hours"]);
    // Years and hours have no exact common unit: the window is left empty and noted.
    expect(w("Var mean")).toEqual([undefined, undefined, "hours"]);
    expect(variable(p, "Var mean").description).toContain("to enter again: -1 years to +24 hours");
    expect(variable(p, "Var max").description).toContain("Time window in the previous version: -30 minutes to +2 hours");
  });

  it("keeps the old concept in the description, never as an OMOP concept", () => {
    const p = importLegacy();
    const v = variable(p, "Var first");
    expect(v).toMatchObject({ variableType: "concept_set", role: "descriptor", sqlId: "var_first" });
    expect(v.conceptSetId).toBeUndefined();
    expect(v.description).toBe(
      "Invented description\n\nConcept in the previous version: Invented concept (Category - Subcategory), id 42 in the previous tool's dictionary (not an OMOP concept id).",
    );
    expect(variable(p, "Var last").description).toBe("");
    expect(variable(p, "Var bare").description).toBe("");
  });

  it("notes an anchor index that points nowhere", () => {
    const v = variable(importLegacy(), "Var count");
    expect(v.temporalAnchor).toBe("");
    expect(v.description).toContain("Time anchor not found in the previous version: 7.");
  });

  it("maps the analyses whose variables fit, and describes the others", () => {
    const p = importLegacy();
    const id = (name: string) => variable(p, name).id;
    const [primary, table1, km, rf, comparison, means] = p.analysis.analyses;
    expect(primary).toMatchObject({
      type: "logistic_regression", endpointType: "primary", outcomeVariableId: id("Var first"),
      covariateVariableIds: [id("Var last"), id("Var min")],
    });
    expect(table1).toMatchObject({ type: "table_1", variableIds: [id("Var first"), id("Var last")], groupVariableId: id("Var min") });
    expect(km).toMatchObject({ type: "kaplan_meier", outcomeVariableId: id("Var first"), groupVariableId: id("Var min") });
    expect(km.description).toContain("Time variable: Var max");
    expect(rf).toMatchObject({ type: "random_forest", outcomeVariableId: id("Var first"), covariateVariableIds: [id("Var last"), id("Var min")] });
    expect(comparison).toMatchObject({ type: "other", name: "Model comparison" });
    expect(comparison.description).toContain("Algorithms: Linear regression, XGBoost (regression)");
    expect(comparison.description).toContain("Outcome variable: Var max");
    expect(means).toMatchObject({ type: "other", name: "Comparison of means/medians" });
    expect(means.description).toBe(
      "Invented comparison\n\nType in the previous version: Comparison of means/medians\nGroup variable: Var min\nVariables analyzed: Var first, Var max",
    );
  });

  it("imports secondary objectives and endpoints, including an earlier version's nested ones", () => {
    const p = importLegacy();
    expect(p.objectives.secondaryObjectives).toEqual(["Invented secondary objective", "Objective saved by an earlier version"]);
    expect(p.objectives.secondaryEndpoints).toEqual(["Nested endpoint", "Invented secondary endpoint"]);
  });

  it("lists what has no place in the README", () => {
    const section = fallbackSection(importLegacy());
    expect(section).toBeDefined();
    const lines = section!.split("\n").filter((l) => l.startsWith("- "));
    expect(lines).toEqual([
      "- Statistical unit: Séjour en unité",
      "- Main hypothesis: Invented hypothesis",
      "- Variables to check (see their description): Var mean, Var count",
      "- Analysis planned for the endpoint “Nested endpoint”: Cox model",
      "- study_type: cohort",
      "- notes: Invented top-level key",
    ]);
  });

  it("labels the structure in the language given, French by default", () => {
    const p = importLegacy(legacyFile, tFr);
    expect(groups(p).map((g) => g.label)).toEqual(["Critères d'inclusion", "Critères de non-inclusion"]);
    const [byDefault] = importProjectsJson(JSON.stringify(legacyFile));
    expect(byDefault.readme?.fr).toMatch(/^## Importé de l'ancienne version\n/);
    expect(byDefault.readme?.en).toBeUndefined();
    expect(p.readme?.en).toBeUndefined();
  });

  it("writes no README when everything found a place", () => {
    const p = importLegacy({
      metadata: { title: "T", acronym: "A", description: "", statistical_unit: "Patient", sample_size: "" },
      inclusion: [{ type: "age", operator: ">=", value: 18, unit: "années" }],
      exclusion: [],
      anchors: [],
      variables: [],
      analyses: [],
      secondaryObjectives: [],
      secondaryEndpoints: [],
      primaryAnalysisConfig: { selectedVariables: [], outcomeVariable: null, groupByVariable: null, timeVariable: null, selectedAlgorithms: [] },
    });
    expect(p.readme).toBeUndefined();
    expect(p.statisticalUnit).toBe("patient");
    expect(groups(p)).toHaveLength(1);
  });

  it("reads a file with only some of the keys", () => {
    const p = importLegacy({ metadata: { title: "Only a title" } });
    expect(p.generalInfo.title).toBe("Only a title");
    expect(p.name).toBe("Only a title");
    expect(p.criteria.children).toEqual([]);
    expect(p.variables).toEqual([]);
  });
});

describe("conversion of the study export", () => {
  it("reads the previous version's JSON export as the saved file", () => {
    const p = importLegacy({
      format_version: "1.0",
      exported_at: "2026-01-01T00:00:00.000Z",
      study: { acronym: "EXPORT-TEST", title: "Exported", primary_objective: "Objective" },
      selection_criteria: {
        inclusion: [{ type: "age", operator: ">=", value: 18, unit: "années", text_representation: "Âge ≥ 18 années" }],
        exclusion: [{ type: "custom", text: "Invented", text_representation: "Invented" }],
      },
      time_anchors: [{ id: 1, name: "Anchor", description: "", time_window_before: "", time_window_after: "" }],
      variables: [
        { id: 1, name: "V1", description: "", general_concept_id: 5, general_concept_name: "C", general_concept_category: "Cat", anchor_id: 1, time_window_start: "-0 hours", time_window_end: "+6 hours", aggregate_function: "MAX" },
      ],
      secondary_objectives: ["S1"],
      secondary_endpoints: [{ description: "E1" }],
      analyses: [{ id: 1, type: "regression_linear", type_label: "Régression linéaire", name: "Reg", outcome_variable_id: 1, time_variable_id: null, group_by_variable_id: null, feature_variable_ids: [], algorithms: [], description: "" }],
    });
    expect(p.generalInfo.acronym).toBe("EXPORT-TEST");
    expect(p.objectives).toMatchObject({ primaryObjective: "Objective", secondaryObjectives: ["S1"], secondaryEndpoints: ["E1"] });
    expect(groups(p)[0].children[0]).toMatchObject({ type: "age", config: { min: 18 } });
    expect(p.variables[0]).toMatchObject({ name: "V1", temporalAnchor: p.anchors[0].id, timeWindowStart: 0, timeWindowEnd: 6, aggregateFunction: "max" });
    expect(p.variables[0].description).toContain("id 5 in the previous tool's dictionary");
    expect(p.analysis.analyses[0]).toMatchObject({ type: "linear_regression", outcomeVariableId: p.variables[0].id });
    expect(p.readme).toBeUndefined();
  });
});

describe("direct use of legacyToProtocol", () => {
  it("tolerates anything", () => {
    expect(legacyToProtocol(undefined, tEn).criteria.children).toEqual([]);
    expect(legacyToProtocol({ inclusion: "x", variables: [1, null, "y"] }, tEn).variables).toEqual([]);
  });
});
