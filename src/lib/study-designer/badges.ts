import type { BadgeColor, ProtocolBadge } from "./types";

/**
 * Badges on protocols, Linkr's (`ProjectBadge`): a free label and a colour, chosen
 * per protocol. The labels used on other protocols are offered as suggestions, so
 * a set of protocols converges on one spelling of each tag. Adding one, and
 * categories (`Phase::III`), are in `badge-categories.ts`.
 */

/**
 * Linkr's preset colours, in Linkr's order, as Tailwind classes. `outline` is the value half of a categorized badge (`Phase::III`): the colour as
 * border and text on the page ground, beside the filled category half.
 */
export const BADGE_COLORS: { value: BadgeColor; chip: string; swatch: string; outline: string }[] = [
  { value: "blue", chip: "bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300", swatch: "bg-blue-400", outline: "border-blue-300 text-blue-700 dark:border-blue-800 dark:text-blue-300" },
  { value: "red", chip: "bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300", swatch: "bg-red-400", outline: "border-red-300 text-red-700 dark:border-red-800 dark:text-red-300" },
  { value: "green", chip: "bg-green-100 text-green-700 dark:bg-green-950 dark:text-green-300", swatch: "bg-green-400", outline: "border-green-300 text-green-700 dark:border-green-800 dark:text-green-300" },
  { value: "violet", chip: "bg-violet-100 text-violet-700 dark:bg-violet-950 dark:text-violet-300", swatch: "bg-violet-400", outline: "border-violet-300 text-violet-700 dark:border-violet-800 dark:text-violet-300" },
  { value: "amber", chip: "bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300", swatch: "bg-amber-400", outline: "border-amber-300 text-amber-700 dark:border-amber-800 dark:text-amber-300" },
  { value: "rose", chip: "bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300", swatch: "bg-rose-400", outline: "border-rose-300 text-rose-700 dark:border-rose-800 dark:text-rose-300" },
  { value: "cyan", chip: "bg-cyan-100 text-cyan-700 dark:bg-cyan-950 dark:text-cyan-300", swatch: "bg-cyan-400", outline: "border-cyan-300 text-cyan-700 dark:border-cyan-800 dark:text-cyan-300" },
  { value: "slate", chip: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300", swatch: "bg-slate-400", outline: "border-slate-300 text-slate-700 dark:border-slate-700 dark:text-slate-300" },
];

export function badgeChipClass(color: BadgeColor): string {
  return (BADGE_COLORS.find((c) => c.value === color) ?? BADGE_COLORS[0]).chip;
}

export function badgeOutlineClass(color: BadgeColor): string {
  return (BADGE_COLORS.find((c) => c.value === color) ?? BADGE_COLORS[0]).outline;
}

const key = (label: string) => label.trim().toLocaleLowerCase();

const isColor = (v: unknown): v is BadgeColor => BADGE_COLORS.some((c) => c.value === v);

/** Badges as a file has them: each with an id, a label and a preset colour (blue otherwise); the others dropped. */
export function readBadges(raw: unknown): ProtocolBadge[] {
  if (!Array.isArray(raw)) return [];
  const out: ProtocolBadge[] = [];
  for (const b of raw) {
    if (!b || typeof b !== "object") continue;
    const { id, label, color } = b as Record<string, unknown>;
    if (typeof id !== "string" || !id || typeof label !== "string" || !label.trim() || out.some((x) => x.id === id)) continue;
    out.push({ id, label: label.trim(), color: isColor(color) ? color : "blue" });
  }
  return out;
}

/** What carries badges: a protocol, a protocol template. */
interface Badged {
  id: string;
  badges?: ProtocolBadge[];
}

/** Badges of the others (protocols, or templates), one per label (first colour seen), minus the ones attached, by label. */
export function badgeSuggestions(projects: readonly Badged[], attached: ProtocolBadge[], selfId?: string): ProtocolBadge[] {
  const taken = new Set(attached.map((b) => key(b.label)));
  const seen = new Map<string, ProtocolBadge>();
  for (const p of projects) {
    if (p.id === selfId) continue;
    for (const b of p.badges ?? []) {
      const k = key(b.label);
      if (k && !taken.has(k) && !seen.has(k)) seen.set(k, b);
    }
  }
  return [...seen.values()].sort((a, b) => a.label.localeCompare(b.label));
}

/** A protocol (or a template) has one of the chosen labels (case aside); no label chosen keeps every one. */
export function hasAnyBadge(project: Pick<Badged, "badges">, labels: string[]): boolean {
  if (!labels.length) return true;
  const wanted = new Set(labels.map(key));
  return (project.badges ?? []).some((b) => wanted.has(key(b.label)));
}
