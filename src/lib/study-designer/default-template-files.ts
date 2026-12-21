import { DEFAULT_TEMPLATE } from "./protocol-template";
import type { DocxTemplate } from "./template-library";

/**
 * The default template's Word files, as its repository has them (`exports/<id>.docx`, copied by
 * `scripts/fetch-default-template.mjs`), shipped with the app as files of its own. Installed in
 * this browser's store of Word files as the template is in the library: once, and again when
 * one is missing (a store emptied), so every screen reads them where it reads the others.
 */
const FILES = import.meta.glob("./default-template/exports/*.docx", { query: "?url", import: "default", eager: true }) as Record<string, string>;

/** The address of the default template's Word file for that export, if it ships one. */
export function defaultExportFileUrl(id: string): string | undefined {
  return FILES[`./default-template/exports/${id}.docx`];
}

/** The default template's Word files `stored` lacks, read from the app's files; one unread is left out. */
export async function missingDefaultFiles(stored: readonly Pick<DocxTemplate, "id">[], fetchFn: (url: string) => Promise<Response> = (u) => fetch(u)): Promise<DocxTemplate[]> {
  const have = new Set(stored.map((f) => f.id));
  const out: DocxTemplate[] = [];
  for (const e of DEFAULT_TEMPLATE.exports ?? []) {
    const url = e.format === "docx" && !have.has(e.id) ? defaultExportFileUrl(e.id) : undefined;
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
