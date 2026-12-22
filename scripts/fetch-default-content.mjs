#!/usr/bin/env node
/**
 * Installs Study Designer's default content from its repositories, as Linkr installs its own from
 * `linkr-public-content` (its `data:fetch`): the published Study Designer named in
 * `default-content.config.json` (`study-designers/demo-study-designer`, at a tag) lists, in its
 * `git-links.json`, the repositories it holds, each at a tag: protocol templates, cost reference
 * tables, protocols. Each is cloned (cached in `.cache/default-content/`), checked, and its files
 * copied into the app:
 *
 *   src/lib/study-designer/default-template/        the default template (lineage
 *     template.json, exports/<id>.docx, source.json   `study-designer-default`), as before
 *   src/lib/study-designer/default-content/
 *     content.json                                  the other templates, the cost reference
 *                                                   tables and the protocols, by kind, each
 *                                                   with its folder (one file: read as any JSON)
 *     protocol-templates/<folder>/exports/<id>.docx the templates' Word files
 *     protocols/<folder>/attachments/<file>         the protocols' attached files
 *     source.json                                   where each came from: URL, tag, commit
 *
 * The copy is committed, so that development and the tests need no network; `npm run build`
 * runs this first, so that a build ships the tags named.
 *
 *   npm run content:fetch              fetch the tags (or reuse their cache), update the copy
 *   npm run content:fetch -- --offline the cache, or the copy if it is those tags'; never the network
 *
 * A protocol template's link may carry `"preferred": true` (one at most): the template new
 * protocols start with, until the user chooses another (`preferred` in content.json).
 *
 * Overrides: SD_DEFAULT_CONTENT_URL, SD_DEFAULT_CONTENT_REF; SD_CONTENT_MIRROR=<prefix>=<folder>
 * reads every repository whose URL starts with <prefix> from <folder> instead (a tag not yet
 * published, tried locally). Fails loudly when a tag cannot be read and the copy in place is
 * another one's: a build never ships other content silently.
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const config = JSON.parse(readFileSync(join(root, "default-content.config.json"), "utf8"));
const url = process.env.SD_DEFAULT_CONTENT_URL || config.url;
const ref = process.env.SD_DEFAULT_CONTENT_REF || config.ref;
const offline = process.argv.includes("--offline");
const libDir = join(root, "src/lib/study-designer");
const contentDir = join(libDir, "default-content");
const templateDir = join(libDir, "default-template");
const sourceFile = join(contentDir, "source.json");
const cacheDir = join(root, ".cache/default-content");
const DEFAULT_LINEAGE = "study-designer-default";

/** The entity type each link may have, and where its files go. */
const TYPES = {
  "protocol-template": { folder: "protocol-templates", file: "template.json" },
  "cost-reference": { folder: "cost-references", file: "cost-table.json" },
  "study-protocol": { folder: "protocols", file: "protocol.json" },
};

const log = (msg) => console.log(`[default-content] ${msg}`);
function fail(msg) {
  console.error(`[default-content] ${msg}`);
  process.exit(1);
}
const SAFE = /^[A-Za-z0-9._-]+$/;

/** The address to clone: a mirror's folder for a URL under its prefix. */
function cloneUrl(address) {
  const mirror = process.env.SD_CONTENT_MIRROR;
  if (!mirror) return address;
  const at = mirror.indexOf("=");
  const prefix = mirror.slice(0, at);
  const folder = mirror.slice(at + 1);
  return address.startsWith(prefix) ? join(folder, address.slice(prefix.length).replace(/\.git$/, "")) : address;
}

/** A clone of `address` at `tag` in `dir`: reused, else cloned (a tag does not move). Whether it is there. */
function clone(address, tag, dir) {
  if (existsSync(join(dir, "entity.json"))) return true;
  if (offline) return false;
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dirname(dir), { recursive: true });
  try {
    // `--`: the address and folder are never read as options.
    execFileSync("git", ["clone", "--quiet", "--depth", "1", "--branch", tag, "--", cloneUrl(address), dir], { stdio: ["ignore", "ignore", "pipe"] });
    return true;
  } catch (err) {
    log(`could not clone ${address} at ${tag}: ${String(err.stderr || err.message).trim()}`);
    rmSync(dir, { recursive: true, force: true });
    return false;
  }
}

