#!/usr/bin/env node
/**
 * Installs the default protocol template from its repository, as Linkr installs its default
 * content from `linkr-public-content` (its `data:fetch`): the tag named in
 * `default-template.config.json` is cloned (cached in `.cache/default-template/<ref>`), checked,
 * and its `template.json` copied to `src/lib/study-designer/default-template/`, with its Word
 * exports' files (`exports/<id>.docx`, which the app ships and installs in the browser) and the
 * source it came from (`source.json`). The copy is committed, so that development and the tests
 * need no network; `npm run build` runs this first, so that a build ships the tag named.
 *
 *   npm run template:fetch              fetch the tag (or reuse its cache), update the copy
 *   npm run template:fetch -- --offline the cache, or the copy if it is that tag's; never the network
 *
 * Overrides: SD_DEFAULT_TEMPLATE_URL, SD_DEFAULT_TEMPLATE_REF. Fails loudly when the tag cannot
 * be read and the copy in place is another tag's: a build never ships another template silently.
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const config = JSON.parse(readFileSync(join(root, "default-template.config.json"), "utf8"));
const url = process.env.SD_DEFAULT_TEMPLATE_URL || config.url;
const ref = process.env.SD_DEFAULT_TEMPLATE_REF || config.ref;
const offline = process.argv.includes("--offline");
const target = join(root, "src/lib/study-designer/default-template");
const sourceFile = join(target, "source.json");
const cache = join(root, ".cache/default-template", ref.replace(/[^A-Za-z0-9._-]/g, "_"));

const log = (msg) => console.log(`[default-template] ${msg}`);
function fail(msg) {
  console.error(`[default-template] ${msg}`);
  process.exit(1);
}

/** The copy in place is the tag asked for. */
function copyIsCurrent() {
  if (!existsSync(sourceFile)) return false;
  try {
    const source = JSON.parse(readFileSync(sourceFile, "utf8"));
    return source.url === url && source.ref === ref;
  } catch {
    return false;
  }
}

/** A clone of the tag, in the cache: reused, else cloned (a tag does not move). */
function clone() {
  if (existsSync(join(cache, "template.json"))) return true;
  if (offline) return false;
  rmSync(cache, { recursive: true, force: true });
  mkdirSync(dirname(cache), { recursive: true });
  try {
    execFileSync("git", ["clone", "--quiet", "--depth", "1", "--branch", ref, url, cache], { stdio: ["ignore", "ignore", "pipe"] });
    return true;
  } catch (err) {
    log(`could not clone ${url} at ${ref}: ${String(err.stderr || err.message).trim()}`);
    rmSync(cache, { recursive: true, force: true });
    return false;
  }
}

/** The repository's files, checked: a protocol template entity, with groups and pages. */
function read() {
  const entity = JSON.parse(readFileSync(join(cache, "entity.json"), "utf8"));
  if (entity.type !== "protocol-template") fail(`${url} at ${ref} is not a protocol template (entity.json type "${entity.type}").`);
  const file = JSON.parse(readFileSync(join(cache, "template.json"), "utf8"));
  const template = file.template ?? file;
  if (!Array.isArray(template.groups) || !template.groups.length || !Array.isArray(template.sections) || !template.sections.length) {
    fail(`${url} at ${ref}: template.json has no groups or pages.`);
  }
  let commit = "";
  try {
    commit = execFileSync("git", ["-C", cache, "rev-parse", "HEAD"], { encoding: "utf8" }).trim();
  } catch {
    /* a cache without its .git: the commit is not known */
  }
  // The Word exports' files, by export id (a safe id only); one the repository lacks fails.
  const docx = {};
  for (const e of Array.isArray(template.exports) ? template.exports : []) {
    if (e?.format !== "docx" || typeof e.id !== "string" || !/^[A-Za-z0-9_-]+$/.test(e.id)) continue;
    const path = join(cache, "exports", `${e.id}.docx`);
    if (!existsSync(path)) fail(`${url} at ${ref}: the Word export "${e.id}" has no exports/${e.id}.docx.`);
    docx[e.id] = readFileSync(path);
  }
  return { text: JSON.stringify(file, null, 2) + "\n", version: entity.version, commit, docx };
}

/** The Word files in place: those of the tag, and no other. Whether any changed. */
function writeDocx(docx) {
  const dir = join(target, "exports");
  mkdirSync(dir, { recursive: true });
  let changed = false;
  for (const name of readdirSync(dir)) {
    if (name.endsWith(".docx") && !(name.slice(0, -5) in docx)) {
      rmSync(join(dir, name));
      changed = true;
    }
  }
  for (const [id, bytes] of Object.entries(docx)) {
    const path = join(dir, `${id}.docx`);
    if (existsSync(path) && readFileSync(path).equals(bytes)) continue;
    writeFileSync(path, bytes);
    changed = true;
  }
  return changed;
}

if (clone()) {
  const { text, version, commit, docx } = read();
  mkdirSync(target, { recursive: true });
  const file = join(target, "template.json");
  let changed = !existsSync(file) || readFileSync(file, "utf8") !== text;
  if (changed) writeFileSync(file, text);
  if (writeDocx(docx)) changed = true;
  const source = JSON.stringify({ url, ref, ...(commit ? { commit } : {}), version }, null, 2) + "\n";
  if (!existsSync(sourceFile) || readFileSync(sourceFile, "utf8") !== source) writeFileSync(sourceFile, source);
  log(`${ref} (version ${version})${changed ? ", copy updated" : ", copy up to date"}.`);
} else if (copyIsCurrent()) {
  log(`${offline ? "offline" : "network unavailable"}: the copy in place is ${ref}; kept.`);
} else {
  fail(`${ref} could not be read ${offline ? "offline (no cache)" : "from " + url}, and the copy in place is another one's. Check the network, or the tag in default-template.config.json.`);
}
