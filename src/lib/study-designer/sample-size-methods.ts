/**
 * The calculator's methods: which inputs each takes, the computation they dispatch to, and the
 * justification paragraph inserted into the Sample size section.
 */
import {
  chiSquared1df,
  maxR2csBinary,
  maxR2csSurvival,
  predictionBinary,
  predictionContinuous,
  predictionSurvival,
  proportionPrecision,
  r2csFromLikelihoodRatio,
  r2csFromNagelkerke,
  twoMeans,
  twoProportions,
  type Criterion,
  type GroupSampleSize,
  type PredictionError,
  type PredictionResult,
} from "./sample-size";

export type SampleSizeMethod =
  | "prediction_binary"
  | "prediction_survival"
  | "prediction_continuous"
  | "two_proportions"
  | "two_means"
  | "chi_squared"
  | "proportion_precision";

export const METHOD_GROUPS: { id: "prediction" | "comparison" | "descriptive"; methods: SampleSizeMethod[] }[] = [
  { id: "prediction", methods: ["prediction_binary", "prediction_survival", "prediction_continuous"] },
  { id: "comparison", methods: ["two_proportions", "two_means", "chi_squared"] },
  { id: "descriptive", methods: ["proportion_precision"] },
];

/** Label key suffix of each method: `sd.sampleSize.method.<key>` and `….<key>Hint`. */
export const METHOD_KEYS: Record<SampleSizeMethod, string> = {
  prediction_binary: "predictionBinary",
  prediction_survival: "predictionSurvival",
  prediction_continuous: "predictionContinuous",
  two_proportions: "twoProportions",
  two_means: "twoMeans",
  chi_squared: "chiSquared",
  proportion_precision: "proportionPrecision",
};

/** How the anticipated Cox-Snell R² is obtained (Riley et al. 2020, figure 4). */
export type R2Source = "nagelkerke" | "cs" | "lr";

export type FieldKey =
  | "alpha" | "power" | "p1" | "p2" | "d" | "w"
  | "proportion" | "margin" | "confidence"
  | "parameters" | "prevalence" | "rate" | "timepoint" | "meanFollowUp" | "r2" | "mean" | "sd"
  | "r2Nagelkerke" | "r2cs" | "lr" | "lrN"
  | "shrinkage" | "optimism" | "riskMargin" | "mape" | "meanMargin";

export type FieldValues = Record<FieldKey, number>;

/** Starting values: Riley et al.'s recommended targets, and placeholders the user replaces. */
export const DEFAULT_VALUES: FieldValues = {
  alpha: 0.05, power: 0.8, p1: 0.3, p2: 0.5, d: 0.5, w: 0.3,
  proportion: 0.5, margin: 0.05, confidence: 0.95,
  parameters: 10, prevalence: 0.1, rate: 0.1, timepoint: 2, meanFollowUp: 2, r2: 0.5, mean: 50, sd: 10,
  r2Nagelkerke: 0.15, r2cs: 0.05, lr: 50, lrN: 1000,
  shrinkage: 0.9, optimism: 0.05, riskMargin: 0.05, mape: 0.05, meanMargin: 0.1,
};

export interface MethodFields {
  /** Inputs that describe the study. */
  main: FieldKey[];
  /** Whether the anticipated Cox-Snell R² is asked (binary and time-to-event prediction). */
  r2cs: boolean;
  /** Targets with recommended defaults. */
  targets: FieldKey[];
}

export const METHOD_FIELDS: Record<SampleSizeMethod, MethodFields> = {
  prediction_binary: { main: ["parameters", "prevalence"], r2cs: true, targets: ["shrinkage", "optimism", "riskMargin", "mape"] },
  prediction_survival: { main: ["parameters", "rate", "timepoint", "meanFollowUp"], r2cs: true, targets: ["shrinkage", "optimism", "riskMargin"] },
  prediction_continuous: { main: ["parameters", "r2", "mean", "sd"], r2cs: false, targets: ["shrinkage", "optimism", "meanMargin"] },
  two_proportions: { main: ["p1", "p2"], r2cs: false, targets: ["alpha", "power"] },
  two_means: { main: ["d"], r2cs: false, targets: ["alpha", "power"] },
  chi_squared: { main: ["w"], r2cs: false, targets: ["alpha", "power"] },
  proportion_precision: { main: ["proportion", "margin"], r2cs: false, targets: ["confidence"] },
};