const readJson = (path) => JSON.parse(readFileSync(path, "utf8"));
function commitOf(dir) {
  try {
    return execFileSync("git", ["-C", dir, "rev-parse", "HEAD"], { encoding: "utf8" }).trim();
  } catch {
    return "";
  }
}

/** The copy in place is these tags'. */
function copyIsCurrent() {
  if (!existsSync(sourceFile)) return false;
  try {
    const source = readJson(sourceFile);
    return source.url === url && source.ref === ref;
  } catch {
    return false;
  }
}

/** Writes `bytes` at `path` unless it holds them already. Whether it changed. */
function put(path, bytes) {
  if (existsSync(path) && readFileSync(path).equals(Buffer.from(bytes))) return false;
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, bytes);
  return true;
}

/** The Word files a template's exports name, from its repository (`exports/<id>.docx`); one missing fails. */
function docxOf(dir, template, label) {
  const files = {};
  for (const e of Array.isArray(template.exports) ? template.exports : []) {
    if (e?.format !== "docx" || typeof e.id !== "string" || !/^[A-Za-z0-9_-]+$/.test(e.id)) continue;
    const path = join(dir, "exports", `${e.id}.docx`);
    if (!existsSync(path)) fail(`${label}: the Word export "${e.id}" has no exports/${e.id}.docx.`);
    files[`exports/${e.id}.docx`] = readFileSync(path);
  }
  return files;
}

/** A link's repository read: its entity checked, the files to copy (path → bytes). */
function readLink(link, dir) {
  const label = `${link.url} at ${link.ref}`;
  const spec = TYPES[link.type];
  const entity = readJson(join(dir, "entity.json"));
  if (entity.type !== link.type) fail(`${label} is not a ${link.type} (entity.json type "${entity.type}").`);
  const main = join(dir, spec.file);
  if (!existsSync(main)) fail(`${label} has no ${spec.file}.`);
  const files = { [spec.file]: readFileSync(main) };
  let lineageId = entity.lineageId;
  if (link.type === "protocol-template") {
    const file = readJson(main);
    const template = file.template ?? file;
    if (!Array.isArray(template.groups) || !template.groups.length || !Array.isArray(template.sections) || !template.sections.length) fail(`${label}: template.json has no groups or pages.`);
    lineageId = template.lineageId ?? lineageId;
    // Written as the app reads it, one way, so that the copy compares equal from one run to the next.
    files[spec.file] = Buffer.from(JSON.stringify(file, null, 2) + "\n");
    Object.assign(files, docxOf(dir, template, label));
  }
  if (link.type === "study-protocol" && existsSync(join(dir, "attachments"))) {
    for (const name of readdirSync(join(dir, "attachments"))) if (SAFE.test(name)) files[`attachments/${name}`] = readFileSync(join(dir, "attachments", name));
  }
  return { files, lineageId, version: entity.version, commit: commitOf(dir) };
}

/** Replaces a folder's files by `files`, the others removed. Whether anything changed. */
function writeFolder(dir, files) {
  let changed = false;
  const wanted = new Set(Object.keys(files));
  const walk = (sub) => {
    const here = join(dir, sub);
    if (!existsSync(here)) return;
    for (const entry of readdirSync(here, { withFileTypes: true })) {
      const rel = sub ? `${sub}/${entry.name}` : entry.name;
      if (entry.isDirectory()) walk(rel);
      else if (!wanted.has(rel) && rel !== "source.json") {
        rmSync(join(dir, rel));
        changed = true;
      }
    }
  };
  walk("");
  for (const [rel, bytes] of Object.entries(files)) if (put(join(dir, rel), bytes)) changed = true;
  return changed;
}

