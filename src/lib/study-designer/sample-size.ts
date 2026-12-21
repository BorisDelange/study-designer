/**
 * Sample size calculations of the Sample size section's calculator.
 *
 * Prediction model development follows Riley RD, Ensor J, Snell KIE, Harrell FE Jr, Martin GP,
 * Reitsma JB, et al. Calculating the sample size required for developing a clinical prediction
 * model. BMJ 2020;368:m441 (doi:10.1136/bmj.m441), its figures 1–5 and box 1, with the details of
 * its supplementary material as implemented by the authors' `pmsampsize` R package (CRAN): the
 * maximum Cox-Snell R², and the continuous-outcome criteria of Riley et al., Stat Med
 * 2019;38:1262-75 (Part I) and 1276-96 (Part II).
 *
 * Group comparisons are the textbook normal-approximation formulas: Fleiss JL, Levin B, Paik MC,
 * Statistical Methods for Rates and Proportions, 3rd ed., 2003 (two proportions, without continuity
 * correction); Cohen J, Statistical Power Analysis for the Behavioral Sciences, 2nd ed., 1988
 * (standardized difference d, effect size w).
 */

// ── Distributions ──

/**
 * Standard normal CDF, Marsaglia's Taylor series (J Stat Softw 2004;11(4)): absolute error near
 * double precision for |x| < 8, which covers every quantile this module needs.
 */
export function normalCdf(x: number): number {
  if (x < -8) return 0;
  if (x > 8) return 1;
  let sum = x;
  let term = x;
  let previous = 0;
  const q = x * x;
  for (let i = 3; sum !== previous; i += 2) {
    previous = sum;
    term *= q / i;
    sum = previous + term;
  }
  return 0.5 + sum * Math.exp(-0.5 * q - 0.91893853320467274178);
}

