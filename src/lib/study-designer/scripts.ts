import { buildCohortSql, buildFilteredViewsSql, buildWideSql, type SqlMeta } from "./sql-builder";
import type { GeneratedScriptKey, ProtocolScript, StudyProtocol } from "./types";

/**
 * The protocol's SQL files (Scripts page, Linkr export).
 *
 * Until the user touches them, the files are the three the protocol generates, and they
 * follow the protocol as it changes. The user can then add files, rename and delete any,
 * and edit any: an edited generated file keeps the user's SQL from then on. *Regenerate*
 * goes back to the three generated files, dropping the edits and the added files.
 *
 * `protocol.scripts` is absent while the list is the default one, so a protocol saved
 * before scripts could be edited needs no migration.
 */

export const GENERATED_SCRIPTS: readonly { key: GeneratedScriptKey; name: string }[] = [
  { key: "cohort", name: "0_cohort.sql" },
  { key: "filteredViews", name: "1_filtered_views.sql" },
  { key: "wideFormat", name: "2_wide_format.sql" },
];

/** The three generated files, following the protocol. Their ids are their keys. */
export function defaultScripts(): ProtocolScript[] {
  return GENERATED_SCRIPTS.map(({ key, name }) => ({ id: key, name, generated: key }));
}

/** The protocol's files: its own list once the user changed it, else the generated ones. */
export function protocolScripts(protocol: Pick<StudyProtocol, "scripts">): ProtocolScript[] {
  return protocol.scripts ?? defaultScripts();
}

/** The SQL the protocol generates, per generated file. */
export function generatedSql(protocol: StudyProtocol): Record<GeneratedScriptKey, string> {
  const gi = protocol.generalInfo;
  const meta: SqlMeta = { acronym: gi.acronym, title: gi.title, version: gi.version };
  return {
    cohort: buildCohortSql(protocol.criteria, protocol.schema, protocol.statisticalUnit, meta, protocol.conceptSets),
    filteredViews: buildFilteredViewsSql(protocol.conceptSets, protocol.schema, protocol.statisticalUnit, meta),
    wideFormat: buildWideSql(protocol.variables, protocol.schema, protocol.statisticalUnit, protocol.anchors, meta, protocol.conceptSets),
  };
}

/** A file's SQL: the user's if they wrote or edited it, else what the protocol generates. */
export function scriptSql(script: ProtocolScript, generated: Record<GeneratedScriptKey, string>): string {
  if (script.sql !== undefined) return script.sql;
  return script.generated ? generated[script.generated] : "";
}

/** Whether a file's unsaved SQL (the editor's draft) differs from what it holds. */
export function isScriptDirty(draft: string | undefined, script: ProtocolScript, generated: Record<GeneratedScriptKey, string>): boolean {
  return draft !== undefined && draft !== scriptSql(script, generated);
}

/** A generated file the user edited: it no longer follows the protocol. */
export function isEditedGenerated(script: ProtocolScript): boolean {
  return !!script.generated && script.sql !== undefined;
}

/** Whether the list differs from the generated one (an added, renamed, deleted or edited file). */
export function scriptsChanged(protocol: Pick<StudyProtocol, "scripts">): boolean {
  return protocol.scripts !== undefined;
}

/** "name" → "name.sql"; a name with an extension keeps it. */
export function withSqlExtension(name: string): string {
  const trimmed = name.trim();
  return /\.[A-Za-z0-9]+$/.test(trimmed) ? trimmed : `${trimmed}.sql`;
}

export type ScriptNameError = "empty" | "invalid" | "taken";

/**
 * Why a file name cannot be used, or null. Names are compared without case, as the
 * downloaded ZIP may land on a file system that ignores it; `/`, `\` and control
 * characters are refused, as they would make folders or break the ZIP.
 */
