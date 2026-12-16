/**
 * The kinds a cost takes, apart from the cost tables (`cost-references.ts`) so that a template's
 * field (`budget.ts`, read with the template) needs nothing else: no import here.
 */

/** What a row costs as: a person's time, or another cost (a platform, a licence, a trip). */
export const COST_NATURES = ["personnel", "other"] as const;
export type CostNature = (typeof COST_NATURES)[number];

/** What an amount is per: a month (the default), a year, a day, an hour, a unit named, or once for the project. */
export const COST_PERIODS = ["month", "year", "day", "hour", "unit", "once"] as const;
export type CostPeriod = (typeof COST_PERIODS)[number];

export const CURRENCIES = ["EUR", "USD"] as const;
export type Currency = (typeof CURRENCIES)[number];
