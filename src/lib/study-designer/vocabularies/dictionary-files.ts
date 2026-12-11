/*
 * Copied from Linkr: packages/linkr-format/src/data-dictionary.ts
 * Copyright 2021-2026 The Linkr contributors, licensed under the Apache License,
 * Version 2.0 (http://www.apache.org/licenses/LICENSE-2.0). Unlike the Linkr
 * application (AGPL), this package of Linkr is Apache-2.0, hence the copy.
 * Kept: the repository layout and `isDictionaryFile`. Dropped: the workspace
 * export paths (`data-dictionaries/…`), which Study Designer has no use for.
 */

/**
 * A data dictionary repository (INDICATE layout): `concept_sets/*.json`,
 * `units/unit_conversions.json`, `units/recommended_units.json` and an optional
 * `config.json`.
 */
export const CONCEPT_SETS_DIR = 'concept_sets'
export const UNIT_CONVERSIONS_FILE = 'units/unit_conversions.json'
export const RECOMMENDED_UNITS_FILE = 'units/recommended_units.json'

/** Is `path` (from the repository root) part of what a dictionary sync reads?
 *  Everything else in the repo — the app, resolved snapshots, CI — is left out. */
export function isDictionaryFile(path: string): boolean {
  const parts = path.split('/')
  return (parts.length === 2 && parts[0] === CONCEPT_SETS_DIR && parts[1].endsWith('.json'))
    || path === UNIT_CONVERSIONS_FILE || path === RECOMMENDED_UNITS_FILE || path === 'config.json'
}
