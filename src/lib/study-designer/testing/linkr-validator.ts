/*
 * Test support: the checks Linkr runs on an imported tree, for the two kinds
 * Study Designer exports. Used by the unit tests only, never by the app.
 *
 * Condensed from Linkr's format package (packages/linkr-format, Apache-2.0,
 * Copyright 2021-2026 The Linkr contributors), Linkr 2.4.7:
 *   - validateSchemaPreset, checkRelation, checkMappingV2, checkInstanceFields,
 *     checkLegacyLayout, checkMinAppVersion: src/validate/entities.ts
 *   - validateProjectFile: src/validate/project.ts
 *   - validateCohort: src/validate/records.ts
 *   - validateFileTree: src/validate/file-tree.ts
 *   - checkLocalized, checkString, checkEnum: src/check.ts
 * Messages are shortened; the conditions and codes are Linkr's.
 */
import { canonicalSchemaMapping } from "../linkr-format";

export interface Issue {
  severity: "error" | "warning";
  path: string;
  pointer: string;
  code: string;
}

type Files = Record<string, string>;
type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => !!v && typeof v === "object" && !Array.isArray(v);
const VERSION_PATTERN = /^v?\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.+-]*)?$/i;
const COLUMN_REF = /^[A-Za-z_]\w*\.[A-Za-z_]\w*$/;

class Bag {
  readonly issues: Issue[] = [];
  error(path: string, pointer: string, code: string) { this.issues.push({ severity: "error", path, pointer, code }); }
  warn(path: string, pointer: string, code: string) { this.issues.push({ severity: "warning", path, pointer, code }); }
}

