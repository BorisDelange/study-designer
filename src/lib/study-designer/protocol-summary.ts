import { protocolAttachments } from "./attachments";
import type { CriteriaGroupNode, CriterionNode, ProtocolLicense, SectionId, StudyProtocol } from "./types";

/**
 * What a protocol's Summary shows (`SummarySection`): its counts and its licence, as a Linkr
 * project's Summary does. Pure.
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

/** A licence read from a file, or undefined when it is not one. */
export function parseProtocolLicense(raw: unknown): ProtocolLicense | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const r = raw as Record<string, unknown>;
  const str = (v: unknown) => (typeof v === "string" ? v : undefined);
  if (STANDARD_LICENSES.some((l) => l.id === r.id)) return { id: r.id as ProtocolLicense["id"] };
  // A custom licence being written may have no name yet: it is kept.
  if (r.id === "custom") return { id: "custom", name: str(r.name) ?? "", text: str(r.text) ?? "" };
  return undefined;
}

function countCriteria(nodes: (CriterionNode | CriteriaGroupNode)[]): number {
  return nodes.reduce((n, node) => n + (node.kind === "group" ? countCriteria(node.children) : 1), 0);
}

/** One count of the Summary, and the page it leads to. */
export interface ProtocolCount {
  key: "authors" | "conceptSets" | "criteria" | "variables" | "analyses" | "phases" | "references" | "attachments";
  count: number;
  section: SectionId;
}

/** What the protocol holds, page by page, in sidebar order. */
export function protocolCounts(p: StudyProtocol): ProtocolCount[] {
  return [
    { key: "authors", count: p.generalInfo?.authors?.length ?? 0, section: "general-info" },
    { key: "conceptSets", count: p.conceptSets?.length ?? 0, section: "concept-sets" },
    { key: "criteria", count: countCriteria(p.criteria?.children ?? []), section: "criteria" },
    { key: "variables", count: p.variables?.length ?? 0, section: "variables" },
    { key: "analyses", count: p.analysis?.analyses?.length ?? 0, section: "analysis" },
    { key: "phases", count: p.timeline?.phases?.length ?? 0, section: "timeline" },
    { key: "references", count: p.references?.length ?? 0, section: "references" },
    { key: "attachments", count: protocolAttachments(p).length, section: "attachments" },
  ];
}
