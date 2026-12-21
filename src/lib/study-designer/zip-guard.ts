import JSZip from "jszip";

/**
 * The bounds every ZIP the app reads is held to, checked on its central directory before any
 * entry is decompressed: a ZIP is read whole in memory, and a small file can declare gigabytes.
 * The sizes are the ones each entry declares; JSZip refuses an entry whose content does not
 * match its declared size when it is read.
 */
export interface ZipLimits {
  /** Entries, folders included. */
  maxEntries: number;
  /** The sum of the entries' uncompressed sizes. */
  maxTotalBytes: number;
  /** One text entry's uncompressed size (`.json`, `.md`, `.txt`, `.csv`, `.sql`, `.ddl`): each is read as a string. */
  maxTextBytes: number;
}

export const ZIP_LIMITS: ZipLimits = {
  maxEntries: 10_000,
  maxTotalBytes: 200 * 1024 * 1024,
  maxTextBytes: 10 * 1024 * 1024,
};

export type ZipLimitCode = "too-many-entries" | "too-large" | "entry-too-large";

/** A ZIP over one of the bounds: refused before it is read. `messageKey` is its label. */
export class ZipLimitError extends Error {
  readonly code: ZipLimitCode;
  readonly messageKey = "sd.zip.tooLarge";
  /** The entry over its bound, for `entry-too-large`. */
  readonly entry?: string;

  constructor(code: ZipLimitCode, entry?: string) {
    super(code);
    this.name = "ZipLimitError";
    this.code = code;
    this.entry = entry;
  }
}

const TEXT_ENTRY = /\.(json|md|txt|csv|sql|ddl)$/i;

/** What `checkZip` reads of a ZIP: its directory, as JSZip and PizZip (a `.docx`) both keep it. */
interface ZipDirectory {
  files: Record<string, { name: string; dir: boolean }>;
}

/** The size an entry declares (JSZip and PizZip keep it on a private field). */
function declaredSize(entry: { name: string; dir: boolean }): number {
  const data = (entry as unknown as { _data?: { uncompressedSize?: unknown } })._data;
  const size = data?.uncompressedSize;
  return typeof size === "number" && size >= 0 ? size : 0;
}

/** Throws a `ZipLimitError` when the ZIP's directory is over a bound. */
export function checkZip(zip: ZipDirectory, limits: ZipLimits = ZIP_LIMITS): void {
  const entries = Object.values(zip.files);
  if (entries.length > limits.maxEntries) throw new ZipLimitError("too-many-entries");
  let total = 0;
  for (const entry of entries) {
    if (entry.dir) continue;
    const size = declaredSize(entry);
    if (TEXT_ENTRY.test(entry.name) && size > limits.maxTextBytes) throw new ZipLimitError("entry-too-large", entry.name);
    total += size;
    if (total > limits.maxTotalBytes) throw new ZipLimitError("too-large");
  }
}

/** `JSZip.loadAsync`, then `checkZip`: every ZIP importer of the app opens its file through it. */
export async function loadZip(data: Parameters<typeof JSZip.loadAsync>[0], limits: ZipLimits = ZIP_LIMITS): Promise<JSZip> {
  const zip = await JSZip.loadAsync(data);
  checkZip(zip, limits);
  return zip;
}