export const R2_SOURCE_FIELDS: Record<R2Source, FieldKey[]> = {
  nagelkerke: ["r2Nagelkerke"],
  cs: ["r2cs"],
  lr: ["lr", "lrN"],
};

export interface AnticipatedR2 {
  maxR2cs: number;
  r2cs: number;
}

/** The max(R²_CS) of the outcome and the R²_CS the chosen source gives; null for other methods. */
export function anticipatedR2(method: SampleSizeMethod, source: R2Source, v: FieldValues): AnticipatedR2 | null {
  let maxR2cs: number;
  if (method === "prediction_binary") maxR2cs = maxR2csBinary(v.prevalence);
  else if (method === "prediction_survival") maxR2cs = maxR2csSurvival(v.rate, v.meanFollowUp);
  else return null;
  const r2cs =
    source === "nagelkerke" ? r2csFromNagelkerke(v.r2Nagelkerke, maxR2cs)
    : source === "lr" ? (v.lr > 0 && v.lrN > 0 ? r2csFromLikelihoodRatio(v.lr, v.lrN) : NaN)
    : v.r2cs;
  return { maxR2cs, r2cs };
}

export type Computation =
  | { kind: "groups"; result: GroupSampleSize }
  | { kind: "single"; n: number }
  | { kind: "prediction"; result: PredictionResult }
  | { kind: "error"; error: PredictionError | "invalid" };

export function computeSampleSize(method: SampleSizeMethod, source: R2Source, v: FieldValues): Computation {
  const groups = (r: GroupSampleSize | null): Computation => (r ? { kind: "groups", result: r } : { kind: "error", error: "invalid" });
  const targets = { shrinkage: v.shrinkage, optimism: v.optimism };
  switch (method) {
    case "two_proportions": return groups(twoProportions(v.p1, v.p2, v.alpha, v.power));
    case "two_means": return groups(twoMeans(v.d, v.alpha, v.power));
    case "chi_squared": return groups(chiSquared1df(v.w, v.alpha, v.power));
    case "proportion_precision": {
      const n = proportionPrecision(v.proportion, v.margin, v.confidence);
      return n === null ? { kind: "error", error: "invalid" } : { kind: "single", n };
    }
    case "prediction_binary":
    case "prediction_survival": {
      const r2cs = anticipatedR2(method, source, v)?.r2cs ?? NaN;
      const out = method === "prediction_binary"
        ? predictionBinary({ parameters: v.parameters, prevalence: v.prevalence, r2cs, riskMargin: v.riskMargin, mape: v.mape, ...targets })
        : predictionSurvival({ parameters: v.parameters, rate: v.rate, timepoint: v.timepoint, meanFollowUp: v.meanFollowUp, r2cs, riskMargin: v.riskMargin, ...targets });
      return out.ok ? { kind: "prediction", result: out.result } : { kind: "error", error: out.error };
    }
    case "prediction_continuous": {
      const out = predictionContinuous({ parameters: v.parameters, r2: v.r2, mean: v.mean, sd: v.sd, meanMargin: v.meanMargin, ...targets });
      return out.ok ? { kind: "prediction", result: out.result } : { kind: "error", error: out.error };
    }
  }
}

// ── Wording ──

type Translate = (key: string) => string;

export function fill(template: string, vars: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (match, name: string) => (name in vars ? String(vars[name]) : match));
}

export function numberFormatter(locale: string) {
  const cache = new Map<number, Intl.NumberFormat>();
  return (x: number, digits = 3) => {
    let f = cache.get(digits);
    if (!f) cache.set(digits, (f = new Intl.NumberFormat(locale, { maximumFractionDigits: digits })));
    return f.format(x);
  };
}

