import { BADGE_COLORS, badgeChipClass } from "./badges";
import { storedValue } from "./storage/stored-value";
import type { BadgeColor, StatusChange, StudyProtocol } from "./types";

export type { StatusChange };

/**
 * The statuses a protocol can have, configured by the instance (Settings, beside the badge
 * categories): each with its labels in French and English, its colour, its stage, and whether only
 * the research team may set it. The protocol stores the status's id (`generalInfo.status`), so a
 * status renamed here is renamed on every protocol; one removed keeps its id on the protocols that
 * have it, shown as it is and marked unknown.
 *
 * The defaults are the four statuses of before, with their ids, so no protocol needed migrating.
 * Kept in `localStorage` `linkr-sd-protocol-statuses` (`{ version: 1, statuses }`), the instance's
 * library `protocol-statuses` in server mode. The plan: docs/planning/research-portfolio-plan.md §4.
 */

export const PROTOCOL_STATUSES_KEY = "linkr-sd-protocol-statuses";
export const PROTOCOL_STATUSES_CHANGED_EVENT = "study-designer:protocol-statuses-changed";
export const PROTOCOL_STATUSES_VERSION = 1;

/**
 * Where a status stands, whatever its name: the counts and filters say "every open project"
 * with it. `open`: not started or being written; `active`: submitted, under way; `closed`: done.
 */
export const STATUS_STAGES = ["open", "active", "closed"] as const;
export type StatusStage = (typeof STATUS_STAGES)[number];

export interface ProtocolStatusDef {
  /** What the protocol stores. Never changed once protocols use it. */
  id: string;
  label: { fr: string; en: string };
  color: BadgeColor;
  stage: StatusStage;
  /**
   * Set only by the research team (server mode: `status:restricted`, the admin and the editors),
   * so that an author does not approve their own project. Client-only, anyone sets it.
   */
  restricted: boolean;
}

export const DEFAULT_PROTOCOL_STATUSES: readonly ProtocolStatusDef[] = [
  { id: "draft", label: { fr: "Brouillon", en: "Draft" }, color: "amber", stage: "open", restricted: false },
  { id: "submitted", label: { fr: "Soumis", en: "Submitted" }, color: "blue", stage: "active", restricted: false },
  { id: "approved", label: { fr: "Approuvé", en: "Approved" }, color: "green", stage: "active", restricted: true },
  { id: "archived", label: { fr: "Archivé", en: "Archived" }, color: "slate", stage: "closed", restricted: false },
];

const isColor = (v: unknown): v is BadgeColor => BADGE_COLORS.some((c) => c.value === v);
const isStage = (v: unknown): v is StatusStage => (STATUS_STAGES as readonly unknown[]).includes(v);

function readStatus(value: unknown): ProtocolStatusDef | null {
  if (!value || typeof value !== "object") return null;
  const v = value as Record<string, unknown>;
  if (typeof v.id !== "string" || !v.id.trim()) return null;
  const raw = (v.label && typeof v.label === "object" ? v.label : {}) as Record<string, unknown>;
  const label = { fr: typeof raw.fr === "string" ? raw.fr : "", en: typeof raw.en === "string" ? raw.en : "" };
  if (!label.fr.trim() && !label.en.trim()) return null;
  return { id: v.id.trim(), label, color: isColor(v.color) ? v.color : "slate", stage: isStage(v.stage) ? v.stage : "open", restricted: v.restricted === true };
}

/** The stored statuses, ids unique, in their order; the defaults when none is stored or readable. */
export function parseProtocolStatuses(raw: string | null): ProtocolStatusDef[] {
  if (!raw) return [...DEFAULT_PROTOCOL_STATUSES];
  try {
    const parsed: unknown = JSON.parse(raw);
    const list = Array.isArray(parsed) ? parsed : (parsed as { statuses?: unknown })?.statuses;
    if (!Array.isArray(list)) return [...DEFAULT_PROTOCOL_STATUSES];
    const seen = new Set<string>();
    const out = list.map(readStatus).filter((s): s is ProtocolStatusDef => !!s && !seen.has(s.id) && !!seen.add(s.id));
    return out.length ? out : [...DEFAULT_PROTOCOL_STATUSES];
  } catch {
    return [...DEFAULT_PROTOCOL_STATUSES];
  }
}

export function serializeProtocolStatuses(statuses: readonly ProtocolStatusDef[]): string {
  return JSON.stringify({ version: PROTOCOL_STATUSES_VERSION, statuses });
}

