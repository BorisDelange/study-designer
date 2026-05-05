import JSZip from "jszip";
import type {
  StudyProtocol,
  CriteriaGroupNode,
  CriteriaTreeNode,
  CriterionNode,
  ConceptCriteriaConfig,
  CareSiteCriteriaConfig,
} from "./types";
import { exportToMarkdown } from "./export-markdown";
import { buildCohortSql, buildFilteredViewsSql, buildWideSql, type SqlMeta } from "./sql-builder";

// ── Helpers ──

function stripMarkdown(text: string): string {
  return text
    .replace(/[#*_~`>]/g, "")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/\n+/g, " ")
    .trim();
}

function timestamp(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}_${pad(d.getHours())}-${pad(d.getMinutes())}-${pad(d.getSeconds())}`;
}

function slugify(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "") || "project";
}

// ── Criteria tree conversion ──

/** Map Study Designer valueOperator to linkr-v2 ValueFilter operator */
function mapValueOperator(op: string): ">" | ">=" | "=" | "<=" | "<" | "between" {
  const map: Record<string, ">" | ">=" | "=" | "<=" | "<" | "between"> = {
    gt: ">", gte: ">=", eq: "=", lt: "<", lte: "<=", between: "between",
  };
  return map[op] || "=";
}

/**
 * Convert a Study Designer criteria tree node to linkr-v2 format.
 * - Converts `concept` config (string IDs → numbers, valueOperator → valueFilters)
 * - Converts `care_site` config (items[] → values[])
 * - All other types (age, sex, death, period, duration, text) are compatible as-is
 */
function convertNode(node: CriteriaTreeNode): CriteriaTreeNode {
  if (node.kind === "group") {
    return { ...node, children: node.children.map(convertNode) };
  }

  // Convert concept criteria
  if (node.type === "concept") {
    const src = node.config as ConceptCriteriaConfig;
    const conceptIds = src.conceptIds.map((id) => Number(id));
    const conceptNames: Record<number, string> = {};
    for (const [k, v] of Object.entries(src.conceptNames)) {
      conceptNames[Number(k)] = v;
    }

    const valueFilters: { operator: string; value: number; value2?: number }[] = [];
    if (src.valueOperator && src.valueOperator !== "") {
      const filter: { operator: string; value: number; value2?: number } = {
        operator: mapValueOperator(src.valueOperator),
        value: src.valueMin ?? 0,
      };
      if (src.valueOperator === "between" && src.valueMax != null) {
        filter.value2 = src.valueMax;
      }
      valueFilters.push(filter);
    }

    const config: Record<string, unknown> = {
      eventTableLabel: src.eventTableLabel,
      conceptIds,
      conceptNames,
    };
    if (valueFilters.length > 0) config.valueFilters = valueFilters;
    if (src.minOccurrences && src.minOccurrences > 1) {
      config.occurrenceCount = { operator: ">=", count: src.minOccurrences };
    }

    return { ...node, config } as CriterionNode;
  }

  // Convert care_site criteria (items[] → values[])
  if (node.type === "care_site") {
    const src = node.config as CareSiteCriteriaConfig;
    return {
      ...node,
      config: {
        careSiteLevel: src.careSiteLevel,
        values: src.items.map((item) => item.label || item.id),
      },
    } as CriterionNode;
  }

  // age, sex, death, period, duration, text — compatible as-is
  return node;
}

function convertCriteriaTree(tree: CriteriaGroupNode): CriteriaGroupNode {
  const converted = convertNode(tree);
  if (!converted || converted.kind !== "group") {
    return { kind: "group", id: crypto.randomUUID(), operator: "AND", children: [], exclude: false, enabled: true };
  }
  return converted;
}

// ── Main export ──

export async function exportToLinkrZip(
  protocol: StudyProtocol,
  t: (key: string) => string,
): Promise<{ blob: Blob; filename: string }> {
  const zip = new JSZip();
  const now = new Date().toISOString();
  const projectUid = crypto.randomUUID();

  // ── project.json ──
  const { generalInfo: gi } = protocol;
  const projectName = gi.acronym
    ? `${gi.acronym} — ${gi.title}`
    : gi.title || t("sd.export.untitled");

  const shortDesc = protocol.objectives.primaryObjective
    ? stripMarkdown(protocol.objectives.primaryObjective).slice(0, 200)
    : protocol.context.content
      ? stripMarkdown(protocol.context.content).slice(0, 200)
      : "";

  const project = {
    uid: projectUid,
    name: { en: projectName, fr: projectName },
    description: { en: shortDesc, fr: shortDesc },
    shortDescription: {},
    config: {},
    ownerId: 1,
    status: "active",
    createdAt: protocol.createdAt || now,
    updatedAt: now,
    appVersion: "2.0.0",
  };

  zip.file("project.json", JSON.stringify(project, null, 2));

  // ── README.md ──
  const readme = exportToMarkdown(protocol, t);
  zip.file("README.md", readme);

  // ── _cohorts/cohort.json ──
  const level = protocol.statisticalUnit || "patient";

  const criteriaTree = convertCriteriaTree(protocol.criteria);

  if (criteriaTree.children.length > 0) {
    const cohort = {
      id: crypto.randomUUID(),
      projectUid,
      name: "Study cohort",
      description: "",
      level,
      criteriaTree,
      schemaVersion: 4,
      createdAt: now,
      updatedAt: now,
    };
    zip.file("_cohorts/cohort.json", JSON.stringify(cohort, null, 2));
  }

  // ── SQL scripts (IDE files) ──
  const meta: SqlMeta = { acronym: gi.acronym, title: gi.title, version: gi.version };
  const scripts = [
    { filename: "0_cohort.sql", sql: buildCohortSql(protocol.criteria, protocol.schema, protocol.statisticalUnit, meta) },
    { filename: "1_filtered_views.sql", sql: buildFilteredViewsSql(protocol.conceptSets, protocol.schema, protocol.statisticalUnit, meta) },
    { filename: "2_wide_format.sql", sql: buildWideSql(protocol.variables, protocol.schema, protocol.statisticalUnit, protocol.anchors, meta, protocol.conceptSets) },
  ].filter((s) => s.sql.trim());

  if (scripts.length > 0) {
    const today = now.slice(0, 10);
    const ideTree: Record<string, unknown>[] = [];

    for (const s of scripts) {
      const fileId = `file-${crypto.randomUUID().slice(0, 8)}`;
      ideTree.push({
        id: fileId,
        projectUid,
        name: s.filename,
        type: "file",
        parentId: null,
        language: "sql",
        createdAt: today,
      });
      zip.file(s.filename, s.sql);
    }

    zip.file("_ide_tree.json", JSON.stringify(ideTree, null, 2));
  }

  // ── .gitignore ──
  zip.file(".gitignore", "_data/\n.cache/\n");

  // ── Generate ZIP ──
  const blob = await zip.generateAsync({ type: "blob" });
  const filename = `${slugify(projectName)}-${timestamp()}.zip`;

  return { blob, filename };
}
