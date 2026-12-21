import { releaseEntityAttachments } from "@/lib/study-designer/archive-store";
import { heldAttachmentIds } from "@/lib/study-designer/entity-attachments";
import { libraryTemplateList, docxExportIds, type LibraryTemplate } from "@/lib/study-designer/protocol-template-library";
import { DEFAULT_TEMPLATE, type ProtocolTemplate } from "@/lib/study-designer/protocol-template";
import { defaultLibraryTemplates } from "@/lib/study-designer/default-content";
import { newTemplate } from "@/lib/study-designer/template-library";
import { wordFileStore } from "@/lib/study-designer/template-store";
import { protocolStore } from "@/lib/study-designer/storage/protocol-store";

/**
 * The Word files of the templates' exports, in this browser's IndexedDB (`template-store.ts`),
 * one record per export id. Thin: the screens' access to them.
 */

/** Every stored Word file, by export id. */
export async function loadExportFiles(): Promise<Map<string, ArrayBuffer>> {
  const records = await wordFileStore.list();
  return new Map(records.map((r) => [r.id, r.data]));
}

/** Stores Word files under their export ids. */
export async function storeExportFiles(files: Map<string, ArrayBuffer>, names: Map<string, string> = new Map()): Promise<void> {
  const records = [...files].map(([id, data]) => ({ ...newTemplate(data, names.get(id) ?? `${id}.docx`), id }));
  if (records.length) await wordFileStore.put(records);
}

/**
 * Deletes the Word files of `removed` that no template of the library (drafts and versions)
 * nor any stored protocol's copy still names.
 */
export async function releaseExportFiles(removed: readonly ProtocolTemplate[], library: readonly LibraryTemplate[]): Promise<void> {
  const kept = docxExportIds([DEFAULT_TEMPLATE, ...defaultLibraryTemplates().map((e) => e.template), ...libraryTemplateList(library), ...(await protocolStore.readAll()).flatMap((p) => (p.template ? [p.template] : []))]);
  for (const id of docxExportIds(removed)) if (!kept.has(id)) await wordFileStore.remove(id);
  // Their README's files, once nothing else holds them.
  await releaseEntityAttachments(heldAttachmentIds(removed.map((t) => t.attachments)));
}
