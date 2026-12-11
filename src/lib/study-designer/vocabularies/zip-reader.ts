/**
 * Read one file out of a ZIP without loading the archive: the central directory
 * is read from the end of the file, then the entry's bytes are sliced from the
 * Blob and inflated by the browser's `DecompressionStream`. An ATHENA download
 * weighs hundreds of megabytes and its CONCEPT table more than a string can hold,
 * which rules out JSZip (whole archive in memory, an entry as one string) here.
 * Handles stored and deflated entries, and ZIP64 archives.
 */

export interface ZipEntry {
  name: string;
  /** 0 stored, 8 deflate. */
  method: number;
  compressedSize: number;
  size: number;
  localHeaderOffset: number;
}

const EOCD = 0x06054b50;
const ZIP64_LOCATOR = 0x07064b50;
const ZIP64_EOCD = 0x06064b50;
const CENTRAL_HEADER = 0x02014b50;
const LOCAL_HEADER = 0x04034b50;
const MAX_32 = 0xffffffff;

/** Error messages are label keys, translated where they are shown. */
export const ZIP_ERRORS = {
  notZip: "sd.vocabularies.errors.notZip",
  unsupported: "sd.vocabularies.errors.zipMethod",
} as const;

async function view(blob: Blob, start: number, end: number): Promise<DataView> {
  return new DataView(await blob.slice(start, end).arrayBuffer());
}

/** The archive's files (folders left out). */
export async function listZipEntries(blob: Blob): Promise<ZipEntry[]> {
  const tailSize = Math.min(blob.size, 22 + 0xffff);
  const tailStart = blob.size - tailSize;
  const tail = await view(blob, tailStart, blob.size);
  let eocd = -1;
  for (let i = tail.byteLength - 22; i >= 0; i--) {
    if (tail.getUint32(i, true) === EOCD) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error(ZIP_ERRORS.notZip);

  let count = tail.getUint16(eocd + 10, true);
  let cdSize = tail.getUint32(eocd + 12, true);
  let cdOffset = tail.getUint32(eocd + 16, true);
  if (eocd >= 20 && tail.getUint32(eocd - 20, true) === ZIP64_LOCATOR) {
    const recordOffset = Number(tail.getBigUint64(eocd - 20 + 8, true));
    const record = await view(blob, recordOffset, recordOffset + 56);
    if (record.getUint32(0, true) === ZIP64_EOCD) {
      count = Number(record.getBigUint64(32, true));
      cdSize = Number(record.getBigUint64(40, true));
      cdOffset = Number(record.getBigUint64(48, true));
    }
  }

  const cd = await view(blob, cdOffset, cdOffset + cdSize);
  const decoder = new TextDecoder();
  const entries: ZipEntry[] = [];
  let p = 0;
  for (let n = 0; n < count && p + 46 <= cd.byteLength; n++) {
    if (cd.getUint32(p, true) !== CENTRAL_HEADER) throw new Error(ZIP_ERRORS.notZip);
    const method = cd.getUint16(p + 10, true);
    let compressedSize = cd.getUint32(p + 20, true);
    let size = cd.getUint32(p + 24, true);
    const nameLength = cd.getUint16(p + 28, true);
    const extraLength = cd.getUint16(p + 30, true);
    const commentLength = cd.getUint16(p + 32, true);
    let localHeaderOffset = cd.getUint32(p + 42, true);
    const name = decoder.decode(new Uint8Array(cd.buffer, cd.byteOffset + p + 46, nameLength));

    // ZIP64 extra field: the 64-bit values of the fields set to 0xFFFFFFFF, in this order.
    let e = p + 46 + nameLength;
    const extraEnd = e + extraLength;
    while (e + 4 <= extraEnd) {
      const id = cd.getUint16(e, true);
      const length = cd.getUint16(e + 2, true);
      if (id === 0x0001) {
        let q = e + 4;
        if (size === MAX_32) { size = Number(cd.getBigUint64(q, true)); q += 8; }
        if (compressedSize === MAX_32) { compressedSize = Number(cd.getBigUint64(q, true)); q += 8; }
        if (localHeaderOffset === MAX_32) { localHeaderOffset = Number(cd.getBigUint64(q, true)); }
      }
      e += 4 + length;
    }

    if (!name.endsWith("/")) entries.push({ name, method, compressedSize, size, localHeaderOffset });
    p = extraEnd + commentLength;
  }
  return entries;
}

/** The entry's content as a byte stream. */
export async function openZipEntry(blob: Blob, entry: ZipEntry): Promise<ReadableStream<Uint8Array>> {
  const local = await view(blob, entry.localHeaderOffset, entry.localHeaderOffset + 30);
  if (local.getUint32(0, true) !== LOCAL_HEADER) throw new Error(ZIP_ERRORS.notZip);
  const start = entry.localHeaderOffset + 30 + local.getUint16(26, true) + local.getUint16(28, true);
  const data = blob.slice(start, start + entry.compressedSize).stream();
  if (entry.method === 0) return data;
  if (entry.method === 8) return data.pipeThrough(new DecompressionStream("deflate-raw"));
  throw new Error(ZIP_ERRORS.unsupported);
}

export function isZipName(name: string): boolean {
  return name.toLowerCase().endsWith(".zip");
}
