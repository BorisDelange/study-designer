import { describe, expect, it } from "vitest";
import { ui } from "../i18n";
import {
  DEFAULT_VALUES,
  METHOD_FIELDS,
  METHOD_GROUPS,
  METHOD_KEYS,
  R2_SOURCE_FIELDS,
  anticipatedR2,
  computeSampleSize,
  sampleSizeReport,
  type FieldValues,
  type R2Source,
  type SampleSizeMethod,
} from "./sample-size-methods";

/** A t() that fails on a missing label, so every key the text uses is checked. */
const strict = (locale: "fr" | "en") => (key: string) => {
  const labels: Record<string, string> = ui[locale];
  if (!(key in labels)) throw new Error(`missing label ${key}`);
  return labels[key];
};

// Riley et al. BMJ 2020, example 1: 30 parameters, outcome proportion 0.05, R²_CS 0.05.
const example1: FieldValues = { ...DEFAULT_VALUES, parameters: 30, prevalence: 0.05, r2cs: 0.05 };
const allMethods = METHOD_GROUPS.flatMap((g) => g.methods);

describe("computeSampleSize", () => {
  it("lists every method once", () => {
    expect(new Set(allMethods).size).toBe(Object.keys(METHOD_KEYS).length);
  });

  it("reproduces example 1 from a Cox-Snell R²", () => {
    const c = computeSampleSize("prediction_binary", "cs", example1);
    expect(c.kind === "prediction" && c.result.n).toBe(5249);
  });

  it("turns a Nagelkerke R² into a Cox-Snell R² with max(R²_CS) of the outcome proportion", () => {
    const r2 = anticipatedR2("prediction_binary", "nagelkerke", { ...example1, r2Nagelkerke: 0.15 });
    expect(r2?.maxR2cs).toBeCloseTo(0.32769, 5);
    expect(r2?.r2cs).toBeCloseTo(0.15 * 0.32769, 5);
  });

  it("turns a likelihood ratio χ² into a Cox-Snell R²", () => {
    const r2 = anticipatedR2("prediction_binary", "lr", { ...example1, lr: 100, lrN: 1000 });
    expect(r2?.r2cs).toBeCloseTo(1 - Math.exp(-0.1), 10);
  });

  it("reports an input error instead of a number", () => {
    expect(computeSampleSize("two_proportions", "cs", { ...DEFAULT_VALUES, p1: 0.4, p2: 0.4 })).toEqual({ kind: "error", error: "invalid" });
    expect(computeSampleSize("prediction_binary", "cs", { ...example1, r2cs: 0.9 })).toEqual({ kind: "error", error: "r2AboveMax" });
  });

  it("computes every method from the default values", () => {
    for (const m of allMethods) expect(computeSampleSize(m, "nagelkerke", DEFAULT_VALUES).kind, m).not.toBe("error");
  });
});

describe("labels the calculator uses", () => {
  it("exist in both languages for every method, field and source", () => {
    for (const locale of ["fr", "en"] as const) {
      const t = strict(locale);
      for (const g of METHOD_GROUPS) t(`sd.sampleSize.group.${g.id}`);
      for (const m of allMethods) {
        t(`sd.sampleSize.method.${METHOD_KEYS[m]}`);
        t(`sd.sampleSize.method.${METHOD_KEYS[m]}Hint`);
        for (const f of [...METHOD_FIELDS[m].main, ...METHOD_FIELDS[m].targets]) t(`sd.sampleSize.field.${f}`);
      }
      for (const s of Object.keys(R2_SOURCE_FIELDS) as R2Source[]) {
        t(`sd.sampleSize.r2Source.${s}`);
        for (const f of R2_SOURCE_FIELDS[s]) t(`sd.sampleSize.field.${f}`);
      }
    }
  });
});

describe("sampleSizeReport", () => {
  const report = (method: SampleSizeMethod, source: R2Source, values: FieldValues, locale: "fr" | "en") =>
    sampleSizeReport({ method, source, values, computation: computeSampleSize(method, source, values) }, strict(locale), locale);

  it("justifies example 1 with its criteria, events and EPP (French)", () => {
    const text = report("prediction_binary", "cs", example1, "fr");
    expect(text).toContain("Riley RD, et al. BMJ 2020;368:m441");
    expect(text).toContain("- B3 — Rétrécissement attendu ≥ 0,9 (surajustement limité) : 5 249");
    expect(text).toContain("- B2 — Erreur absolue moyenne des probabilités prédites ≤ 0,05 : 544");
    expect(text).toContain("263 événements, 8,75 événements par paramètre candidat");
    expect(text).toContain("fixée par le critère B3.");
  });

  it("writes English with its own punctuation", () => {
    const text = report("prediction_binary", "nagelkerke", { ...example1, r2Nagelkerke: 0.15 }, "en");
    expect(text).toContain("Assumptions: Candidate predictor parameters (P) = 30; ");
    expect(text).toContain("Nagelkerke R² 0.15 × max(R²cs) 0.328");
    expect(text).toMatch(/- B3 — Expected shrinkage ≥ 0\.9 \(little overfitting\): [\d,]+/);
  });

  it("states the expected interval of the risk for a time-to-event outcome", () => {
    const values = { ...DEFAULT_VALUES, parameters: 30, rate: 0.065, timepoint: 2, meanFollowUp: 2.07, r2cs: 0.051 };
    const text = report("prediction_survival", "cs", values, "en");
    expect(text).toContain("Minimum sample size: 5,143 participants (692 events, 23.07 events per candidate parameter), set by criterion T2.");
    expect(text).toContain("95% CI of");
  });

  it("gives a group comparison per group and in total", () => {
    const text = report("two_proportions", "cs", DEFAULT_VALUES, "fr");
    expect(text).toContain("**Deux proportions (test z)**");
    expect(text).toContain("93 par groupe, 186 au total.");
  });

  it("writes nothing for an error", () => {
    expect(report("two_means", "cs", { ...DEFAULT_VALUES, d: 0 }, "fr")).toBe("");
  });
});
