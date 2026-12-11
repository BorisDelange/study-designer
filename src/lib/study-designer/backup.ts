/**
 * The backup file: what the UI calls "save" or "backup" (never "JSON", which
 * means nothing to most users). It is the one format Study Designer reads back,
 * so it is also how a protocol is moved to another browser or shared.
 */

/** File-name stem from a protocol name: lowercase ASCII, dashes, no accents. */
export function fileSlug(name: string): string {
  return (
    name
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "") || "protocol"
  );
}

/** Backup of one protocol. */
export function backupFileName(protocolName: string): string {
  return `study-designer-${fileSlug(protocolName)}.json`;
}

/** Backup of every protocol in this browser, dated so successive backups don't overwrite each other. */
export function allBackupFileName(now = new Date()): string {
  return `study-designer-backup-${now.toISOString().slice(0, 10)}.json`;
}
