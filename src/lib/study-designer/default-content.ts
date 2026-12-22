import { readCostEntry, type LibraryCostTable } from "./cost-references";
import { parseProtocolTemplate } from "./protocol-template";
import type { LibraryTemplate } from "./protocol-template-library";
import CONTENT_FILE from "./default-content/content.json" with { type: "json" };

/**
 * The content Study Designer installs by default, besides its default template: the repositories
 * its published Study Designer lists (`study-designers/demo-study-designer`, `git-links.json`),
 * copied into `default-content/` by `scripts/fetch-default-content.mjs` when the app is built, as
 * Linkr bakes its demo workspace. Installed, not built in: a browser that holds none of a kind
 * (never stored, or reset) has these, which change and go as any other once stored.
 *
 *   content.json                                  the templates, cost tables and protocols; a
 *                                                 template marked `preferred` is the one new
 *                                                 protocols start with (its link's mark)
 *   protocol-templates/<folder>/exports/<id>.docx the templates' Word files (`default-template-files.ts`)
 */

/** The content's JSON, by kind, each with its repository's folder (`content.json`). */
interface ContentFile {
  templates: { folder: string; preferred?: boolean; file: { template?: unknown } }[];
  costTables: { folder: string; file: unknown }[];
  protocols: { folder: string; file: unknown }[];
}
const CONTENT = CONTENT_FILE as unknown as ContentFile;

/** The templates installed by default (the default template aside), as their repositories have them, the one the content prefers marked. */
export function defaultLibraryTemplates(): LibraryTemplate[] {
  return templatesOf(CONTENT);
}

/** `defaultLibraryTemplates` of a content file (exported for its test). */
export function templatesOf(content: Pick<ContentFile, "templates">): LibraryTemplate[] {
  let marked = false;
  return content.templates.flatMap(({ file, preferred }) => {
    const template = parseProtocolTemplate(file?.template ?? file);
    if (!template) return [];
    const mark = preferred === true && !marked;
    marked ||= mark;
    return [mark ? { template, preferred: true as const } : { template }];
  });
}

/** The cost reference tables installed by default. */
export function defaultCostTables(): LibraryCostTable[] {
  return CONTENT.costTables.flatMap(({ file }) => {
    const entry = readCostEntry(structuredClone(file));
    return entry ? [entry] : [];
  });
}

/** The protocols installed by default, as their repositories write them (`{ version, projects }`). */
export function defaultProtocolFiles(): string[] {
  return CONTENT.protocols.map(({ file }) => JSON.stringify(file));
}

/** A protocol installed by default, by its repository's folder (`demo-impact`), as its file has it. */
export function defaultProtocolFile(folder: string): unknown {
  return CONTENT.protocols.find((p) => p.folder === folder)?.file;
}