/** Inverse of `normalCdf`, by bisection (exact to double precision for 1e-12 < p < 1 - 1e-12). */
export function normalQuantile(p: number): number {
  if (!(p > 0 && p < 1)) return NaN;
  let lo = -8;
  let hi = 8;
  for (let i = 0; i < 100; i++) {
    const mid = (lo + hi) / 2;
    if (normalCdf(mid) < p) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

/**
 * P(|T| ≤ t) for Student's t with an integer number of degrees of freedom: the closed forms of
 * Abramowitz & Stegun 26.7.3 (odd df) and 26.7.4 (even df), with θ = atan(t / √df).
 */
function studentTwoSided(t: number, df: number): number {
  const theta = Math.atan(Math.abs(t) / Math.sqrt(df));
  const s = Math.sin(theta);
  const c2 = Math.cos(theta) ** 2;
  if (df % 2 === 0) {
    let term = 1;
    let sum = 1;
    for (let k = 2; k <= df - 2; k += 2) {
      term *= ((k - 1) / k) * c2;
      sum += term;
    }
    return s * sum;
  }
  if (df === 1) return (2 / Math.PI) * theta;
  let term = Math.cos(theta);
  let sum = term;
  for (let k = 3; k <= df - 2; k += 2) {
    term *= ((k - 1) / k) * c2;
    sum += term;
  }
  return (2 / Math.PI) * (theta + s * sum);
}

/**
 * Upper quantile of Student's t: the t such that P(T ≤ t) = p, for p > 0.5 and integer df ≥ 1.
 * Above 1,000 degrees of freedom the normal quantile is taken (it differs by less than 0.2 %),
 * as the closed forms cost O(df).
 */
export function studentQuantile(p: number, df: number): number {
  if (!(p > 0.5 && p < 1) || !Number.isInteger(df) || df < 1) return NaN;
  if (df > 1000) return normalQuantile(p);
  const target = 2 * p - 1;
  let lo = 0;
  let hi = 1;
  while (studentTwoSided(hi, df) < target) hi *= 2;
  for (let i = 0; i < 100; i++) {
    const mid = (lo + hi) / 2;
    if (studentTwoSided(mid, df) < target) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

// ── Group comparisons and descriptive precision ──

export interface GroupSampleSize {
  perGroup: number;
  total: number;
}

const inOpenUnit = (x: number) => Number.isFinite(x) && x > 0 && x < 1;

function zAlphaBeta(alpha: number, power: number): [number, number] | null {
  if (!inOpenUnit(alpha) || !inOpenUnit(power)) return null;
  return [normalQuantile(1 - alpha / 2), normalQuantile(power)];
}

/**
 * Two independent proportions, two-sided z test, equal groups, no continuity correction (Fleiss):
 * n = [z₁₋α/₂ √(2 p̄ q̄) + z₁₋β √(p₁q₁ + p₂q₂)]² / (p₁ − p₂)² per group.
 */
export function twoProportions(p1: number, p2: number, alpha: number, power: number): GroupSampleSize | null {
  const z = zAlphaBeta(alpha, power);
  if (!z || !inOpenUnit(p1) || !inOpenUnit(p2) || p1 === p2) return null;
  const [za, zb] = z;
  const pBar = (p1 + p2) / 2;
  const n = Math.ceil(
    (za * Math.sqrt(2 * pBar * (1 - pBar)) + zb * Math.sqrt(p1 * (1 - p1) + p2 * (1 - p2))) ** 2 / (p1 - p2) ** 2,
  );
  return { perGroup: n, total: 2 * n };
}

/**
 * Two independent means, standardized difference d (Cohen), two-sided t test, equal groups:
 * n = 2 (t₁₋α/₂,ν + t₁₋β,ν)² / d² per group with ν = 2n − 2, iterated from the normal
 * approximation until n no longer moves. 64 per group for d = 0.5, α 0.05, power 80 %, as
 * G*Power and R's pwr.t.test (63.77), where the normal approximation gives 63.
 */
export function twoMeans(d: number, alpha: number, power: number): GroupSampleSize | null {
  const z = zAlphaBeta(alpha, power);
  if (!z || !Number.isFinite(d) || d === 0) return null;
  const t = (p: number, df: number) => (p > 0.5 ? studentQuantile(p, df) : p < 0.5 ? -studentQuantile(1 - p, df) : 0);
  let n = Math.max(2, Math.ceil((2 * (z[0] + z[1]) ** 2) / d ** 2));
  for (let i = 0; i < 50; i++) {
    const df = 2 * n - 2;
    const next = Math.max(2, Math.ceil((2 * (t(1 - alpha / 2, df) + t(power, df)) ** 2) / d ** 2));
    if (next === n) break;
    n = next;
  }
  return { perGroup: n, total: 2 * n };
}

/**
 * Chi-squared test with one degree of freedom (2×2 table), effect size w (Cohen): the noncentrality
 * n·w² must reach (z₁₋α/₂ + z₁₋β)², so N = ((z₁₋α/₂ + z₁₋β) / w)² in total.
 */
export function chiSquared1df(w: number, alpha: number, power: number): GroupSampleSize | null {
  const z = zAlphaBeta(alpha, power);
  if (!z || !Number.isFinite(w) || w <= 0) return null;
  const n = Math.ceil(((z[0] + z[1]) / w) ** 2);
  return { perGroup: n, total: n };
}

/** Precision of a single proportion (Wald interval): n = z₁₋α/₂² p(1 − p) / δ². */
export function proportionPrecision(p: number, margin: number, confidence: number): number | null {
  if (!inOpenUnit(p) || !inOpenUnit(margin) || !inOpenUnit(confidence)) return null;
  const z = normalQuantile(1 - (1 - confidence) / 2);
  return Math.ceil((z * z * p * (1 - p)) / margin ** 2);
}

// ── Prediction model development (Riley et al., BMJ 2020) ──

/** The z of the paper's 95% intervals: Riley et al. and pmsampsize use 1.96 as such. */
const Z95 = 1.96;

/**
 * Largest Cox-Snell R² a logistic model can reach for an outcome proportion φ (supplementary S5):
 * 1 − exp(2 ln L_null / n), ln L_null / n = φ ln φ + (1 − φ) ln(1 − φ).
 */
export function maxR2csBinary(prevalence: number): number {
  const p = prevalence;
  return 1 - Math.exp(2 * (p * Math.log(p) + (1 - p) * Math.log(1 - p)));
}

/**
 * Largest Cox-Snell R² for a time-to-event outcome under an exponential null model, as pmsampsize
 * computes it: with E/n = rate × mean follow-up events per participant,
 * ln L_null / n = (E/n) (ln(E/n) − 1).
 */
export function maxR2csSurvival(rate: number, meanFollowUp: number): number {
  const e = rate * meanFollowUp;
  return 1 - Math.exp(2 * e * (Math.log(e) - 1));
}

/** Figure 4: R²_CS = R²_Nagelkerke × max(R²_CS). Riley et al. suggest R²_Nagelkerke = 0.15 without other information. */
export function r2csFromNagelkerke(r2Nagelkerke: number, maxR2cs: number): number {
  return r2Nagelkerke * maxR2cs;
}

/** Cox-Snell R² of an existing model from its likelihood ratio χ² and sample size: 1 − exp(−LR / n). */
export function r2csFromLikelihoodRatio(lr: number, n: number): number {
  return 1 - Math.exp(-lr / n);
}

/** Figure 3: participants for an expected uniform shrinkage S, n = P / ((S − 1) ln(1 − R²_CS / S)). */
export function shrinkageSampleSize(parameters: number, r2cs: number, shrinkage: number): number {
  return Math.ceil(parameters / ((shrinkage - 1) * Math.log(1 - r2cs / shrinkage)));
}

/** Figure 5: the shrinkage giving an expected optimism δ in R²_Nagelkerke, S = R²_CS / (R²_CS + δ max(R²_CS)). */
export function optimismShrinkage(r2cs: number, maxR2cs: number, optimism: number): number {
  return r2cs / (r2cs + optimism * maxR2cs);
}

/**
 * Figure 2 (van Smeden et al., Stat Methods Med Res 2019): participants for a mean absolute
 * prediction error, n = exp((−0.508 + 0.259 ln φ + 0.504 ln P − ln MAPE) / 0.544), with φ the
 * outcome proportion if ≤ 0.5 (else 1 − φ). Derived for P ≤ 30.
 *
 * A deliberate departure from pmsampsize, which puts φ in as given: the formula was derived for
 * φ ≤ 0.5, and the mean absolute error of predicted probabilities does not change when the
 * outcome's two values are swapped, so φ = 0.7 needs what φ = 0.3 needs.
 */
export function mapeSampleSize(parameters: number, prevalence: number, mape: number): number {
  const phi = Math.min(prevalence, 1 - prevalence);
  return Math.ceil(Math.exp((-0.508 + 0.259 * Math.log(phi) + 0.504 * Math.log(parameters) - Math.log(mape)) / 0.544));
}

export const MAPE_MAX_PARAMETERS = 30;

/** Figure 1, binary: n = (1.96 / δ)² φ (1 − φ). */
export function overallRiskSampleSize(prevalence: number, margin: number): number {
  return Math.ceil((Z95 / margin) ** 2 * prevalence * (1 - prevalence));
}

/**
 * Figure 1, time-to-event: the total person-time T for which both bounds of
 * 1 − exp(−(λ ± 1.96 √(λ/T)) t) are within δ of F(t) = 1 − exp(−λt). The lower bound is the
 * farther one, so 1.96 √(λ/T) ≤ ln(1 + δ e^{λt}) / t.
 */
export function survivalPersonTime(rate: number, timepoint: number, margin: number): number {
  const halfWidth = Math.log(1 + margin * Math.exp(rate * timepoint)) / timepoint;
  return rate * (Z95 / halfWidth) ** 2;
}

/** Expected 95% interval of F(t) = 1 − exp(−λt) for a total person-time T (figure 1). */
export function survivalRiskInterval(rate: number, timepoint: number, personTime: number) {
  const se = Z95 * Math.sqrt(rate / personTime);
  return {
    risk: 1 - Math.exp(-rate * timepoint),
    lower: 1 - Math.exp(-(rate - se) * timepoint),
    upper: 1 - Math.exp(-(rate + se) * timepoint),
  };
}

/**
 * Continuous outcome, expected (van Houwelingen) shrinkage for n participants (Riley et al. Part I,
 * as pmsampsize): S = 1 + (P − 2) / (n ln(1 − R²_app)), R²_app = (R²_adj (n − P − 1) + P) / (n − 1).
 */
export function continuousShrinkage(n: number, parameters: number, r2: number): number {
  const r2app = (r2 * (n - parameters - 1) + parameters) / (n - 1);
  return 1 + (parameters - 2) / (n * Math.log(1 - r2app));
}

const MAX_N = 10_000_000;

function continuousShrinkageSampleSize(parameters: number, r2: number, shrinkage: number): number {
  let n = parameters + 2;
  while (continuousShrinkage(n, parameters, r2) < shrinkage && n < MAX_N) n++;
  return n;
}

/**
 * Continuous outcome, precise intercept (Part I, as pmsampsize): the smallest n for which the 95%
 * interval of the mean outcome, mean ± t₀.₉₇₅,ₙ₋ₚ₋₁ √(SD² (1 − R²) / n), stays within a relative
 * margin of the mean (pmsampsize's `mmoe` = 1 + margin, 1.1 by default).
 */
function continuousInterceptSampleSize(parameters: number, r2: number, mean: number, sd: number, relativeMargin: number): number {
  const residualSd = sd * Math.sqrt(1 - r2);
  const allowed = relativeMargin * Math.abs(mean);
  // The t quantile is above the normal one, so the normal answer is a lower bound to start from.
  let n = Math.max(parameters + 2, Math.ceil(((Z95 * residualSd) / allowed) ** 2));
  while (studentQuantile(0.975, n - parameters - 1) * residualSd / Math.sqrt(n) > allowed && n < MAX_N) n++;
  return n;
}

export type CriterionId = "B1" | "B2" | "B3" | "B4" | "T1" | "T2" | "T3" | "C1" | "C2" | "C3" | "C4";

export interface Criterion {
  id: CriterionId;
  /** Participants needed for this criterion alone; null when it does not apply (B2 above 30 parameters). */
  n: number | null;
  /** Expected shrinkage factor targeted by this criterion, when it is a shrinkage criterion. */
  shrinkage?: number;
}

export type PredictionError =
  | "parameters"
  | "prevalence"
  | "r2"
  | "r2AboveMax"
  | "shrinkage"
  | "optimism"
  | "margin"
  | "mape"
  | "rate"
  | "timepoint"
  | "followUp"
  | "mean"
  | "sd";

interface PredictionBase {
  criteria: Criterion[];
  /** Minimum sample size: the largest n over the applicable criteria. */
  n: number;
  driver: CriterionId;
  parameters: number;
}

export interface BinaryPredictionResult extends PredictionBase {
  kind: "binary";
  maxR2cs: number;
  r2cs: number;
  events: number;
  /** Events per candidate predictor parameter. */
  epp: number;
}

export interface SurvivalPredictionResult extends PredictionBase {
  kind: "survival";
  maxR2cs: number;
  r2cs: number;
  events: number;
  epp: number;
  personTime: number;
  /** Expected 95% interval of the risk at the time point, with the final n. */
  riskInterval: { risk: number; lower: number; upper: number };
}

export interface ContinuousPredictionResult extends PredictionBase {
  kind: "continuous";
  r2: number;
  /** Participants per candidate predictor parameter. */
  perParameter: number;
}

export type PredictionResult = BinaryPredictionResult | SurvivalPredictionResult | ContinuousPredictionResult;
export type Outcome<T> = { ok: true; result: T } | { ok: false; error: PredictionError };

export interface PredictionTargets {
  /** Targeted expected shrinkage factor (Riley et al.: 0.9). */
  shrinkage: number;
  /** Targeted optimism in R²_Nagelkerke (Riley et al.: 0.05). */
  optimism: number;
}

export interface BinaryPredictionInput extends PredictionTargets {
  parameters: number;
  prevalence: number;
  r2cs: number;
  /** Margin of error of the overall outcome proportion (Riley et al.: 0.05). */
  riskMargin: number;
  /** Targeted mean absolute prediction error (Riley et al.: 0.05). */
  mape: number;
}

export interface SurvivalPredictionInput extends PredictionTargets {
  parameters: number;
  /** Outcome events per unit of person-time (e.g. per person-year). */
  rate: number;
  /** Time point of the predicted risk, in the rate's time unit. */
  timepoint: number;
  meanFollowUp: number;
  r2cs: number;
  riskMargin: number;
}

export interface ContinuousPredictionInput extends PredictionTargets {
  parameters: number;
  /** Anticipated (optimism-adjusted) R². */
  r2: number;
  mean: number;
  sd: number;
  /** Relative margin of error of the mean outcome (pmsampsize: 0.1, i.e. within 10%). */
  meanMargin: number;
}

function checkTargets(t: PredictionTargets): PredictionError | null {
  if (!inOpenUnit(t.shrinkage)) return "shrinkage";
  if (!inOpenUnit(t.optimism)) return "optimism";
  return null;
}

function checkR2cs(r2cs: number, maxR2cs: number, t: PredictionTargets): PredictionError | null {
  if (!inOpenUnit(r2cs)) return "r2";
  if (!(maxR2cs > 0) || r2cs >= maxR2cs) return "r2AboveMax";
  if (r2cs >= t.shrinkage || r2cs + t.optimism * maxR2cs >= 1) return "shrinkage";
  return null;
}

function finish<T extends PredictionBase>(partial: Omit<T, "n" | "driver">): T {
  let n = 0;
  let driver: CriterionId = partial.criteria[0].id;
  for (const c of partial.criteria) {
    if (c.n !== null && c.n > n) {
      n = c.n;
      driver = c.id;
    }
  }
  return { ...partial, n, driver } as T;
}

const validParameters = (p: number) => Number.isInteger(p) && p >= 1;

/** Box 1, binary outcome: criteria B1 to B4. */
export function predictionBinary(input: BinaryPredictionInput): Outcome<BinaryPredictionResult> {
  const { parameters: P, prevalence, r2cs, shrinkage, optimism, riskMargin, mape } = input;
  if (!validParameters(P)) return { ok: false, error: "parameters" };
  if (!inOpenUnit(prevalence)) return { ok: false, error: "prevalence" };
  const targetError = checkTargets(input);
  if (targetError) return { ok: false, error: targetError };
  if (!inOpenUnit(riskMargin)) return { ok: false, error: "margin" };
  if (!inOpenUnit(mape)) return { ok: false, error: "mape" };
  const maxR2cs = maxR2csBinary(prevalence);
  const r2Error = checkR2cs(r2cs, maxR2cs, input);
  if (r2Error) return { ok: false, error: r2Error };

  const s4 = optimismShrinkage(r2cs, maxR2cs, optimism);
  const result = finish<BinaryPredictionResult>({
    kind: "binary",
    parameters: P,
    maxR2cs,
    r2cs,
    events: 0,
    epp: 0,
    criteria: [
      { id: "B1", n: overallRiskSampleSize(prevalence, riskMargin) },
      { id: "B2", n: P <= MAPE_MAX_PARAMETERS ? mapeSampleSize(P, prevalence, mape) : null },
      { id: "B3", n: shrinkageSampleSize(P, r2cs, shrinkage), shrinkage },
      { id: "B4", n: shrinkageSampleSize(P, r2cs, s4), shrinkage: s4 },
    ],
  });
  result.events = result.n * prevalence;
  result.epp = result.events / P;
  return { ok: true, result };
}

/** Box 1, time-to-event outcome: criteria T1 to T3. */
export function predictionSurvival(input: SurvivalPredictionInput): Outcome<SurvivalPredictionResult> {
  const { parameters: P, rate, timepoint, meanFollowUp, r2cs, shrinkage, optimism, riskMargin } = input;
  if (!validParameters(P)) return { ok: false, error: "parameters" };
  if (!(Number.isFinite(rate) && rate > 0)) return { ok: false, error: "rate" };
  if (!(Number.isFinite(timepoint) && timepoint > 0)) return { ok: false, error: "timepoint" };
  if (!(Number.isFinite(meanFollowUp) && meanFollowUp > 0)) return { ok: false, error: "followUp" };
  const targetError = checkTargets(input);
  if (targetError) return { ok: false, error: targetError };
  if (!inOpenUnit(riskMargin)) return { ok: false, error: "margin" };
  const maxR2cs = maxR2csSurvival(rate, meanFollowUp);
  const r2Error = checkR2cs(r2cs, maxR2cs, input);
  if (r2Error) return { ok: false, error: r2Error };

  const s3 = optimismShrinkage(r2cs, maxR2cs, optimism);
  const result = finish<SurvivalPredictionResult>({
    kind: "survival",
    parameters: P,
    maxR2cs,
    r2cs,
    events: 0,
    epp: 0,
    personTime: 0,
    riskInterval: { risk: 0, lower: 0, upper: 0 },
    criteria: [
      { id: "T1", n: Math.ceil(survivalPersonTime(rate, timepoint, riskMargin) / meanFollowUp) },
      { id: "T2", n: shrinkageSampleSize(P, r2cs, shrinkage), shrinkage },
      { id: "T3", n: shrinkageSampleSize(P, r2cs, s3), shrinkage: s3 },
    ],
  });
  result.personTime = result.n * meanFollowUp;
  result.events = result.personTime * rate;
  result.epp = result.events / P;
  result.riskInterval = survivalRiskInterval(rate, timepoint, result.personTime);
  return { ok: true, result };
}

/** Box 1, continuous outcome: criteria C1 to C4. */
export function predictionContinuous(input: ContinuousPredictionInput): Outcome<ContinuousPredictionResult> {
  const { parameters: P, r2, mean, sd, shrinkage, optimism, meanMargin } = input;
  if (!validParameters(P)) return { ok: false, error: "parameters" };
  if (!inOpenUnit(r2)) return { ok: false, error: "r2" };
  if (!(Number.isFinite(mean) && mean !== 0)) return { ok: false, error: "mean" };
  if (!(Number.isFinite(sd) && sd > 0)) return { ok: false, error: "sd" };
  const targetError = checkTargets(input);
  if (targetError) return { ok: false, error: targetError };
  if (!inOpenUnit(meanMargin)) return { ok: false, error: "margin" };

  const result = finish<ContinuousPredictionResult>({
    kind: "continuous",
    parameters: P,
    r2,
    perParameter: 0,
    criteria: [
      { id: "C1", n: continuousInterceptSampleSize(P, r2, mean, sd, meanMargin) },
      // Supplementary S3: a < 10% multiplicative error in the residual standard deviation.
      { id: "C2", n: 234 + P },
      { id: "C3", n: continuousShrinkageSampleSize(P, r2, shrinkage), shrinkage },
      // R²_app − R²_adj = P (1 − R²_adj) / (n − 1) ≤ δ.
      { id: "C4", n: Math.ceil(1 + (P * (1 - r2)) / optimism) },
    ],
  });
  result.perParameter = result.n / P;
  return { ok: true, result };
}
