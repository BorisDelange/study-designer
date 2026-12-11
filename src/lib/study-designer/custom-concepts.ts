import type { ConceptSet } from "./types";

/**
 * OMOP reserves concept ids from 2 billion up for concepts a site defines itself
 * (local, or custom, concepts): the OHDSI vocabularies never use them. The band
 * ends at the largest 32-bit signed integer, the type of `concept_id` in the CDM.
 * Both bounds are inclusive, as in Linkr.
 */
export const CUSTOM_CONCEPT_ID_MIN = 2_000_000_000;
export const CUSTOM_CONCEPT_ID_MAX = 2_147_483_647;

export type CustomConceptIdError = "empty" | "notInteger" | "belowMin" | "aboveMax" | "duplicate";

export type CustomConceptIdCheck = { ok: true; id: number } | { ok: false; error: CustomConceptIdError };

/**
 * A concept id typed by the user: digits only, digit-group spaces allowed
 * ("2 000 000 001", with the plain, no-break, narrow no-break or thin spaces a
 * number formatted for display carries). Anything else (a sign, a decimal point,
 * a letter) is refused rather than read up to where it stops. Null when it is
 * not a whole number.
 */
export function parseConceptIdInput(input: string): number | null {
  const digits = input.replace(/[\s   ]/g, "");
  if (!/^\d+$/.test(digits)) return null;
  const n = Number(digits);
  return Number.isSafeInteger(n) ? n : null;
}

export function isCustomConceptId(id: string | number): boolean {
  const n = typeof id === "number" ? id : parseConceptIdInput(id);
  return n !== null && n >= CUSTOM_CONCEPT_ID_MIN && n <= CUSTOM_CONCEPT_ID_MAX;
}

/**
 * Checks the id of a local concept: a whole number in the OMOP local band, not
 * already held by another concept of the same set (`takenIds`).
 */
export function checkCustomConceptId(input: string, takenIds: Iterable<number> = []): CustomConceptIdCheck {
  if (!input.trim()) return { ok: false, error: "empty" };
  const id = parseConceptIdInput(input);
  if (id === null) return { ok: false, error: "notInteger" };
  if (id < CUSTOM_CONCEPT_ID_MIN) return { ok: false, error: "belowMin" };
  if (id > CUSTOM_CONCEPT_ID_MAX) return { ok: false, error: "aboveMax" };
  for (const taken of takenIds) if (taken === id) return { ok: false, error: "duplicate" };
  return { ok: true, id };
}

/** The local concept ids the protocol's concept sets already use. */
export function usedCustomConceptIds(sets: ConceptSet[]): number[] {
  const ids: number[] = [];
  for (const set of sets) {
    for (const item of set.expression.items) {
      const n = parseConceptIdInput(item.concept.conceptId);
      if (n !== null && isCustomConceptId(n)) ids.push(n);
    }
  }
  return ids;
}

/**
 * The id to propose for a new local concept: one past the highest the protocol
 * uses, or the start of the band. Null when the band is used up to its end.
 */
export function nextCustomConceptId(sets: ConceptSet[]): number | null {
  const used = usedCustomConceptIds(sets);
  if (used.length === 0) return CUSTOM_CONCEPT_ID_MIN;
  const next = Math.max(...used) + 1;
  return next > CUSTOM_CONCEPT_ID_MAX ? null : next;
}

/** Digits grouped by three, for display: 2000000001 → "2 000 000 001". */
export function formatConceptId(id: number | string): string {
  return String(id).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
}
