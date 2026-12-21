import { emptyContents, type ArchiveContents } from "./archive";
import { upsertContents } from "./archive-import";
import { loadAuthorLibrary, saveAuthorLibrary } from "./author-library";
import { loadOrganizationLibrary, saveOrganizationLibrary } from "./organization-library";
import { loadCostLibrary, saveCostLibrary } from "./cost-references";
import { archivedCostTable } from "./archive";
import { loadBadgeCategories, saveBadgeCategories } from "./badge-categories";
import { loadDataModelLibrary, saveDataModelLibrary } from "./data-model-library";
import { attachmentIds, protocolAttachments, releasedAttachmentIds } from "./attachments";
import { deleteAttachmentFiles, getAttachmentFiles, putAttachmentFiles } from "./attachment-store";
import { loadState, mayOverwriteStored, readState, storeState } from "./persistence";
import type { ProtocolAttachment, StudyProtocol } from "./types";
import { heldAttachmentIds } from "./entity-attachments";
import { listTemplates, saveTemplates } from "./template-store";
import { archivedTemplate } from "./archive";
import { adoptProtocolTemplates, libraryTemplateList, docxExportIds, loadTemplateLibrary, saveTemplateLibrary } from "./protocol-template-library";
import { newTemplate } from "./template-library";

/**
 * Where each kind lives in this browser, for the versioning page (its own island,
 * outside the protocol app): protocols in the app's state (`persistence.ts`), the
 * author directory, the data models and the badge categories in their own keys,
 * templates and the protocols' attached files in IndexedDB.
 * Thin on purpose: the logic is in `archive.ts` and `archive-import.ts`.
 */

/** Everything the archive can hold, as stored now. */
export async function loadLocalContents(): Promise<ArchiveContents> {
  const state = loadState();
  return {
    protocols: state.projects,
    authors: loadAuthorLibrary(),
    organizations: loadOrganizationLibrary(),
    templates: loadTemplateLibrary().map(archivedTemplate),
    schemas: loadDataModelLibrary(),
    costReferences: loadCostLibrary().map(archivedCostTable),
    badgeCategories: loadBadgeCategories(),
  };
}

/** The Word files of the templates' exports, by export id, for the archive. */
export async function loadTemplateFiles(): Promise<Map<string, ArrayBuffer>> {
  const records = await listTemplates();
  return new Map(records.map((r) => [r.id, r.data]));
}

/** The bytes of these protocols' attachments, for a backup or the archive. */
export async function loadAttachmentBytes(protocols: readonly StudyProtocol[]): Promise<Map<string, ArrayBuffer>> {
  const blobs = await getAttachmentFiles(attachmentIds(protocols));
  const out = new Map<string, ArrayBuffer>();
  for (const [id, blob] of blobs) out.set(id, await blob.arrayBuffer());
  return out;
}

/** The bytes of these attachments (a template's, a cost table's), by id. */
export async function loadEntityAttachmentBytes(lists: Iterable<readonly ProtocolAttachment[] | undefined>): Promise<Map<string, ArrayBuffer>> {
  const blobs = await getAttachmentFiles(heldAttachmentIds(lists));
  const out = new Map<string, ArrayBuffer>();
  for (const [id, blob] of blobs) out.set(id, await blob.arrayBuffer());
  return out;
}

/** Stores the bytes of these attachments from a file just read; others are ignored. */
export async function storeEntityAttachmentBytes(lists: Iterable<readonly ProtocolAttachment[] | undefined>, files: Map<string, Uint8Array>): Promise<void> {
  const wanted = new Map<string, Blob>();
  for (const list of lists) {
    for (const a of list ?? []) {
      const data = files.get(a.id);
      if (data) wanted.set(a.id, new Blob([data as BlobPart], { type: a.mimeType }));
    }
  }
  if (wanted.size) await putAttachmentFiles(wanted);
}

/**
 * Deletes the bytes of these attachments that nothing stored holds any more: no protocol,
 * template or cost table (a deleted entity, a file removed from a README). A copy shares its
 * source's files, so a file goes with the last one holding it.
 */
export async function releaseEntityAttachments(ids: Iterable<string>): Promise<void> {
  const held = localAttachmentIds();
  // Protocols that could not be read may hold any of them: nothing goes.
  if (held === "all") return;
  const gone = [...ids].filter((id) => !held.has(id));
  if (gone.length) await deleteAttachmentFiles(gone);
}

