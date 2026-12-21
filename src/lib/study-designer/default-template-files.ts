import { DEFAULT_TEMPLATE } from "./protocol-template";
import { defaultLibraryTemplates } from "./default-content";
import type { DocxTemplate } from "./template-library";

/**
 * The Word files of the templates installed by default (the default template's, and those of
 * `default-content.ts`), as their repositories have them (`exports/<id>.docx`, copied by
 * `scripts/fetch-default-content.mjs`), shipped with the app as files of its own. Installed in
 * this browser's store of Word files as the template is in the library: once, and again when
 * one is missing (a store emptied), so every screen reads them where it reads the others.
 */
const FILES = import.meta.glob("./default-template/exports/*.docx", { query: "?url", import: "default", eager: true }) as Record<string, string>;

/** The other templates' Word files (`default-content/protocol-templates/<folder>/exports/`). */
const CONTENT_FILES = import.meta.glob("./default-content/protocol-templates/*/exports/*.docx", { query: "?url", import: "default", eager: true }) as Record<string, string>;

/** The address of the default template's Word file for that export, if it ships one. */
export function defaultExportFileUrl(id: string): string | undefined {
  return FILES[`./default-template/exports/${id}.docx`];
}

/** The address of a Word file of another template installed by default, by export id. */
export function defaultContentFileUrl(id: string): string | undefined {
  const key = Object.keys(CONTENT_FILES).find((k) => k.endsWith(`/exports/${id}.docx`));
  return key ? CONTENT_FILES[key] : undefined;
}

/** The Word files of the templates installed by default that `stored` lacks, read from the app's files; one unread is left out. */
export async function missingDefaultFiles(stored: readonly Pick<DocxTemplate, "id">[], fetchFn: (url: string) => Promise<Response> = (u) => fetch(u)): Promise<DocxTemplate[]> {
  const have = new Set(stored.map((f) => f.id));
  const out: DocxTemplate[] = [];
  for (const e of [DEFAULT_TEMPLATE, ...defaultLibraryTemplates().map((x) => x.template)].flatMap((t) => t.exports ?? [])) {
    const url = e.format === "docx" && !have.has(e.id) ? (defaultExportFileUrl(e.id) ?? defaultContentFileUrl(e.id)) : undefined;
    if (!url) continue;
    try {
      const res = await fetchFn(url);
      if (!res.ok) continue;
      const data = await res.arrayBuffer();
      const at = DEFAULT_TEMPLATE.updatedAt ?? new Date(0).toISOString();
      out.push({ id: e.id, lineageId: e.id, name: e.name.fr || e.name.en || e.id, description: "", fileName: e.fileName ?? `${e.id}.docx`, size: data.byteLength, createdAt: at, updatedAt: at, data });
    } catch {
      // Offline, or the file gone from this build: the export shows its file as missing.
    }
  }
  return out;
}
