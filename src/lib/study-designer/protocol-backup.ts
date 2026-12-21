import JSZip from "jszip";
import { loadZip } from "./zip-guard";
import { ATTACHMENTS_FOLDER, protocolAttachments } from "./attachments";
import { exportSingleProjectJson, importProjectsJson } from "./persistence";
import type { ProtocolAttachment, StudyProtocol } from "./types";
import { readmeWithFiles, writeReadmeFiles } from "./readme";
import { rekeyHeldAttachments, type HeldAttachmentIds } from "./protocol-shape";

/**
 * A protocol's backup: one ZIP, the same whether or not the protocol has attachments.
 *
 *   protocol.json                 the protocol (`{ version, projects: [protocol] }`)
 *   README.md, README.fr.md       its README in English and in French, as it holds them
 *   attachments/<fileName>        each attached file, as the protocol's Markdown names it
 *
 * The archive of everything holds one such folder per protocol (`protocols/<acronym>/`).
 * A JSON backup written before attachments (the file alone) is still read.
 */

export const PROTOCOL_FILE = "protocol.json";

/** Bytes of the attachments, by attachment id. */
export type AttachmentBytes = Map<string, Uint8Array | ArrayBuffer>;

/**
 * Writes the protocol, its README in each language (`README.md`, `README.fr.md`) and its
 * attachments under `folder` (`""` or ending with `/`).
 * An attachment whose bytes are not given is left out of the protocol too, so the file
 * never names one it lacks. Returns the names left out.
 */
export function writeProtocolFolder(zip: JSZip, folder: string, protocol: StudyProtocol, files: AttachmentBytes): string[] {
  const missing: string[] = [];
  const kept = protocolAttachments(protocol).filter((a) => {
    const data = files.get(a.id);
    if (!data) {
      missing.push(a.fileName);
      return false;
    }
    zip.file(`${folder}${ATTACHMENTS_FOLDER}${a.fileName}`, data);
    return true;
  });
  const written = protocol.attachments ? { ...protocol, attachments: kept } : protocol;
  zip.file(`${folder}${PROTOCOL_FILE}`, exportSingleProjectJson(written));
  writeReadmeFiles(zip, folder, protocol.readme);
  return missing;
}

/** One protocol's backup, as the bytes of a ZIP. */
export async function buildProtocolBackup(protocol: StudyProtocol, files: AttachmentBytes): Promise<{ data: ArrayBuffer; missing: string[] }> {
  const zip = new JSZip();
  const missing = writeProtocolFolder(zip, "", protocol, files);
  return { data: await zip.generateAsync({ type: "arraybuffer", compression: "DEFLATE" }), missing };
}

export interface ReadProtocols {
  projects: StudyProtocol[];
  /** The attachments' bytes, by attachment id. */
  files: Map<string, Uint8Array>;
  /** Attachments a protocol names but the ZIP lacks: dropped from the protocol. */
  missing: string[];
}

/**
 * The protocols of `path` (a `protocol.json`, or an older backup's JSON) with the
 * attachments of the folder it sits in, and its README files for a language its JSON lacks
 * (`readmeWithFiles`). `parse` reads the JSON (`importProjectsJson` with the caller's labels).
 * An attachment whose id is in `held` (bytes this browser keeps for something else) gets a
 * new id, so that storing the file's bytes never replaces those. Throws when the JSON is not
 * a backup.
 */
export async function readProtocolFolder(zip: JSZip, path: string, parse: (text: string) => StudyProtocol[], held: HeldAttachmentIds = new Set()): Promise<ReadProtocols> {
  const file = zip.file(path);
  if (!file) throw new Error(`Missing ${path}`);
  const projects = parse(await file.async("string"));
  const files = new Map<string, Uint8Array>();
  const missing: string[] = [];
  const rekeyed = new Map<string, string>();
  // Only a protocol.json has its folder's attachments and READMEs; an older archive put backups side by side.
  const folder = path.endsWith(`/${PROTOCOL_FILE}`) || path === PROTOCOL_FILE ? path.slice(0, -PROTOCOL_FILE.length) : null;
  for (const p of projects) {
    if (folder !== null && projects.length === 1) {
      const readme = await readmeWithFiles(zip, folder, p.readme);
      if (readme) p.readme = readme;
    }
    if (!p.attachments) continue;
    const kept: { attachment: ProtocolAttachment; entry: JSZip.JSZipObject }[] = [];
    for (const a of p.attachments) {
      const entry = folder !== null ? zip.file(`${folder}${ATTACHMENTS_FOLDER}${a.fileName}`) : null;
      if (!entry || !a.id) missing.push(a.fileName);
      else kept.push({ attachment: a, entry });
    }
    p.attachments = rekeyHeldAttachments(kept.map((k) => k.attachment), held, rekeyed);
    for (const [i, a] of p.attachments.entries()) files.set(a.id, await kept[i].entry.async("uint8array"));
  }
  return { projects, files, missing };
}

function isZipBytes(data: ArrayBuffer): boolean {
  const b = new Uint8Array(data, 0, Math.min(2, data.byteLength));
  return b.length === 2 && b[0] === 0x50 && b[1] === 0x4b;
}

/**
 * A backup picked on the dashboard: the ZIP, or a JSON backup (older, or of several
 * protocols, or a file of the previous Study Designer). Throws when it is neither.
 * `held`: the attachment ids this browser already keeps (`readProtocolFolder`).
 */
export async function readBackupFile(data: ArrayBuffer, t?: (key: string) => string, held?: HeldAttachmentIds): Promise<ReadProtocols> {
  const parse = (text: string) => importProjectsJson(text, t);
  if (!isZipBytes(data)) return { projects: parse(new TextDecoder().decode(data)), files: new Map(), missing: [] };
  const zip = await loadZip(data);
  if (!zip.file(PROTOCOL_FILE)) throw new Error("Invalid import format");
  return readProtocolFolder(zip, PROTOCOL_FILE, parse, held);
}
