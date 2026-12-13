import type { ProtocolLicense, ProtocolTask } from "./types";

/**
 * What a protocol's Summary holds besides its README (`SummarySection`): its licence and its
 * to-do list, as a Linkr project's Summary. Pure.
 */

/** The standard licences offered for a protocol: Creative Commons, for documents. */
export const STANDARD_LICENSES: { id: Exclude<ProtocolLicense["id"], "custom">; name: string; url: string }[] = [
  { id: "CC-BY-4.0", name: "Creative Commons Attribution 4.0", url: "https://creativecommons.org/licenses/by/4.0/" },
  { id: "CC-BY-SA-4.0", name: "Creative Commons Attribution-ShareAlike 4.0", url: "https://creativecommons.org/licenses/by-sa/4.0/" },
  { id: "CC0-1.0", name: "CC0 1.0 Universal", url: "https://creativecommons.org/publicdomain/zero/1.0/" },
];

/** The licence's name, as a report or a card writes it; "" for none. */
export function licenseName(license: ProtocolLicense | undefined): string {
  if (!license) return "";
  if (license.id === "custom") return license.name?.trim() ?? "";
  return STANDARD_LICENSES.find((l) => l.id === license.id)?.name ?? license.id;
}

/** The address of a standard licence's text, in the page's language when the site has it. */
export function licenseUrl(license: ProtocolLicense | undefined, locale: string): string | null {
  const known = license && STANDARD_LICENSES.find((l) => l.id === license.id);
  if (!known) return null;
  return locale === "fr" ? `${known.url}deed.fr` : known.url;
}

// The official texts, each loaded the first time it is chosen (together ~40 KB). Named one by
// one, not globbed: the end-to-end tests read this module outside Vite.
const LICENSE_TEXTS: Record<Exclude<ProtocolLicense["id"], "custom">, () => Promise<{ default: string }>> = {
  "CC-BY-4.0": () => import("./license-texts/CC-BY-4.0.md?raw"),
  "CC-BY-SA-4.0": () => import("./license-texts/CC-BY-SA-4.0.md?raw"),
  "CC0-1.0": () => import("./license-texts/CC0-1.0.md?raw"),
};

/** A standard licence's official text, as Linkr's licence picker fills its editor with it. */
export async function loadLicenseText(id: Exclude<ProtocolLicense["id"], "custom">): Promise<string> {
  const load = LICENSE_TEXTS[id];
  if (!load) throw new Error(`Unknown licence: ${id}`);
  return (await load()).default;
}

/** A licence read from a file, or undefined when it is not one. */
export function parseProtocolLicense(raw: unknown): ProtocolLicense | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const r = raw as Record<string, unknown>;
  const str = (v: unknown) => (typeof v === "string" ? v : undefined);
  // A standard licence keeps its text when it has one: chosen here, it holds the official text, maybe edited.
  if (STANDARD_LICENSES.some((l) => l.id === r.id)) {
    const text = str(r.text);
    return text ? { id: r.id as ProtocolLicense["id"], text } : { id: r.id as ProtocolLicense["id"] };
  }
  // A custom licence being written may have no name yet: it is kept.
  if (r.id === "custom") return { id: "custom", name: str(r.name) ?? "", text: str(r.text) ?? "" };
  return undefined;
}

/** Tasks read from a file: each with an id and a text, `done` a boolean. */
export function parseProtocolTasks(raw: unknown): ProtocolTask[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: ProtocolTask[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const r = item as Record<string, unknown>;
    if (typeof r.text !== "string" || typeof r.id !== "string" || !r.id || seen.has(r.id)) continue;
    seen.add(r.id);
    out.push({ id: r.id, text: r.text, done: r.done === true });
  }
  return out;
}

/** How far the to-do list is: tasks done, of how many, as a whole percentage. */
export function taskProgress(tasks: readonly ProtocolTask[]): { done: number; total: number; percent: number } {
  const done = tasks.filter((t) => t.done).length;
  return { done, total: tasks.length, percent: tasks.length ? Math.round((done / tasks.length) * 100) : 0 };
}