/** What a criterion of Riley et al.'s box 1 guarantees, with its target. */
export function criterionGoal(c: Criterion, v: FieldValues, t: Translate, fmt: (x: number, digits?: number) => string): string {
  const k = "sd.sampleSize.crit.";
  switch (c.id) {
    case "B1": return fill(t(k + "overallRisk"), { margin: fmt(v.riskMargin) });
    case "T1": return fill(t(k + "riskAtTime"), { margin: fmt(v.riskMargin), t: fmt(v.timepoint) });
    case "B2": return fill(t(k + "mape"), { mape: fmt(v.mape) });
    case "B3": case "T2": case "C3": return fill(t(k + "shrinkage"), { s: fmt(v.shrinkage) });
    case "B4": case "T3": return fill(t(k + "optimismNagelkerke"), { delta: fmt(v.optimism), s: fmt(c.shrinkage ?? NaN) });
    case "C4": return fill(t(k + "optimismR2"), { delta: fmt(v.optimism) });
    case "C1": return fill(t(k + "mean"), { margin: fmt(v.meanMargin * 100, 1) });
    case "C2": return t(k + "residualSd");
  }
}

/** The headline of a result: N, then events and EPP or participants per parameter. */
export function resultSummary(c: Computation, t: Translate, fmt: (x: number, digits?: number) => string): string {
  const k = "sd.sampleSize.result.";
  if (c.kind === "groups") {
    return c.result.perGroup === c.result.total
      ? fill(t(k + "total"), { n: fmt(c.result.total, 0) })
      : fill(t(k + "groups"), { perGroup: fmt(c.result.perGroup, 0), total: fmt(c.result.total, 0) });
  }
  if (c.kind === "single") return fill(t(k + "total"), { n: fmt(c.n, 0) });
  if (c.kind === "error") return "";
  const r = c.result;
  if (r.kind === "continuous") {
    return fill(t(k + "continuous"), { n: fmt(r.n, 0), spp: fmt(r.perParameter, 1), driver: r.driver });
  }
  return fill(t(k + "events"), { n: fmt(r.n, 0), events: fmt(Math.ceil(r.events), 0), epp: fmt(r.epp, 2), driver: r.driver });
}

export interface ReportInput {
  method: SampleSizeMethod;
  source: R2Source;
  values: FieldValues;
  computation: Computation;
}

/** The Markdown paragraph that justifies the sample size, inserted into the section's text. */
export function sampleSizeReport({ method, source, values: v, computation: c }: ReportInput, t: Translate, locale: string): string {
  if (c.kind === "error") return "";
  const fmt = numberFormatter(locale);
  const key = METHOD_KEYS[method];
  const isPrediction = c.kind === "prediction";
  const fields = METHOD_FIELDS[method];
  const assumptions = [...fields.main, ...fields.targets].map((f) => `${t(`sd.sampleSize.field.${f}`)} = ${fmt(v[f], 4)}`);
  const r2 = anticipatedR2(method, source, v);
  if (r2) {
    const vars = { r2cs: fmt(r2.r2cs), max: fmt(r2.maxR2cs), nag: fmt(v.r2Nagelkerke), lr: fmt(v.lr), n: fmt(v.lrN, 0) };
    assumptions.push(fill(t(`sd.sampleSize.report.r2.${source}`), vars));
  }

  const lines = [
    `**${t(`sd.sampleSize.method.${key}`)}** — ${t(isPrediction ? "sd.sampleSize.report.sourceRiley" : `sd.sampleSize.report.source.${key}`)}`,
    "",
    `${t("sd.sampleSize.report.assumptions")} ${assumptions.join(t("sd.sampleSize.report.separator"))}.`,
  ];
  if (c.kind === "prediction") {
    lines.push("", t("sd.sampleSize.report.criteria"), "");
    for (const crit of c.result.criteria) {
      const n = crit.n === null ? t("sd.sampleSize.crit.notApplicable") : fmt(crit.n, 0);
      lines.push(fill(t("sd.sampleSize.report.criterionLine"), { id: crit.id, goal: criterionGoal(crit, v, t, fmt), n }));
    }
  }
  lines.push("", `${resultSummary(c, t, fmt)}.`);
  if (c.kind === "prediction" && c.result.kind === "survival") {
    const ci = c.result.riskInterval;
    lines.push("", fill(t("sd.sampleSize.result.riskInterval"), {
      personTime: fmt(Math.ceil(c.result.personTime), 0), t: fmt(v.timepoint), risk: fmt(ci.risk), lower: fmt(ci.lower), upper: fmt(ci.upper),
    }));
  }
  return lines.join("\n");
}