export const protocolStatusStore = storedValue<ProtocolStatusDef[]>({
  kind: "protocol-statuses",
  key: PROTOCOL_STATUSES_KEY,
  event: PROTOCOL_STATUSES_CHANGED_EVENT,
  parse: parseProtocolStatuses,
  serialize: serializeProtocolStatuses,
});

/** The statuses as last read, the defaults before. For exports and pure code outside React. */
export function currentProtocolStatuses(): readonly ProtocolStatusDef[] {
  return protocolStatusStore.current() ?? DEFAULT_PROTOCOL_STATUSES;
}

export function findStatus(id: string, statuses: readonly ProtocolStatusDef[] = currentProtocolStatuses()): ProtocolStatusDef | undefined {
  return statuses.find((s) => s.id === id);
}

/** A status's label in `lang`, else the other language; an unknown id as it is. */
export function statusName(id: string, lang: string, statuses: readonly ProtocolStatusDef[] = currentProtocolStatuses()): string {
  const s = findStatus(id, statuses);
  if (!s) return id;
  const own = (lang === "fr" ? s.label.fr : s.label.en).trim();
  return own || (lang === "fr" ? s.label.en : s.label.fr).trim() || id;
}

/** The status's label for an export, in the language of its labels (`t("sd.locale")`). */
export function statusLabel(id: string, t: (key: string) => string, statuses?: readonly ProtocolStatusDef[]): string {
  return id ? statusName(id, t("sd.locale"), statuses) : "";
}

/** The chip's classes and its dot's, from the status's colour; an unknown status in grey. */
export function statusStyle(id: string, statuses: readonly ProtocolStatusDef[] = currentProtocolStatuses()): { pill: string; dot: string } {
  const s = findStatus(id, statuses);
  const color = BADGE_COLORS.find((c) => c.value === (s?.color ?? "slate")) ?? BADGE_COLORS[0];
  return { pill: badgeChipClass(color.value), dot: color.swatch };
}

/** A status the protocol stores but the instance no longer has. */
export function isUnknownStatus(id: string, statuses: readonly ProtocolStatusDef[] = currentProtocolStatuses()): boolean {
  return !!id && !findStatus(id, statuses);
}

/** A new status's id from its label: lowercase ASCII words joined by hyphens, unique among `taken`. */
export function statusIdFor(label: string, taken: readonly string[]): string {
  const base =
    label
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 40) || "status";
  let id = base;
  for (let n = 2; taken.includes(id); n++) id = `${base}-${n}`;
  return id;
}

// --- History ---

/**
 * The protocol after an edit, with the change of status, if any, appended to its history. The first
 * change of a protocol that had a status before any history starts it with that status, undated.
 */
export function withStatusHistory(before: StudyProtocol | undefined, after: StudyProtocol, at: string, by: string): StudyProtocol {
  const was = before?.generalInfo?.status ?? "";
  const now = after.generalInfo?.status ?? "";
  if (was === now) return after;
  const history = [...(after.statusHistory ?? before?.statusHistory ?? [])];
  if (!history.length && was) history.push({ status: was, at: "" });
  history.push({ status: now, at, ...(by ? { by } : {}) });
  return { ...after, statusHistory: history };
}

/** When the protocol last reached `status` (ISO), from its history; null when the history does not say. */
export function reachedAt(protocol: StudyProtocol, status: string): string | null {
  const hit = [...(protocol.statusHistory ?? [])].reverse().find((c) => c.status === status && c.at);
  return hit?.at ?? null;
}

/** The Linkr project's status for a stage (`entity.json`: draft, active, archived). */
export function linkrStatus(id: string, statuses?: readonly ProtocolStatusDef[]): "draft" | "active" | "archived" {
  const stage = findStatus(id, statuses)?.stage ?? "open";
  return stage === "active" ? "active" : stage === "closed" ? "archived" : "draft";
}

/**
 * The statuses an account can choose for a protocol that has `current`: each with whether it is
 * refused (a restricted one, for an account that may not set them), and `locked` when the current
 * status is itself restricted, which such an account may not leave either. A current status the
 * instance no longer has is offered too, so the choice shows it.
 */
export function statusChoices(
  statuses: readonly ProtocolStatusDef[],
  current: string,
  mayRestricted: boolean,
): { choices: { id: string; disabled: boolean }[]; locked: boolean } {
  const locked = !mayRestricted && !!findStatus(current, statuses)?.restricted;
  const choices = statuses.map((s) => ({ id: s.id, disabled: locked || (s.restricted && !mayRestricted) }));
  if (current && !findStatus(current, statuses)) choices.push({ id: current, disabled: true });
  return { choices, locked };
}
