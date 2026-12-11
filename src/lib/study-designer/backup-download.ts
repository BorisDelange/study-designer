import { loadAttachmentBytes } from "./archive-store";
import { backupFileName } from "./backup";
import { downloadBlob } from "./persistence";
import { projectDisplayName } from "./project-names";
import { buildProtocolBackup } from "./protocol-backup";
import type { StudyProtocol } from "./types";

/**
 * Downloads a protocol's backup, its attachments read from this browser. Resolves with
 * the attachments whose bytes are no longer here (left out of the backup).
 */
export async function downloadProtocolBackup(project: StudyProtocol): Promise<string[]> {
  const { data, missing } = await buildProtocolBackup(project, await loadAttachmentBytes([project]));
  downloadBlob(new Blob([data], { type: "application/zip" }), backupFileName(projectDisplayName(project, "protocol")));
  return missing;
}