export function scriptNameError(name: string, scripts: ProtocolScript[], selfId?: string): ScriptNameError | null {
  const trimmed = name.trim();
  if (!trimmed) return "empty";
  // eslint-disable-next-line no-control-regex
  if (/[/\\\u0000-\u001f]/.test(trimmed) || trimmed === "." || trimmed === "..") return "invalid";
  const full = withSqlExtension(trimmed).toLowerCase();
  if (scripts.some((s) => s.id !== selfId && s.name.toLowerCase() === full)) return "taken";
  return null;
}

/** A free name for a new file: "script.sql", else "script_2.sql", "script_3.sql"… */
export function nextScriptName(scripts: ProtocolScript[], base = "script"): string {
  const taken = new Set(scripts.map((s) => s.name.toLowerCase()));
  if (!taken.has(`${base}.sql`)) return `${base}.sql`;
  let n = 2;
  while (taken.has(`${base}_${n}.sql`)) n++;
  return `${base}_${n}.sql`;
}

export function addScript(scripts: ProtocolScript[], script: ProtocolScript): ProtocolScript[] {
  return [...scripts, { ...script, name: withSqlExtension(script.name) }];
}

export function renameScript(scripts: ProtocolScript[], id: string, name: string): ProtocolScript[] {
  return scripts.map((s) => (s.id === id ? { ...s, name: withSqlExtension(name) } : s));
}

export function deleteScript(scripts: ProtocolScript[], id: string): ProtocolScript[] {
  return scripts.filter((s) => s.id !== id);
}

export function setScriptSql(scripts: ProtocolScript[], id: string, sql: string): ProtocolScript[] {
  return scripts.map((s) => (s.id === id ? { ...s, sql } : s));
}

/** The files with their SQL, in the list's order, as the ZIP and the Linkr export write them. */
export function resolvedScripts(protocol: StudyProtocol): { id: string; name: string; sql: string }[] {
  const generated = generatedSql(protocol);
  return protocolScripts(protocol).map((s) => ({ id: s.id, name: s.name, sql: scriptSql(s, generated) }));
}

const GENERATED_KEYS = new Set<string>(GENERATED_SCRIPTS.map((g) => g.key));

/**
 * A stored list read back (local storage, an archive, a backup): files without an id or
 * a name are dropped, an unknown `generated` key is forgotten (the file keeps its SQL), and
 * anything that is not a list means the default files (undefined). Names become paths in
 * the downloaded ZIP, so each is made one `scriptNameError` accepts: what would make a
 * folder becomes `_`, and a name already taken gets a number (`name_2.sql`).
 */
export function normalizeScripts(raw: unknown): ProtocolScript[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const out: ProtocolScript[] = [];
  for (const item of raw) {
    if (typeof item !== "object" || item === null) continue;
    const { id, name, generated, sql } = item as Record<string, unknown>;
    if (typeof id !== "string" || !id || typeof name !== "string" || !name.trim()) continue;
    const script: ProtocolScript = { id, name: usableScriptName(name, out) };
    if (typeof generated === "string" && GENERATED_KEYS.has(generated)) script.generated = generated as GeneratedScriptKey;
    if (typeof sql === "string") script.sql = sql;
    // A file that is neither generated nor written has nothing in it: an empty one.
    else if (!script.generated) script.sql = "";
    out.push(script);
  }
  return out;
}

/** `name` as a file name of the list: no folder in it, free among `scripts`. */
function usableScriptName(name: string, scripts: ProtocolScript[]): string {
  // eslint-disable-next-line no-control-regex
  const flat = name.trim().replace(/[/\\\u0000-\u001f]/g, "_");
  if (!flat || /^\.+$/.test(flat)) return nextScriptName(scripts);
  const full = flat;
  if (!scriptNameError(full, scripts)) return full;
  const dot = full.lastIndexOf(".");
  const [base, ext] = dot > 0 ? [full.slice(0, dot), full.slice(dot)] : [full, ""];
  let n = 2;
  while (scriptNameError(`${base}_${n}${ext}`, scripts)) n++;
  return `${base}_${n}${ext}`;
}