function install() {
  const designerDir = join(cacheDir, "study-designer", ref.replace(/[^A-Za-z0-9._-]/g, "_"));
  if (!clone(url, ref, designerDir)) return false;
  const entity = readJson(join(designerDir, "entity.json"));
  if (entity.type !== "study-designer") fail(`${url} at ${ref} is not a Study Designer (entity.json type "${entity.type}").`);
  const { links = [] } = readJson(join(designerDir, "git-links.json"));
  const read = [];
  for (const raw of links) {
    const link = { type: raw.type, folder: raw.folder, url: raw.url, ref: raw.ref ?? raw.branch, preferred: raw.preferred === true && raw.type === "protocol-template" };
    if (!TYPES[link.type]) fail(`${url}: a link of an unknown type "${link.type}".`);
    // A link is cloned from an https address only (a mirror may still serve it from a folder).
    if (!SAFE.test(link.folder ?? "") || !SAFE.test(link.ref ?? "") || typeof link.url !== "string" || !/^https:\/\/[^\s]+$/i.test(link.url)) fail(`${url}: a link without a safe folder, tag or https URL (${JSON.stringify(raw)}).`);
    const dir = join(cacheDir, "links", link.type, `${link.folder}@${link.ref}`);
    if (!clone(link.url, link.ref, dir)) return false;
    read.push({ link, ...readLink(link, dir) });
  }
  const defaults = read.filter((r) => r.link.type === "protocol-template" && r.lineageId === DEFAULT_LINEAGE);
  if (defaults.length !== 1) fail(`${url} at ${ref} must hold the default template (lineage ${DEFAULT_LINEAGE}) once.`);
  if (read.filter((r) => r.link.preferred).length > 1) fail(`${url} at ${ref}: more than one template marked "preferred".`);

  let changed = false;
  // The default template, where the app reads it.
  const def = defaults[0];
  if (writeFolder(templateDir, def.files)) changed = true;
  const templateSource = JSON.stringify({ url: def.link.url, ref: def.link.ref, ...(def.commit ? { commit: def.commit } : {}), version: def.version }, null, 2) + "\n";
  if (put(join(templateDir, "source.json"), templateSource)) changed = true;
  // The rest, by kind: their JSON in one file, their other files in their folders.
  const files = {};
  const content = { templates: [], costTables: [], protocols: [] };
  const KEY = { "protocol-template": "templates", "cost-reference": "costTables", "study-protocol": "protocols" };
  for (const r of read) {
    if (r === def) continue;
    for (const [rel, bytes] of Object.entries(r.files)) {
      if (rel === TYPES[r.link.type].file) content[KEY[r.link.type]].push({ folder: r.link.folder, ...(r.link.preferred ? { preferred: true } : {}), file: JSON.parse(bytes.toString("utf8")) });
      else files[`${TYPES[r.link.type].folder}/${r.link.folder}/${rel}`] = bytes;
    }
  }
  files["content.json"] = Buffer.from(JSON.stringify(content, null, 2) + "\n");
  if (writeFolder(contentDir, files)) changed = true;
  const source = {
    url,
    ref,
    ...(commitOf(designerDir) ? { commit: commitOf(designerDir) } : {}),
    version: entity.version,
    links: read.map((r) => ({ type: r.link.type, folder: r.link.folder, url: r.link.url, ref: r.link.ref, ...(r.commit ? { commit: r.commit } : {}), version: r.version })),
  };
  if (put(sourceFile, JSON.stringify(source, null, 2) + "\n")) changed = true;
  log(`${url.replace(/\.git$/, "").split("/").pop()} ${ref}: ${read.length} repositories${changed ? ", copy updated" : ", copy up to date"}.`);
  return true;
}

if (!install()) {
  if (copyIsCurrent()) log(`${offline ? "offline" : "network unavailable"}: the copy in place is ${ref}'s; kept.`);
  else fail(`${ref} could not be read ${offline ? "offline (no cache)" : "from " + url}, and the copy in place is another one's. Check the network, or the tag in default-content.config.json.`);
}
// Emptied by git: the folder the app reads its content from exists even with nothing in it.
mkdirSync(contentDir, { recursive: true });
