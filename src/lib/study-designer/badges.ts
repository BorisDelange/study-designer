import type { BadgeColor, ProtocolBadge, StudyProtocol } from "./types";

/**
 * Badges on protocols, Linkr's (`ProjectBadge`): a free label and a colour, chosen
 * per protocol. The labels used on other protocols are offered as suggestions, so
 * a set of protocols converges on one spelling of each tag.
 */

/** Linkr's preset colours, in Linkr's order, as Tailwind classes. */
export const BADGE_COLORS: { value: BadgeColor; chip: string; swatch: string }[] = [
  { value: "blue", chip: "bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300", swatch: "bg-blue-400" },
  { value: "red", chip: "bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300", swatch: "bg-red-400" },
  { value: "green", chip: "bg-green-100 text-green-700 dark:bg-green-950 dark:text-green-300", swatch: "bg-green-400" },
  { value: "violet", chip: "bg-violet-100 text-violet-700 dark:bg-violet-950 dark:text-violet-300", swatch: "bg-violet-400" },
  { value: "amber", chip: "bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300", swatch: "bg-amber-400" },
  { value: "rose", chip: "bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300", swatch: "bg-rose-400" },
  { value: "cyan", chip: "bg-cyan-100 text-cyan-700 dark:bg-cyan-950 dark:text-cyan-300", swatch: "bg-cyan-400" },
  { value: "slate", chip: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300", swatch: "bg-slate-400" },
];

export function badgeChipClass(color: BadgeColor): string {
  return (BADGE_COLORS.find((c) => c.value === color) ?? BADGE_COLORS[0]).chip;
}

const key = (label: string) => label.trim().toLocaleLowerCase();

/** The badges with one more, or the same list when the label is empty or already there. */
export function addBadge(badges: ProtocolBadge[], label: string, color: BadgeColor, id: string): ProtocolBadge[] {
  const text = label.trim();
  if (!text || badges.some((b) => key(b.label) === key(text))) return badges;
  return [...badges, { id, label: text, color }];
}

/** Badges of the other protocols, one per label (first colour seen), minus the ones attached, by label. */
export function badgeSuggestions(projects: StudyProtocol[], attached: ProtocolBadge[], selfId?: string): ProtocolBadge[] {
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

/** Every badge label in use, for the protocols page's filter. */
export function badgeLabelsInUse(projects: StudyProtocol[]): string[] {
  const seen = new Map<string, string>();
  for (const p of projects) for (const b of p.badges ?? []) if (!seen.has(key(b.label))) seen.set(key(b.label), b.label.trim());
  return [...seen.values()].sort((a, b) => a.localeCompare(b));
}

/** A protocol has one of the chosen labels (case aside); no label chosen keeps every protocol. */
export function hasAnyBadge(project: StudyProtocol, labels: string[]): boolean {
  if (!labels.length) return true;
  const wanted = new Set(labels.map(key));
  return (project.badges ?? []).some((b) => wanted.has(key(b.label)));
}
