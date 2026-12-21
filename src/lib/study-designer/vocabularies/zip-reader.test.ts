import JSZip from "jszip";
import { describe, expect, it } from "vitest";
import { readLines } from "./athena";
import { listZipEntries, openZipEntry, ZIP_ERRORS } from "./zip-reader";

async function archive(compression: "STORE" | "DEFLATE"): Promise<Blob> {
  const zip = new JSZip();
  const rows = Array.from({ length: 2000 }, (_, i) => `${i}\tConcept ${i}\tCondition\tSNOMED`);
  zip.file("athena/CONCEPT.csv", ["concept_id\tconcept_name\tdomain_id\tvocabulary_id", ...rows].join("\r\n"));
  zip.file("athena/VOCABULARY.csv", "vocabulary_id\tvocabulary_name\nSNOMED\tSystematic Nomenclature of Medicine - Clinical Terms (IHTSDO)\n");
  zip.file("readme.txt", "Fièvre");
  const bytes = await zip.generateAsync({ type: "uint8array", compression });
  return new Blob([bytes as Uint8Array<ArrayBuffer>]);
}

async function readAll(stream: ReadableStream<Uint8Array>): Promise<string[]> {
  const lines: string[] = [];
  await readLines(stream, (batch) => { lines.push(...batch); });
  return lines;
}

describe("zip reader", () => {
  for (const compression of ["DEFLATE", "STORE"] as const) {
    it(`lists and streams entries (${compression})`, async () => {
      const blob = await archive(compression);
      const entries = await listZipEntries(blob);
      expect(entries.map((e) => e.name).sort()).toEqual(["athena/CONCEPT.csv", "athena/VOCABULARY.csv", "readme.txt"]);

      const concept = entries.find((e) => e.name.endsWith("CONCEPT.csv"))!;
      const lines = await readAll(await openZipEntry(blob, concept));
      expect(lines).toHaveLength(2001);
      expect(lines[2000]).toBe("1999\tConcept 1999\tCondition\tSNOMED");

      const readme = entries.find((e) => e.name === "readme.txt")!;
      expect(await readAll(await openZipEntry(blob, readme))).toEqual(["Fièvre"]);
    });
  }

  it("refuses a file that is not a ZIP", async () => {
    await expect(listZipEntries(new Blob(["concept_id\tconcept_name"]))).rejects.toThrow("sd.vocabularies.errors.notZip");
  });

  it("refuses a central directory that points outside the file, without reading out of bounds", async () => {
    const bytes = await bytesOf(await archive("DEFLATE"));
    const eocd = bytes.byteLength - 22;
    const cdOffset = new DataView(bytes.buffer).getUint32(eocd + 16, true);

    const pastEnd = bytes.slice();
    new DataView(pastEnd.buffer).setUint32(eocd + 16, bytes.byteLength + 10, true);
    await expect(listZipEntries(blobOf(pastEnd))).rejects.toThrow(ZIP_ERRORS.notZip);

    const longName = bytes.slice();
    new DataView(longName.buffer).setUint16(cdOffset + 28, 0xffff, true);
    await expect(listZipEntries(blobOf(longName))).rejects.toThrow(ZIP_ERRORS.notZip);

    const farEntry = bytes.slice();
    new DataView(farEntry.buffer).setUint32(cdOffset + 42, bytes.byteLength, true);
    await expect(listZipEntries(blobOf(farEntry))).rejects.toThrow(ZIP_ERRORS.notZip);
  });

  it("gives an entry no more bytes than the directory announces", async () => {
    for (const compression of ["DEFLATE", "STORE"] as const) {
      const bytes = await bytesOf(await archive(compression));
      const blob = blobOf(bytes);
      const entries = await listZipEntries(blob);
      const concept = entries.find((e) => e.name.endsWith("CONCEPT.csv"))!;
      await expect(readAll(await openZipEntry(blob, { ...concept, size: 1000 }))).rejects.toThrow(ZIP_ERRORS.damaged);
      await expect(readAll(await openZipEntry(blob, { ...concept, size: concept.size + 1 }))).rejects.toThrow(ZIP_ERRORS.damaged);
    }
  });

  it("reads a ZIP64 archive's sizes and offsets", async () => {
    const blob = zip64Archive("athena/CONCEPT.csv", "concept_id\tconcept_name\n1\tA\n");
    const entries = await listZipEntries(blob);
    expect(entries).toEqual([{ name: "athena/CONCEPT.csv", method: 0, compressedSize: 28, size: 28, localHeaderOffset: 0 }]);
    expect(await readAll(await openZipEntry(blob, entries[0]))).toEqual(["concept_id\tconcept_name", "1\tA"]);
  });
});

async function bytesOf(blob: Blob): Promise<Uint8Array<ArrayBuffer>> {
  return new Uint8Array(await blob.arrayBuffer());
}

function blobOf(bytes: Uint8Array<ArrayBuffer>): Blob {
  return new Blob([bytes]);
}

/**
 * One stored file in a ZIP64 archive, as large archives are written: the central entry's
 * sizes and offset at 0xFFFFFFFF with their 64-bit values in its extra field, and the
 * ZIP64 end record found through its locator.
 */
function zip64Archive(name: string, text: string): Blob {
  const nameBytes = new TextEncoder().encode(name);
  const data = new TextEncoder().encode(text);
  const parts: Uint8Array[] = [];
  const record = (size: number, write: (v: DataView) => void) => {
    const bytes = new Uint8Array(size);
    write(new DataView(bytes.buffer));
    parts.push(bytes);
    return bytes;
  };
  const M = 0xffffffff;
  record(30, (v) => {
    v.setUint32(0, 0x04034b50, true);
    v.setUint16(26, nameBytes.length, true);
  });
  parts.push(nameBytes, data);
  const cdOffset = 30 + nameBytes.length + data.length;
  record(46, (v) => {
    v.setUint32(0, 0x02014b50, true);
    v.setUint32(20, M, true);
    v.setUint32(24, M, true);
    v.setUint16(28, nameBytes.length, true);
    v.setUint16(30, 28, true);
    v.setUint32(42, M, true);
  });
  parts.push(nameBytes);
  record(28, (v) => {
    v.setUint16(0, 0x0001, true);
    v.setUint16(2, 24, true);
    v.setBigUint64(4, BigInt(data.length), true);
    v.setBigUint64(12, BigInt(data.length), true);
    v.setBigUint64(20, 0n, true);
  });
  const cdSize = 46 + nameBytes.length + 28;
  const zip64Eocd = cdOffset + cdSize;
  record(56, (v) => {
    v.setUint32(0, 0x06064b50, true);
    v.setBigUint64(32, 1n, true);
    v.setBigUint64(40, BigInt(cdSize), true);
    v.setBigUint64(48, BigInt(cdOffset), true);
  });
  record(20, (v) => {
    v.setUint32(0, 0x07064b50, true);
    v.setBigUint64(8, BigInt(zip64Eocd), true);
  });
  record(22, (v) => {
    v.setUint32(0, 0x06054b50, true);
    v.setUint16(10, 0xffff, true);
    v.setUint32(12, M, true);
    v.setUint32(16, M, true);
  });
  return new Blob(parts as Uint8Array<ArrayBuffer>[]);
}
