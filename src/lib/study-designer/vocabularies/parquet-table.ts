import { parquetMetadataAsync, parquetReadObjects, parquetSchema, type AsyncBuffer } from "hyparquet";
import { compressors } from "hyparquet-compressors";
import { readHeader, readLines, splitRow, type TableHeader } from "./athena";

/**
 * An OMOP table in Parquet (as Linkr, DuckDB or pandas write a vocabulary), read in the browser
 * with hyparquet: its rows given as the CSV reader gives them, text cells under a header of
 * lowercased column names, one row group at a time so the table is never held whole. Every
 * codec Parquet writers use is read (snappy, gzip, zstd, brotli, lz4: `hyparquet-compressors`).
 */

export function isParquetName(name: string): boolean {
  return /\.parquet$/i.test(name);
}

/** A cell as the CSV would hold it: a date as `YYYYMMDD` (ATHENA's), a number or a big integer as its digits, nothing as empty. */
export function parquetCell(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? "" : value.toISOString().slice(0, 10).replace(/-/g, "");
  return String(value);
}

/** The largest Parquet table read out of a ZIP, where it is held whole in memory. */
export const PARQUET_IN_ZIP_MAX = 1024 ** 3;

export const PARQUET_ERRORS = {
  tooLargeInZip: "sd.vocabularies.errors.parquetInZipTooLarge",
} as const;

/**
 * The bytes of a whole stream (a Parquet file inside a ZIP: Parquet is read from its end, so it
 * must be whole), refused past `PARQUET_IN_ZIP_MAX`: `size` is what the ZIP announces, and
 * the stream is counted too.
 */
export async function bufferOfStream(stream: ReadableStream<Uint8Array>, size: number, max = PARQUET_IN_ZIP_MAX): Promise<AsyncBuffer> {
  if (size > max) {
    await stream.cancel();
    throw new Error(PARQUET_ERRORS.tooLargeInZip);
  }
  const chunks: Uint8Array[] = [];
  let total = 0;
  const reader = stream.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > max) {
      await reader.cancel();
      throw new Error(PARQUET_ERRORS.tooLargeInZip);
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(total);
  let at = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, at);
    at += chunk.byteLength;
  }
  const buffer = bytes.buffer;
  return { byteLength: buffer.byteLength, slice: (start, end) => buffer.slice(start, end) };
}

/**
 * Reads a Parquet table: `columns` (lowercased names) are the ones read, all when null. `onRows`
 * gets each row group's rows, the header, and how many rows of how many are read.
 */
export async function readParquetRows(
  file: AsyncBuffer,
  columns: readonly string[] | null,
  onRows: (rows: string[][], header: TableHeader, rowsRead: number, totalRows: number) => Promise<void> | void,
): Promise<void> {
  const metadata = await parquetMetadataAsync(file);
  const names = parquetSchema(metadata).children.map((c) => c.element.name);
  const read = columns ? names.filter((n) => columns.includes(n.toLowerCase())) : names;
  const header: TableHeader = { delimiter: ",", columns: new Map(read.map((n, i) => [n.toLowerCase(), i])) };
  const total = Number(metadata.num_rows);
  let start = 0;
  if (metadata.row_groups.length === 0) return onRows([], header, 0, 0);
  for (const group of metadata.row_groups) {
    const end = start + Number(group.num_rows);
    const objects = await parquetReadObjects({ file, metadata, columns: read, rowStart: start, rowEnd: end, compressors });
    await onRows(objects.map((o) => read.map((n) => parquetCell(o[n]))), header, end, total);
    start = end;
  }
}

/** A table picked, or inside a ZIP picked: CSV (or tab-separated text) or Parquet. */
export interface TableSource {
  name: string;
  size: number;
  /** Its bytes as a stream (a CSV's). */
  open: () => Promise<ReadableStream<Uint8Array>>;
  /** A Parquet table's bytes, read where needed. */
  parquet?: () => Promise<AsyncBuffer>;
}

/** A table's rows, batch after batch, as text cells under its header (lowercased names); the progress in bytes for a CSV, in rows for a Parquet. */
export async function readTable(
  source: TableSource,
  /** The columns a Parquet table is read for (lowercased), all when null; a CSV is read whole. */
  columns: readonly string[] | null,
  onRows: (rows: string[][], header: TableHeader, done: number, total: number) => Promise<void> | void,
): Promise<void> {
  if (source.parquet) return readParquetRows(await source.parquet(), columns, onRows);
  let header: TableHeader | null = null;
  await readLines(await source.open(), async (lines, bytesRead) => {
    const rows: string[][] = [];
    for (const line of lines) {
      if (!header) header = readHeader(line);
      else rows.push(splitRow(line, header.delimiter));
    }
    if (header) await onRows(rows, header, bytesRead, source.size);
  });
}

/** The columns the import reads of a Parquet CONCEPT and VOCABULARY table. */
export const CONCEPT_READ = ["concept_id", "concept_name", "domain_id", "vocabulary_id", "concept_class_id", "standard_concept", "concept_code", "invalid_reason"] as const;
export const VOCABULARY_READ = ["vocabulary_id", "vocabulary_name", "vocabulary_version"] as const;