function readJson(files: Files, path: string): { ok: true; value: unknown } | { ok: false; error: string } {
  const raw = files[path];
  if (raw == null) return { ok: false, error: "missing" };
  try {
    return { ok: true, value: JSON.parse(raw) };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

function checkString(bag: Bag, path: string, pointer: string, value: unknown, required = false): boolean {
  if (value == null) {
    if (required) bag.error(path, pointer, "missing-field");
    return false;
  }
  if (typeof value !== "string") { bag.error(path, pointer, "wrong-type"); return false; }
  if (required && !value.trim()) { bag.error(path, pointer, "empty-value"); return false; }
  return true;
}

function checkLocalized(bag: Bag, path: string, pointer: string, value: unknown, required = false): void {
  if (value == null) { if (required) bag.error(path, pointer, "missing-field"); return; }
  if (typeof value === "string") {
    if (required && !value.trim()) { bag.error(path, pointer, "empty-value"); return; }
    bag.warn(path, pointer, "legacy-format");
    return;
  }
  if (!isObj(value)) { bag.error(path, pointer, "wrong-type"); return; }
  const entries = Object.entries(value);
  if (entries.some(([, v]) => typeof v !== "string")) { bag.error(path, pointer, "wrong-type"); return; }
  if (required && !entries.some(([, v]) => (v as string).trim())) bag.error(path, pointer, "empty-value");
}

function manifestPath(files: Files, legacyName: string): string {
  return files["entity.json"] != null ? "entity.json" : legacyName;
}

function checkManifestLayout(files: Files, legacyName: string, bag: Bag): void {
  if (files["entity.json"] == null && files[legacyName] != null) { bag.warn(legacyName, "", "legacy-format"); return; }
  const parsed = readJson(files, "entity.json");
  if (!parsed.ok || !isObj(parsed.value)) return;
  if (parsed.value.type == null) bag.warn("entity.json", "/type", "legacy-format");
  if (Array.isArray(parsed.value.badges) && parsed.value.badges.length === 0) bag.warn("entity.json", "/badges", "non-canonical");
  if ("minAppVersion" in parsed.value) {
    const min = parsed.value.minAppVersion;
    if (typeof min !== "string" || !VERSION_PATTERN.test(min.trim())) bag.error("entity.json", "/minAppVersion", "wrong-type");
  }
}

function checkInstanceFields(bag: Bag, path: string, record: Obj): void {
  for (const field of ["uid", "ownerId", "workspaceId", "projectUid", "updatedAt"]) {
    if (record[field] != null) bag.warn(path, `/${field}`, "legacy-format");
  }
}

function checkRelation(bag: Bag, path: string, rel: unknown, pointer: string): void {
  if (!isObj(rel)) { bag.error(path, pointer, "wrong-type"); return; }
  const hasSql = typeof rel.customSql === "string" && rel.customSql.trim() !== "";
  if (rel.from != null || !hasSql) {
    if (!isObj(rel.from)) {
      if (!("genderValues" in rel)) bag.error(path, `${pointer}/from`, "missing-field");
    } else {
      checkString(bag, path, `${pointer}/from/table`, rel.from.table, true);
      checkString(bag, path, `${pointer}/from/alias`, rel.from.alias, true);
    }
  }
  if (rel.joins != null) {
    if (!Array.isArray(rel.joins)) bag.error(path, `${pointer}/joins`, "wrong-type");
    else rel.joins.forEach((j, i) => {
      const jp = `${pointer}/joins/${i}`;
      if (!isObj(j)) { bag.error(path, jp, "wrong-type"); return; }
      if (j.type !== "left" && j.type !== "inner") bag.error(path, `${jp}/type`, "wrong-type");
      checkString(bag, path, `${jp}/table`, j.table, true);
      checkString(bag, path, `${jp}/alias`, j.alias, true);
      const pairsOk = Array.isArray(j.on) && j.on.every((pair) =>
        Array.isArray(pair) && pair.length === 2 && pair.every((side) => typeof side === "string" && COLUMN_REF.test(side)));
      if (!pairsOk) bag.error(path, `${jp}/on`, "wrong-type");
    });
  }
  if (rel.fields != null) {
    if (!isObj(rel.fields)) bag.error(path, `${pointer}/fields`, "wrong-type");
    else for (const [name, f] of Object.entries(rel.fields)) {
      const ok = typeof f === "string" ? COLUMN_REF.test(f) : isObj(f) && (typeof f.expr === "string" || "value" in f);
      if (!ok) bag.error(path, `${pointer}/fields/${name}`, "wrong-type");
    }
  }
}

function checkMappingV2(bag: Bag, path: string, mapping: Obj): void {
  for (const key of ["patient", "visit", "visitDetail", "note"]) {
    if (mapping[key] != null) checkRelation(bag, path, mapping[key], `/${key}`);
  }
  const eventLabels = new Set<string>();
  for (const key of ["concepts", "events", "drugs"]) {
    const list = mapping[key];
    if (list == null) continue;
    if (!Array.isArray(list)) { bag.error(path, `/${key}`, "wrong-type"); continue; }
    const seen = key === "concepts" ? new Set<string>() : eventLabels;
    list.forEach((rel, i) => {
      const pointer = `/${key}/${i}`;
      checkRelation(bag, path, rel, pointer);
      if (!isObj(rel)) return;
      const idField = key === "concepts" ? "key" : "label";
      if (checkString(bag, path, `${pointer}/${idField}`, rel[idField], true)) {
        const id = rel[idField] as string;
        if (seen.has(id)) bag.error(path, `${pointer}/${idField}`, "duplicate-key");
        seen.add(id);
      }
      if (key === "drugs" && rel.drugKind !== "administration" && rel.drugKind !== "prescription") {
        bag.error(path, `${pointer}/drugKind`, "wrong-type");
      }
    });
  }
}

/** Linkr's checks on a schema preset tree. */
export function validateSchemaPresetTree(files: Files): Issue[] {
  const bag = new Bag();
  checkManifestLayout(files, "preset.json", bag);
  const path = manifestPath(files, "preset.json");
  const parsed = readJson(files, path);
  if (!parsed.ok) { bag.error(path, "", parsed.error === "missing" ? "missing-file" : "invalid-json"); return bag.issues; }
  const preset = parsed.value;
  if (!isObj(preset)) { bag.error(path, "", "wrong-type"); return bag.issues; }
  if (preset.entityId == null && preset.presetId == null) bag.error(path, "/entityId", "missing-field");
  else if (preset.entityId != null) checkString(bag, path, "/entityId", preset.entityId, true);
  else checkString(bag, path, "/presetId", preset.presetId, true);
  checkInstanceFields(bag, path, preset);

  const inFile = readJson(files, "mapping.json");
  const mappingPath = inFile.ok ? "mapping.json" : path;
  const mapping = inFile.ok ? inFile.value : preset.mapping;
  if (!isObj(mapping)) { bag.error(path, "/mapping", "missing-field"); return bag.issues; }
  if (!inFile.ok) bag.warn(path, "/mapping", "legacy-format");
  if (preset.presetId != null && preset.entityId != null) bag.warn(path, "/presetId", "legacy-format");
  if (JSON.stringify(mapping) !== JSON.stringify(canonicalSchemaMapping(mapping))) bag.warn(mappingPath, "", "legacy-format");
  if (mapping.ddl != null) bag.warn(mappingPath, "/ddl", "legacy-format");
  if (mapping.formatVersion === 2) { checkMappingV2(bag, mappingPath, mapping); return bag.issues; }
  bag.warn(mappingPath, "", "legacy-format");
  if (isObj(mapping.eventTables)) {
    for (const [name, event] of Object.entries(mapping.eventTables)) {
      if (!isObj(event)) { bag.error(mappingPath, `/eventTables/${name}`, "wrong-type"); continue; }
      for (const f of ["table", "conceptIdColumn", "dateColumn"]) checkString(bag, path, `/eventTables/${name}/${f}`, event[f], true);
    }
  }
  return bag.issues;
}

const COHORT_LEVELS = ["patient", "visit", "visit_detail", "event"];

function hasEnabledCriterion(node: unknown): boolean {
  if (!isObj(node) || node.enabled === false) return false;
  if (node.kind === "criterion") return true;
  return Array.isArray(node.children) && node.children.some(hasEnabledCriterion);
}

function validateFileTree(files: Files, bag: Bag, treePath: string, filePrefix: string): void {
  const ignored = /^(README(\.[a-z-]+)?\.md|LICENSE\.md|entity\.json|_[a-z-]+\.json|\.gitignore|\.gitattributes)$/;
  const present = Object.keys(files)
    .filter((p) => p.startsWith(filePrefix))
    .map((p) => p.slice(filePrefix.length))
    .filter((p) => p && !ignored.test(p));
  const parsed = readJson(files, treePath);
  if (!parsed.ok) {
    if (parsed.error !== "missing") bag.error(treePath, "", "invalid-json");
    else if (present.length > 0) bag.error(treePath, "", "missing-file");
    return;
  }
  if (!Array.isArray(parsed.value)) { bag.error(treePath, "", "wrong-type"); return; }
  const listed = new Set<string>();
  const folders = new Set<string>();
  parsed.value.forEach((entry, i) => {
    if (!isObj(entry)) { bag.error(treePath, `/${i}`, "wrong-type"); return; }
    if (!checkString(bag, treePath, `/${i}/path`, entry.path, true)) return;
    const p = entry.path as string;
    if (listed.has(p) || folders.has(p)) { bag.error(treePath, `/${i}/path`, "duplicate-key"); return; }
    if (entry.type === "folder") { folders.add(p); return; }
    listed.add(p);
    if (files[`${filePrefix}${p}`] == null) bag.error(treePath, `/${i}/path`, "missing-file");
  });
  const paths = parsed.value.filter((e) => isObj(e) && typeof e.path === "string").map((e) => (e as { path: string }).path);
  const sorted = [...paths].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  if (paths.some((p, i) => p !== sorted[i])) bag.warn(treePath, "", "unsorted-tree");
  for (const p of listed) {
    const parent = p.includes("/") ? p.slice(0, p.lastIndexOf("/")) : null;
    if (parent && !folders.has(parent)) bag.error(treePath, "", "orphan-record");
  }
  for (const p of present) if (!listed.has(p)) bag.warn(`${filePrefix}${p}`, "", "orphan-record");
}

/** Linkr's checks on a project tree (manifest, cohorts, scripts). */
export function validateProjectTree(files: Files): Issue[] {
  const bag = new Bag();
  checkManifestLayout(files, "project.json", bag);
  const path = manifestPath(files, "project.json");
  const parsed = readJson(files, path);
  if (!parsed.ok) {
    bag.error(path, "", parsed.error === "missing" ? "missing-file" : "invalid-json");
  } else if (!isObj(parsed.value)) {
    bag.error(path, "", "wrong-type");
  } else {
    const project = parsed.value;
    checkLocalized(bag, path, "/name", project.name, true);
    if (project.description != null) checkLocalized(bag, path, "/description", project.description);
    checkString(bag, path, "/projectId", project.projectId);
    if (project.appVersion == null) bag.warn(path, "/appVersion", "missing-field");
    else checkString(bag, path, "/appVersion", project.appVersion);
    if (project.uid != null) bag.warn(path, "/uid", "legacy-format");
    if (project.ownerId != null) bag.warn(path, "/ownerId", "legacy-format");
  }

  validateFileTree(files, bag, "scripts/_tree.json", "scripts/");

  for (const cohortPath of Object.keys(files).filter((p) => /^cohorts\/[^/_][^/]*\.json$/.test(p)).sort()) {
    const c = readJson(files, cohortPath);
    if (!c.ok) { bag.error(cohortPath, "", "invalid-json"); continue; }
    const cohort = c.value;
    if (!isObj(cohort)) { bag.error(cohortPath, "", "wrong-type"); continue; }
    checkLocalized(bag, cohortPath, "/name", cohort.name, true);
    checkLocalized(bag, cohortPath, "/description", cohort.description);
    if (cohort.level != null && (typeof cohort.level !== "string" || !COHORT_LEVELS.includes(cohort.level))) {
      bag.error(cohortPath, "/level", "wrong-type");
    }
    const tree = cohort.criteriaTree;
    const hasSql = typeof cohort.customSql === "string" && cohort.customSql.trim().length > 0;
    if (!hasEnabledCriterion(tree) && !hasSql) bag.warn(cohortPath, "", "empty-value");
    if (tree != null && !isObj(tree)) bag.error(cohortPath, "/criteriaTree", "wrong-type");
    else if (isObj(tree) && tree.children != null && !Array.isArray(tree.children)) bag.error(cohortPath, "/criteriaTree/children", "wrong-type");
  }
  return bag.issues;
}
