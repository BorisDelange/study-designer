import { describe, expect, it } from "vitest";
import {
  chiSquared1df,
  mapeSampleSize,
  maxR2csBinary,
  normalQuantile,
  optimismShrinkage,
  overallRiskSampleSize,
  predictionBinary,
  predictionContinuous,
  predictionSurvival,
  proportionPrecision,
  r2csFromLikelihoodRatio,
  r2csFromNagelkerke,
  shrinkageSampleSize,
  studentQuantile,
  survivalPersonTime,
  survivalRiskInterval,
  twoMeans,
  twoProportions,
} from "./sample-size";

// Worked examples of Riley RD et al. Calculating the sample size required for developing a
// clinical prediction model. BMJ 2020;368:m441 (figures 1–5 and the three applied examples).

const targets = { shrinkage: 0.9, optimism: 0.05 };
const round2 = (x: number) => Math.round(x * 100) / 100;

describe("distributions", () => {
  it("normal quantiles", () => {
    expect(normalQuantile(0.975)).toBeCloseTo(1.959964, 6);
    expect(normalQuantile(0.8)).toBeCloseTo(0.841621, 6);
    expect(normalQuantile(0.5)).toBeCloseTo(0, 10);
    expect(normalQuantile(0.025)).toBeCloseTo(-1.959964, 6);
  });
  it("Student t quantiles (tables)", () => {
    expect(studentQuantile(0.975, 1)).toBeCloseTo(12.7062, 4);
    expect(studentQuantile(0.975, 2)).toBeCloseTo(4.3027, 4);
    expect(studentQuantile(0.975, 10)).toBeCloseTo(2.2281, 4);
    expect(studentQuantile(0.975, 30)).toBeCloseTo(2.0423, 4);
    expect(studentQuantile(0.975, 1000)).toBeCloseTo(1.9623, 4);
  });
});

describe("Riley et al. 2020, figures", () => {
  it("figure 1, binary: precise overall outcome proportion", () => {
    expect(overallRiskSampleSize(0.5, 0.05)).toBe(385);
    expect(overallRiskSampleSize(0.1, 0.05)).toBe(139);
    expect(overallRiskSampleSize(0.2, 0.05)).toBe(246);
  });

  it("figure 1, time-to-event: 2366 person-years for F(10) = 0.632 within 0.05", () => {
    expect(Math.ceil(survivalPersonTime(0.1, 10, 0.05))).toBe(2366);
    const ci = survivalRiskInterval(0.1, 10, 2366);
    expect(ci.risk).toBeCloseTo(0.632, 3);
    expect(ci.lower).toBeCloseTo(0.582, 3);
    expect(ci.upper).toBeCloseTo(0.676, 3);
  });

  it("figure 2: mean absolute prediction error", () => {
    expect(mapeSampleSize(10, 0.3, 0.05)).toBe(461);
    expect(mapeSampleSize(10, 0.3, 0.04)).toBe(695);
    // Example 1, criterion B2.
    expect(mapeSampleSize(30, 0.05, 0.05)).toBe(544);
    // An outcome proportion above 0.5 is taken as 1 − φ.
    expect(mapeSampleSize(10, 0.7, 0.05)).toBe(461);
  });

  it("figure 3: shrinkage of 0.9 with 20 parameters and R²_CS 0.1", () => {
    // The paper prints 1698 for 1698.04; pmsampsize rounds up, as here.
    expect(shrinkageSampleSize(20, 0.1, 0.9)).toBe(1699);
  });

  it("figure 5: optimism of 0.05 in R²_Nagelkerke", () => {
    expect(optimismShrinkage(0.2, 0.33, 0.05)).toBeCloseTo(0.924, 3);
    // With S rounded to 0.924 as printed: n = 1078.9.
    expect(shrinkageSampleSize(20, 0.2, 0.924)).toBe(1079);
  });

  it("supplementary S5: max(R²_CS) by outcome proportion, as listed in the text", () => {
    const listed: [number, number][] = [[0.5, 0.75], [0.4, 0.74], [0.3, 0.71], [0.2, 0.63], [0.1, 0.48], [0.05, 0.33], [0.01, 0.11]];
    for (const [prevalence, max] of listed) expect(round2(maxR2csBinary(prevalence)), String(prevalence)).toBe(max);
  });

  it("figure 4 and Cox-Snell conversions", () => {
    // Example 1: R²_Nagelkerke 0.15 with max(R²_CS) 0.33 gives R²_CS ≈ 0.05.
    expect(round2(r2csFromNagelkerke(0.15, maxR2csBinary(0.05)))).toBe(0.05);
    expect(r2csFromLikelihoodRatio(100, 1000)).toBeCloseTo(1 - Math.exp(-0.1), 12);
  });
});

