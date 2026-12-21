import { personAffiliation } from "./person";
import JSZip from "jszip";
import type {
  StudyProtocol,
  StudyStatus,
  CriteriaGroupNode,
  CriteriaTreeNode,
  CriterionNode,
  ConceptCriteriaConfig,
  CareSiteCriteriaConfig,
  SchemaMapping,
} from "./types";
import { exportToMarkdown } from "./export-markdown";
import { resolvedScripts } from "./scripts";
import { ENTITY_MANIFEST, linkrAuthorDetails, slugify, versionStamp, withProvenanceLast } from "./linkr-format";
import { linkrEventLabel } from "./linkr-schema";
import { protocolView } from "./protocol-texts";

/**
 * A protocol as a Linkr project ZIP, in the layout Linkr 2.4.7 writes and reads
 * (`LINKR_TARGET_VERSION`):
 *   entity.json          — the project: entityId, type "project", name, description,
 *                          provenance (lineageId…), appVersion, minAppVersion
 *   README.md            — the protocol, as the Markdown export
 *   cohorts/<key>.json   — the inclusion criteria as a Linkr cohort (schemaVersion 5)
 *   scripts/_tree.json   — the generated SQL scripts, listed by path
 *   scripts/*.sql
 *   .gitignore           — Linkr's, keeping data files out of a repository
 */

/** Linkr's cohort `schemaVersion` (2.4.7, `CURRENT_SCHEMA_VERSION` in its cohort store). */
export const LINKR_COHORT_SCHEMA_VERSION = 5;

/** What Linkr's project export ignores in git: data files, never the protocol. */
const LINKR_GITIGNORE = ["**/*.csv", "**/*.parquet", "**/*.pq", "**/*.xlsx", "**/*.xls", "**/*.edits.json", ".cache/"].join("\n") + "\n";

const LINKR_STATUS: Record<StudyStatus, "draft" | "active" | "archived"> = {
  draft: "draft",
  submitted: "active",
  approved: "active",
  archived: "archived",
};

// ── Helpers ──