/**
 * Every attachment id something stored here holds (a protocol, a template, a cost table): an
 * import reads a file's attachments of these under new ids. `open`: the protocols a page holds,
 * maybe not saved yet. `"all"` when the stored protocols
 * could not all be read, whose ids are then unknown.
 */
export function localAttachmentIds(open: readonly StudyProtocol[] = []): Set<string> | "all" {
  const load = readState();
  if (load.source === "unreadable" || load.skipped) return "all";
  return new Set([
    ...attachmentIds(open),
    ...attachmentIds(load.state.projects),
    ...heldAttachmentIds(loadTemplateLibrary().map((e) => e.template.attachments)),
    ...heldAttachmentIds(loadCostLibrary().map((e) => e.table.attachments)),
  ]);
}

/** Why the protocols of this browser cannot be written: they could not be read, and no copy of them was kept. */
export class StoredStateUnreadableError extends Error {
  constructor() {
    super("stored-state-unreadable");
    this.name = "StoredStateUnreadableError";
  }
}

/** Stores the bytes of these protocols' attachments, from a file just read; others are ignored. */
export async function storeAttachmentBytes(protocols: readonly StudyProtocol[], files: Map<string, Uint8Array>): Promise<void> {
  const wanted = new Map<string, Blob>();
  for (const p of protocols) {
    for (const a of protocolAttachments(p)) {
      const data = files.get(a.id);
      if (data) wanted.set(a.id, new Blob([data as BlobPart], { type: a.mimeType }));
    }
  }
  await putAttachmentFiles(wanted);
}

/**
 * Writes the elements (same id: replaced, else added), and the bytes of the protocols'
 * attachments from `attachmentFiles`. Files a replaced protocol no longer holds are
 * deleted. Throws when the browser refuses to store, and a `StoredStateUnreadableError`
 * rather than write protocols over a stored state it could not read whole and could not
 * copy aside (`readState`).
 */
export async function writeLocalChanges(
  changes: ArchiveContents,
  attachmentFiles: Map<string, Uint8Array> = new Map(),
  templateFiles: Map<string, ArrayBuffer> = new Map(),
): Promise<void> {
  if (changes.protocols.length) {
    const load = readState();
    if (!mayOverwriteStored(load)) throw new StoredStateUnreadableError();
    await storeAttachmentBytes(changes.protocols, attachmentFiles);
    const { state } = load;
    const projects = upsertContents({ ...emptyContents(), protocols: state.projects }, changes).protocols;
    storeState({ ...state, projects });
    // A state not read whole: the protocols left out may hold the files, which stay.
    if (load.source === "stored" && !load.skipped) await deleteAttachmentFiles(releasedAttachmentIds(state.projects, projects));
    // A protocol's template the library lacks joins it.
    adoptProtocolTemplates(changes.protocols);
  }
  if (changes.schemas.length) {
    saveDataModelLibrary(upsertContents({ ...emptyContents(), schemas: loadDataModelLibrary() }, changes).schemas);
  }
  if (changes.authors.length) {
    saveAuthorLibrary(upsertContents({ ...emptyContents(), authors: loadAuthorLibrary() }, changes).authors);
  }
  if (changes.organizations.length) {
    saveOrganizationLibrary(upsertContents({ ...emptyContents(), organizations: loadOrganizationLibrary() }, changes).organizations);
  }
  if (changes.costReferences.length) {
    await storeEntityAttachmentBytes(changes.costReferences.map((e) => e.table.attachments), attachmentFiles);
    const merged = upsertContents({ ...emptyContents(), costReferences: loadCostLibrary().map(archivedCostTable) }, changes).costReferences;
    saveCostLibrary(merged.map(({ id: _id, ...entry }) => entry));
  }
  if (changes.badgeCategories.length) {
    saveBadgeCategories(upsertContents({ ...emptyContents(), badgeCategories: loadBadgeCategories() }, changes).badgeCategories);
  }
  if (changes.templates.length) {
    await storeEntityAttachmentBytes(changes.templates.map((e) => e.template.attachments), attachmentFiles);
    // The Word files the templates name, then the templates (without the archive's key).
    const wanted = docxExportIds(libraryTemplateList(changes.templates));
    const files = [...templateFiles].filter(([id]) => wanted.has(id)).map(([id, data]) => ({ ...newTemplate(data, `${id}.docx`), id }));
    if (files.length) await saveTemplates(files);
    const merged = upsertContents({ ...emptyContents(), templates: loadTemplateLibrary().map(archivedTemplate) }, changes).templates;
    saveTemplateLibrary(merged.map(({ id: _id, ...entry }) => entry));
  }
}
