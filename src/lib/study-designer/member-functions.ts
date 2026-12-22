import { BADGE_COLORS } from "./badges";
import { storedValue } from "./storage/stored-value";
import type { MemberFunctions } from "./storage/server-protocols";
import type { BadgeColor } from "./types";

/**
 * What a member does in a project (server mode), apart from what they may do in the app (their role
 * in the protocol): referent, sponsor, methodologist… The instance's list (Settings, *Functions*;
 * library `member-functions`, `localStorage` `linkr-sd-member-functions` client-only), each with its
 * labels in French and English, its colour, and whether it is an **assignee**, as GitLab's: an
 * assignee shows on the protocol's card, and *Assigned to me* filters on it. A member stores the
 * functions' ids. The plan: docs/planning/research-portfolio-plan.md §4.
 */

export const MEMBER_FUNCTIONS_KEY = "linkr-sd-member-functions";
export const MEMBER_FUNCTIONS_CHANGED_EVENT = "study-designer:member-functions-changed";

export interface MemberFunctionDef {
  id: string;
  label: { fr: string; en: string };
  color: BadgeColor;
  assignee: boolean;
}

export const DEFAULT_MEMBER_FUNCTIONS: readonly MemberFunctionDef[] = [
  { id: "referent", label: { fr: "Référent", en: "Referent" }, color: "violet", assignee: true },
  { id: "sponsor", label: { fr: "Porteur du projet", en: "Project lead" }, color: "blue", assignee: false },
  { id: "methodologist", label: { fr: "Méthodologiste", en: "Methodologist" }, color: "cyan", assignee: false },
  { id: "data-manager", label: { fr: "Data manager", en: "Data manager" }, color: "green", assignee: false },
  { id: "dpo", label: { fr: "DPO", en: "DPO" }, color: "slate", assignee: false },
];

const isColor = (v: unknown): v is BadgeColor => BADGE_COLORS.some((c) => c.value === v);

function readFunction(value: unknown): MemberFunctionDef | null {
  if (!value || typeof value !== "object") return null;
  const v = value as Record<string, unknown>;
  if (typeof v.id !== "string" || !v.id.trim() || v.id.length > 60) return null;
  const raw = (v.label && typeof v.label === "object" ? v.label : {}) as Record<string, unknown>;
  const label = { fr: typeof raw.fr === "string" ? raw.fr : "", en: typeof raw.en === "string" ? raw.en : "" };
  if (!label.fr.trim() && !label.en.trim()) return null;
  return { id: v.id.trim(), label, color: isColor(v.color) ? v.color : "slate", assignee: v.assignee === true };
}

/** The stored functions, ids unique, in their order; the defaults when none is stored or readable. */
export function parseMemberFunctions(raw: string | null): MemberFunctionDef[] {
  if (!raw) return [...DEFAULT_MEMBER_FUNCTIONS];
  try {
    const parsed: unknown = JSON.parse(raw);
    const list = Array.isArray(parsed) ? parsed : (parsed as { functions?: unknown })?.functions;
    if (!Array.isArray(list)) return [...DEFAULT_MEMBER_FUNCTIONS];
    const seen = new Set<string>();
    const out = list.map(readFunction).filter((f): f is MemberFunctionDef => !!f && !seen.has(f.id) && !!seen.add(f.id));
    return out.length ? out : [...DEFAULT_MEMBER_FUNCTIONS];
  } catch {
    return [...DEFAULT_MEMBER_FUNCTIONS];
  }
}

export function serializeMemberFunctions(functions: readonly MemberFunctionDef[]): string {
  return JSON.stringify({ version: 1, functions });
}

export const memberFunctionStore = storedValue<MemberFunctionDef[]>({
  kind: "member-functions",
  key: MEMBER_FUNCTIONS_KEY,
  event: MEMBER_FUNCTIONS_CHANGED_EVENT,
  parse: parseMemberFunctions,
  serialize: serializeMemberFunctions,
});

/** A function's label in `lang`, else the other language; an unknown id as it is. */
export function functionName(id: string, lang: string, defs: readonly MemberFunctionDef[]): string {
  const f = defs.find((d) => d.id === id);
  if (!f) return id;
  return (lang === "fr" ? f.label.fr : f.label.en).trim() || (lang === "fr" ? f.label.en : f.label.fr).trim() || id;
}

/** A protocol's assignees: its members holding a function flagged assignee, with those functions. */
export function assigneesOf(held: readonly MemberFunctions[], defs: readonly MemberFunctionDef[]): MemberFunctions[] {
  const assigning = new Set(defs.filter((d) => d.assignee).map((d) => d.id));
  return held.map((m) => ({ ...m, functions: m.functions.filter((f) => assigning.has(f)) })).filter((m) => m.functions.length > 0);
}

/** Whether `userId` is among a protocol's assignees. */
export function isAssignedTo(held: readonly MemberFunctions[], defs: readonly MemberFunctionDef[], userId: number): boolean {
  return assigneesOf(held, defs).some((m) => m.userId === userId);
}