function stripMarkdown(text: string): string {
  return text
    .replace(/[#*_~`>]/g, "")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/\n+/g, " ")
    .trim();
}

function timestamp(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}_${pad(d.getHours())}-${pad(d.getMinutes())}-${pad(d.getSeconds())}`;
}

/** The same text in both of Linkr's languages; `{}` when there is none. */
function bilingual(text: string): Record<string, string> {
  return text ? { en: text, fr: text } : {};
}

const json = (data: unknown) => JSON.stringify(data, null, 2);

// ── Criteria tree conversion ──

type LinkrValueOperator = ">" | ">=" | "=" | "<=" | "<" | "between";

const VALUE_OPERATOR: Record<string, LinkrValueOperator> = {
  gt: ">", gte: ">=", eq: "=", lt: "<", lte: "<=", between: "between",
};

/**
 * A Study Designer criteria node in Linkr's shape:
 * - concept: string ids → numbers (an id that is not a number, such as a MIMIC drug
 *   name, cannot be one in Linkr and is left out), the event table as Linkr's
 *   `eventTableLabels` under Linkr's label, the value operator → `valueFilters`,
 *   the minimum count → `occurrenceCount`;
 * - care site: items → `values`;
 * - age, sex, death, period, duration, text: the same shape in both.
 */
function convertNode(node: CriteriaTreeNode, schema: SchemaMapping): CriteriaTreeNode {
  if (node.kind === "group") {
    return { ...node, children: node.children.map((c) => convertNode(c, schema)) };
  }

  if (node.type === "concept") {
    const src = node.config as ConceptCriteriaConfig;
    const conceptIds = src.conceptIds.map(Number).filter((n) => Number.isFinite(n));
    const conceptNames: Record<number, string> = {};
    for (const [k, v] of Object.entries(src.conceptNames)) {
      if (Number.isFinite(Number(k))) conceptNames[Number(k)] = v;
    }
    const config: Record<string, unknown> = {};
    // No table listed: Linkr searches every event table.
    if (src.eventTableLabel) config.eventTableLabels = [linkrEventLabel(src.eventTableLabel, schema)];
    config.conceptIds = conceptIds;
    config.conceptNames = conceptNames;
    if (src.valueOperator) {
      const filter: { operator: LinkrValueOperator; value: number; value2?: number } = {
        operator: VALUE_OPERATOR[src.valueOperator] ?? "=",
        value: src.valueMin ?? 0,
      };
      if (src.valueOperator === "between" && src.valueMax != null) filter.value2 = src.valueMax;
      config.valueFilters = [filter];
    }
    if (src.minOccurrences && src.minOccurrences > 1) {
      config.occurrenceCount = { operator: ">=", count: src.minOccurrences };
    }
    return { ...node, config } as CriterionNode;
  }

  if (node.type === "care_site") {
    const src = node.config as CareSiteCriteriaConfig;
    return {
      ...node,
      config: { careSiteLevel: src.careSiteLevel, values: src.items.map((item) => item.label || item.id) },
    } as CriterionNode;
  }

  return node;
}

export function convertCriteriaTree(tree: CriteriaGroupNode, schema: SchemaMapping): CriteriaGroupNode {
  return convertNode(tree, schema) as CriteriaGroupNode;
}

// ── Files ──

export interface LinkrProjectOptions {
  /** Language of the README (the page's); Linkr records a non-English one. */
  locale?: string;
  now?: Date;
}

/** The protocol's name in Linkr: "ACRONYM — Title", or whichever exists. */
function projectName(protocol: StudyProtocol, t: (key: string) => string): string {
  const { acronym, title } = protocol.generalInfo;
  if (acronym && title) return `${acronym} — ${title}`;
  return acronym || title || protocol.name || t("sd.export.untitled");
}

/** Every file of the Linkr project, by path. */
export function linkrProjectFiles(
  source: StudyProtocol,
  t: (key: string) => string,
  options: LinkrProjectOptions = {},
): Record<string, string> {
  const now = (options.now ?? new Date()).toISOString();
  const locale = options.locale ?? "fr";
  // Its free texts in that language (`protocol-texts.ts`); its name and description in each of Linkr's.
  const protocol = protocolView(source, locale);
  const gi = protocol.generalInfo;
  const summaryOf = (p: StudyProtocol) => p.generalInfo.description?.trim() || stripMarkdown(p.objectives.primaryObjective || p.context.content || "").slice(0, 200);
  const perLanguage = (text: (p: StudyProtocol) => string): Record<string, string> => {
    const out: Record<string, string> = {};
    for (const l of ["en", "fr"] as const) {
      const v = text(protocolView(source, l));
      if (v) out[l] = v;
    }
    return out;
  };
  const files: Record<string, string> = {};
  const author = gi.authors.find((a) => a.firstName || a.lastName);
  const authorName = author ? [author.firstName, author.lastName].filter(Boolean).join(" ") : "";

  files[ENTITY_MANIFEST] = json({
    entityId: slugify(gi.acronym || gi.title || protocol.name || "protocol"),
    type: "project",
    name: perLanguage((p) => projectName(p, t)),
    description: perLanguage(summaryOf),
    shortDescription: perLanguage((p) => summaryOf(p).slice(0, 200)),
    config: {},
    status: gi.status ? LINKR_STATUS[gi.status] : "draft",
    // Linkr writes badges only when there are some.
    ...(protocol.badges?.length ? { badges: protocol.badges.map(({ id, label, color }) => ({ id, label, color })) } : {}),
    // README.md holds the page's language; Linkr assumes English unless told.
    ...(locale !== "en" ? { readmeLang: locale } : {}),
    ...withProvenanceLast({
      createdAt: protocol.createdAt || now,
      // Whoever created the protocol (the profile it was signed with), else its first author.
      ...(protocol.createdBy
        ? {
            createdBy: protocol.createdBy,
            ...(protocol.createdByDetails ? { createdByDetails: linkrAuthorDetails(protocol.createdByDetails) } : {}),
          }
        : {}),
      ...(!protocol.createdBy && authorName ? { createdBy: authorName } : {}),
      ...(!protocol.createdBy && author
        ? {
            createdByDetails: {
              firstName: author.firstName,
              lastName: author.lastName,
              ...(personAffiliation(author, "en") ? { affiliation: { en: personAffiliation(author, "en"), fr: personAffiliation(author, "fr") } } : {}),
              ...(author.profession ? { profession: bilingual(author.profession) } : {}),
              ...(author.orcid ? { orcid: author.orcid } : {}),
            },
          }
        : {}),
      lineageId: protocol.lineageId,
      parentLineageId: protocol.parentLineageId ?? null,
      ...(gi.version ? { version: gi.version } : {}),
    }),
    ...versionStamp("project"),
  });

  files["README.md"] = exportToMarkdown(protocol, t);

  const criteriaTree = convertCriteriaTree(protocol.criteria, protocol.schema);
  if (criteriaTree.children.length > 0) {
    const cohortName = gi.acronym || gi.title || t("sd.export.linkrCohortName");
    files[`cohorts/${slugify(cohortName)}.json`] = json({
      name: bilingual(cohortName),
      description: {},
      level: protocol.statisticalUnit || "patient",
      criteriaTree,
      customSql: null,
      schemaVersion: LINKR_COHORT_SCHEMA_VERSION,
      createdAt: protocol.createdAt || now,
    });
  }

  // The Scripts page's files, as the user left them (`scripts.ts`).
  const scripts = resolvedScripts(protocol)
    .map((s) => ({ path: s.name, sql: s.sql }))
    .filter((s) => s.sql.trim());
  if (scripts.length > 0) {
    for (const s of scripts) files[`scripts/${s.path}`] = s.sql;
    // Keyed by path and sorted, as Linkr writes it; ids are derived on import.
    files["scripts/_tree.json"] = json(
      scripts
        .map((s) => ({ path: s.path, type: "file", language: "sql", createdAt: "" }))
        .sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0)),
    );
  }

  files[".gitignore"] = LINKR_GITIGNORE;
  return files;
}

/** The protocol as a Linkr project ZIP, ready to import in Linkr. */
export async function exportToLinkrZip(
  protocol: StudyProtocol,
  t: (key: string) => string,
  options: LinkrProjectOptions = {},
): Promise<{ blob: Blob; filename: string }> {
  const zip = new JSZip();
  for (const [path, content] of Object.entries(linkrProjectFiles(protocol, t, options))) zip.file(path, content);
  const blob = await zip.generateAsync({ type: "blob" });
  const filename = `${slugify(projectName(protocol, t))}-${timestamp(options.now ?? new Date())}.zip`;
  return { blob, filename };
}
