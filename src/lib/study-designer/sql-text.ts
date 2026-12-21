/**
 * Writing values into generated SQL (PostgreSQL). Every piece of a protocol or of a data
 * model that reaches a script goes through one of these: identifiers, comments, numbers,
 * dates and string literals. None lets the text it is given end the construct it is written
 * in (a quote, a comment, a line).
 */

/** An identifier PostgreSQL reads bare: a letter or `_`, then letters, digits, `_` or `$`. */
export const PLAIN_IDENTIFIER = /^[A-Za-z_][A-Za-z0-9_$]*$/;

/** PostgreSQL's longest identifier, in bytes; a longer one is cut, so two names could meet. */
export const MAX_IDENTIFIER_LENGTH = 63;

/**
 * PostgreSQL's reserved key words (appendix C of its manual, "reserved" and "reserved (can be
 * function or type)"): none of them can name a table, a view or a CTE bare.
 */
const RESERVED = new Set(
  (
    "all analyse analyze and any array as asc asymmetric authorization binary both case cast check " +
    "collate collation column concurrently constraint create cross current_catalog current_date " +
    "current_role current_schema current_time current_timestamp current_user default deferrable desc " +
    "distinct do else end except false fetch for foreign freeze from full grant group having ilike in " +
    "initially inner intersect into is isnull join lateral leading left like limit localtime " +
    "localtimestamp natural not notnull null offset on only or order outer overlaps placing primary " +
    "references returning right select session_user similar some symmetric system_user table " +
    "tablesample then to trailing true union unique user using variadic verbose when where window with"
  ).split(" "),
);

export function isSqlReservedWord(name: string): boolean {
  return RESERVED.has(name.trim().toLowerCase());
}

/** `name` as a quoted identifier: `"…"`, its double quotes doubled. */
export function sqlIdent(name: string): string {
  return `"${name.replace(/"/g, '""')}"`;
}

/** A column or table name: bare when PostgreSQL reads it so, else quoted. */
export function sqlName(name: string): string {
  const n = name.trim();
  return PLAIN_IDENTIFIER.test(n) && !isSqlReservedWord(n) ? n : sqlIdent(n);
}

/** A table, `schema.table` or `table`, each part through `sqlName`. */
export function sqlTable(qualified: string): string {
  const name = qualified.trim();
  const parts = name.split(".");
  if (parts.length === 2 && parts.every((p) => PLAIN_IDENTIFIER.test(p))) return parts.map(sqlName).join(".");
  return sqlName(name);
}

/**
 * Text for a block comment (`/* … *\/`): a line, with nothing that opens or closes a comment
 * (PostgreSQL nests them, so `/*` counts as much as `*\/`).
 */
export function sqlComment(text: string): string {
  return oneLine(text).replace(/\*\//g, "* /").replace(/\/\*/g, "/ *");
}

/** Text for a line comment (`-- …`): one line, which ends where the comment does. */
export function sqlLineComment(text: string): string {
  return oneLine(text);
}

function oneLine(text: string): string {
  return String(text ?? "")
    .replace(/[\r\n\u0085\u2028\u2029]+/g, " ")
    .trim();
}

/** A whole number as written in SQL, or null: OMOP concept ids, visit concepts, counts. */
export function sqlInt(value: unknown): string | null {
  const s = typeof value === "number" ? (Number.isSafeInteger(value) ? String(value) : "") : typeof value === "string" ? value.trim() : "";
  return /^-?\d+$/.test(s) ? s.replace(/^(-?)0+(?=\d)/, "$1") : null;
}

/** A finite number as written in SQL, or null. */
export function sqlNum(value: unknown): string | null {
  const n = typeof value === "number" ? value : typeof value === "string" && value.trim() ? Number(value) : NaN;
  return Number.isFinite(n) ? String(n) : null;
}

/** A calendar day (`yyyy-mm-dd`, a day that exists) as `DATE 'yyyy-mm-dd'`, or null. */
export function sqlDate(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!m) return null;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  if (d.getUTCFullYear() !== +m[1] || d.getUTCMonth() !== +m[2] - 1 || d.getUTCDate() !== +m[3]) return null;
  return `DATE '${m[0]}'`;
}

/** A string literal, `'…'`, its quotes doubled (standard_conforming_strings, PostgreSQL's default). */
export function sqlString(value: string): string {
  return `'${String(value).replace(/'/g, "''")}'`;
}

/**
 * `base` made a name no other in `taken` has (case aside), at most 63 characters: `base`,
 * else `base_2`, `base_3`… A reserved word gets a suffix too. The name is added to `taken`.
 */
export function uniqueSqlName(base: string, taken: Set<string>): string {
  const root = base.slice(0, MAX_IDENTIFIER_LENGTH);
  const free = (n: string) => !taken.has(n.toLowerCase()) && !isSqlReservedWord(n);
  let name = root;
  for (let i = 2; !free(name); i++) {
    const suffix = `_${i}`;
    name = `${root.slice(0, MAX_IDENTIFIER_LENGTH - suffix.length)}${suffix}`;
  }
  taken.add(name.toLowerCase());
  return name;
}
