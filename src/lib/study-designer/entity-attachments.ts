import type JSZip from "jszip";
import { ATTACHMENTS_FOLDER } from "./attachments";
import { generateId } from "./defaults";
import type { ProtocolAttachment } from "./types";

/**
 * The files of a template's or a cost table's README, as a protocol has its attachments
 * (`attachments.ts`): the entity holds each file's details, the bytes live in IndexedDB under the
 * attachment's id, and a ZIP of the entity carries them in `attachments/<fileName>`, as Linkr's
 * entity folders do. Pure, but for JSZip.
 */

/** Bytes of attachments, by attachment id. */
export type EntityAttachmentBytes = Map<string, Uint8Array | ArrayBuffer>;

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

/** The attachments a file lists, each with the details a link needs; undefined when it lists none. */
export function readAttachmentList(raw: unknown): ProtocolAttachment[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const out: ProtocolAttachment[] = [];
  for (const a of raw) {
    if (!isObj(a) || typeof a.id !== "string" || !a.id || typeof a.fileName !== "string" || !a.fileName || out.some((x) => x.id === a.id || x.fileName === a.fileName)) continue;
    out.push({
      id: a.id,
      fileName: a.fileName,
      mimeType: typeof a.mimeType === "string" ? a.mimeType : "application/octet-stream",
      size: typeof a.size === "number" && a.size >= 0 ? a.size : 0,
      description: typeof a.description === "string" ? a.description : "",
      createdAt: typeof a.createdAt === "string" ? a.createdAt : "",
    });
  }
  return out.length ? out : undefined;
}

/**
 * Writes the attachments under `root` (`attachments/<fileName>`); one whose bytes are not given
 * is left out. Returns the attachments written, for the entity's file to list only those.
 */
export function writeAttachmentFiles(zip: JSZip, root: string, attachments: readonly ProtocolAttachment[] | undefined, bytes: EntityAttachmentBytes): ProtocolAttachment[] {
  return (attachments ?? []).filter((a) => {
    const data = bytes.get(a.id);
    if (!data) return false;
    zip.file(`${root}${ATTACHMENTS_FOLDER}${a.fileName}`, data);
    return true;
  });
}

/** The attachment ids this browser keeps bytes for, or `"all"` when they are unknown. */
export type HeldAttachmentIds = ReadonlySet<string> | "all";

/**
 * Attachments read from a file, the ones whose id is in `held` (bytes this browser already keeps
 * for something else) under a new id, so that storing the file's bytes never replaces those.
 * `rekeyed` maps each old id to its new one, shared by the protocols of one file: two that shared
 * a file still do. `"all"`: what this browser keeps is unknown (its protocols could not be read).
 */
export function rekeyHeldAttachments(attachments: ProtocolAttachment[], held: HeldAttachmentIds, rekeyed: Map<string, string>): ProtocolAttachment[] {
  return attachments.map((a) => {
    if (held !== "all" && !held.has(a.id)) return a;
    let id = rekeyed.get(a.id);
    if (!id) {
      id = generateId();
      rekeyed.set(a.id, id);
    }
    return { ...a, id };
  });
}

/** Reads the bytes of the attachments under `root`, by attachment id; the attachments found. */
export async function readAttachmentFiles(
  zip: JSZip,
  root: string,
  attachments: readonly ProtocolAttachment[] | undefined,
  held: HeldAttachmentIds = new Set(),
): Promise<{ kept: ProtocolAttachment[]; files: Map<string, Uint8Array> }> {
  const files = new Map<string, Uint8Array>();
  const kept: ProtocolAttachment[] = [];
  for (const a of attachments ?? []) {
    const entry = zip.file(`${root}${ATTACHMENTS_FOLDER}${a.fileName}`);
    if (!entry) continue;
    kept.push(a);
  }
  // Read under the ids they are kept as: one this browser holds for something else gets a new one.
  const rekeyed = rekeyHeldAttachments(kept, held, new Map());
  for (let i = 0; i < kept.length; i++) {
    files.set(rekeyed[i].id, await zip.file(`${root}${ATTACHMENTS_FOLDER}${kept[i].fileName}`)!.async("uint8array"));
  }
  return { kept: rekeyed, files };
}

/** Every attachment id these lists hold. */
export function heldAttachmentIds(lists: Iterable<readonly ProtocolAttachment[] | undefined>): Set<string> {
  const ids = new Set<string>();
  for (const list of lists) for (const a of list ?? []) ids.add(a.id);
  return ids;
}