describe("Riley et al. 2020, applied examples", () => {
  it("example 1, binary outcome (pre-eclampsia): 5249 women, 263 events, EPP 8.75", () => {
    const out = predictionBinary({ parameters: 30, prevalence: 0.05, r2cs: 0.05, riskMargin: 0.05, mape: 0.05, ...targets });
    if (!out.ok) throw new Error(out.error);
    const { result } = out;
    expect(result.n).toBe(5249);
    expect(result.driver).toBe("B3");
    expect(Math.ceil(result.events)).toBe(263);
    expect(round2(result.epp)).toBe(8.75);
    expect(result.criteria.find((c) => c.id === "B2")?.n).toBe(544);
    expect(round2(result.maxR2cs)).toBe(0.33);
  });

  it("example 1 with 20 candidate parameters: 3500 women, 175 events", () => {
    const out = predictionBinary({ parameters: 20, prevalence: 0.05, r2cs: 0.05, riskMargin: 0.05, mape: 0.05, ...targets });
    if (!out.ok) throw new Error(out.error);
    expect(out.result.n).toBe(3500);
    expect(Math.ceil(out.result.events)).toBe(175);
    expect(round2(out.result.epp)).toBe(8.75);
  });

  it("example 2, time-to-event outcome (recurrent VTE): 5143 participants, 692 events, EPP 23.1", () => {
    const input = { parameters: 30, rate: 0.065, timepoint: 2, meanFollowUp: 2.07, r2cs: 0.051, riskMargin: 0.05, ...targets };
    const out = predictionSurvival(input);
    if (!out.ok) throw new Error(out.error);
    expect(out.result.n).toBe(5143);
    expect(out.result.driver).toBe("T2");
    expect(Math.round(out.result.events)).toBe(692);
    expect(Math.round(out.result.epp * 10) / 10).toBe(23.1);
    const twenty = predictionSurvival({ ...input, parameters: 20 });
    if (!twenty.ok) throw new Error(twenty.error);
    expect(twenty.result.n).toBe(3429);
    expect(Math.round(twenty.result.epp * 10) / 10).toBe(23.1);
  });

  it("example 3, continuous outcome (fat-free mass): 254 participants driven by the residual SD", () => {
    const out = predictionContinuous({ parameters: 20, r2: 0.9, mean: 26.7, sd: 8.7, meanMargin: 0.1, ...targets });
    if (!out.ok) throw new Error(out.error);
    expect(out.result.n).toBe(254);
    expect(out.result.driver).toBe("C2");
    expect(out.result.perParameter).toBeCloseTo(12.7, 1);
    // "only 68 participants are needed to minimise overfitting"
    expect(out.result.criteria.find((c) => c.id === "C3")?.n).toBe(68);
  });

  it("step 3, continuous: 206 participants for 30 parameters and R² 0.7", () => {
    const out = predictionContinuous({ parameters: 30, r2: 0.7, mean: 10, sd: 2, meanMargin: 0.1, ...targets });
    if (!out.ok) throw new Error(out.error);
    expect(out.result.criteria.find((c) => c.id === "C3")?.n).toBe(206);
  });
});

describe("prediction input checks", () => {
  const base = { parameters: 10, prevalence: 0.1, r2cs: 0.05, riskMargin: 0.05, mape: 0.05, ...targets };
  it("rejects an R²_CS above its maximum for the outcome proportion", () => {
    expect(predictionBinary({ ...base, r2cs: 0.5 })).toEqual({ ok: false, error: "r2AboveMax" });
  });
  it("rejects a fractional number of parameters", () => {
    expect(predictionBinary({ ...base, parameters: 2.5 })).toEqual({ ok: false, error: "parameters" });
  });
  it("leaves out the MAPE criterion above 30 parameters", () => {
    const out = predictionBinary({ ...base, parameters: 40 });
    if (!out.ok) throw new Error(out.error);
    expect(out.result.criteria.find((c) => c.id === "B2")?.n).toBeNull();
  });
  it("rejects a zero mean for a continuous outcome", () => {
    expect(predictionContinuous({ parameters: 5, r2: 0.5, mean: 0, sd: 1, meanMargin: 0.1, ...targets })).toEqual({ ok: false, error: "mean" });
  });
});

describe("group comparisons and precision (textbook formulas)", () => {
  it("two proportions, 30% vs 50%, α 0.05, power 80%: 93 per group (Fleiss, no continuity correction)", () => {
    expect(twoProportions(0.3, 0.5, 0.05, 0.8)).toEqual({ perGroup: 93, total: 186 });
    expect(twoProportions(0.3, 0.3, 0.05, 0.8)).toBeNull();
  });
  it("two means, d = 0.5, α 0.05, power 80%: 64 per group (t test, as G*Power and pwr.t.test)", () => {
    expect(twoMeans(0.5, 0.05, 0.8)).toEqual({ perGroup: 64, total: 128 });
    // pwr.t.test: d = 0.8 → 25.52, d = 0.2 → 393.4, power 90 % with d = 0.5 → 85.03.
    expect(twoMeans(0.8, 0.05, 0.8)?.perGroup).toBe(26);
    expect(twoMeans(0.2, 0.05, 0.8)?.perGroup).toBe(394);
    expect(twoMeans(0.5, 0.05, 0.9)?.perGroup).toBe(86);
  });
  it("Student's quantile meets the normal one past 1,000 degrees of freedom", () => {
    expect(studentQuantile(0.975, 10)).toBeCloseTo(2.228139, 5);
    expect(studentQuantile(0.975, 1000)).toBeCloseTo(1.962339, 5);
    expect(studentQuantile(0.975, 100000)).toBeCloseTo(1.959964, 5);
  });
  it("chi-squared with 1 df: N = (z₁₋α/₂ + z₁₋β)² / w²", () => {
    // λ = 7.849 for α 0.05 and power 80%: w = 0.5 → 31.4, rounded up.
    expect(chiSquared1df(0.5, 0.05, 0.8)).toEqual({ perGroup: 32, total: 32 });
  });
  it("precision of a proportion: 385 for 50% ± 5%", () => {
    expect(proportionPrecision(0.5, 0.05, 0.95)).toBe(385);
    expect(proportionPrecision(0.1, 0.03, 0.95)).toBe(385);
  });
});
