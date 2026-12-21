import { describe, expect, it } from "vitest";
import { parquetWriteBuffer } from "hyparquet-writer";
import { conceptFromRow, hasColumns, CONCEPT_COLUMNS, type TableHeader } from "./athena";
import { CONCEPT_READ, PARQUET_ERRORS, bufferOfStream, isParquetName, parquetCell, readTable, type TableSource } from "./parquet-table";

/** A CONCEPT table in Parquet, as DuckDB or pandas write it: upper-case names, 64-bit ids, dates; row groups of two rows. */
function conceptParquet(codec: "SNAPPY" | "UNCOMPRESSED" = "SNAPPY"): ArrayBuffer {
  return parquetWriteBuffer({
    codec,
    rowGroupSize: 2,
    columnData: [
      { name: "CONCEPT_ID", data: [3027018n, 4182210n, 8876n], type: "INT64" },
      { name: "CONCEPT_NAME", data: ["Heart rate", "Dementia", "millimeter mercury column"], type: "STRING" },
      { name: "DOMAIN_ID", data: ["Measurement", "Condition", "Unit"], type: "STRING" },
      { name: "VOCABULARY_ID", data: ["LOINC", "SNOMED", "UCUM"], type: "STRING" },
      { name: "CONCEPT_CLASS_ID", data: ["Clinical Observation", "Disorder", "Unit"], type: "STRING" },
      { name: "STANDARD_CONCEPT", data: ["S", "S", null], type: "STRING" },
      { name: "CONCEPT_CODE", data: ["8867-4", "52448006", "mm[Hg]"], type: "STRING" },
      { name: "VALID_START_DATE", data: [new Date("1970-01-01"), new Date("2002-01-31"), new Date("1970-01-01")], type: "TIMESTAMP" },
      { name: "INVALID_REASON", data: [null, null, null], type: "STRING" },
    ],
  });
}

const parquetSource = (bytes: ArrayBuffer, name = "vocab/CONCEPT.parquet"): TableSource => ({
  name,
  size: bytes.byteLength,
  open: async () => new Response(bytes).body!,
  parquet: async () => ({ byteLength: bytes.byteLength, slice: (s, e) => bytes.slice(s, e) }),
});

async function rowsOf(source: TableSource, columns: readonly string[] | null) {
  const batches: { rows: string[][]; header: TableHeader; done: number; total: number }[] = [];
  await readTable(source, columns, (rows, header, done, total) => void batches.push({ rows, header, done, total }));
  return batches;
}

describe("Parquet tables", () => {
  it("are told by their extension", () => {
    expect(isParquetName("athena/CONCEPT.parquet")).toBe(true);
    expect(isParquetName("CONCEPT.PARQUET")).toBe(true);
    expect(isParquetName("CONCEPT.csv")).toBe(false);
  });

  it("give their cells as the CSV holds them", () => {
    expect(parquetCell(3027018n)).toBe("3027018");
    expect(parquetCell(null)).toBe("");
    expect(parquetCell(new Date("2002-01-31T00:00:00Z"))).toBe("20020131");
    expect(parquetCell("S")).toBe("S");
  });

  it("are read a row group at a time, the columns asked only, into the import's concepts", async () => {
    for (const codec of ["SNAPPY", "UNCOMPRESSED"] as const) {
      const batches = await rowsOf(parquetSource(conceptParquet(codec)), CONCEPT_READ);
      expect(batches.map((b) => [b.done, b.total])).toEqual([[2, 3], [3, 3]]);
      const header = batches[0].header;
      expect(hasColumns(header, CONCEPT_COLUMNS)).toBe(true);
      expect(header.columns.has("valid_start_date")).toBe(false);
      const concepts = batches.flatMap((b) => b.rows).map((r) => conceptFromRow(r, header));
      expect(concepts).toEqual([
        { conceptId: 3027018, conceptName: "Heart rate", domainId: "Measurement", vocabularyId: "LOINC", conceptClassId: "Clinical Observation", standardConcept: "S", conceptCode: "8867-4", invalidReason: "" },
        { conceptId: 4182210, conceptName: "Dementia", domainId: "Condition", vocabularyId: "SNOMED", conceptClassId: "Disorder", standardConcept: "S", conceptCode: "52448006", invalidReason: "" },
        { conceptId: 8876, conceptName: "millimeter mercury column", domainId: "Unit", vocabularyId: "UCUM", conceptClassId: "Unit", standardConcept: "", conceptCode: "mm[Hg]", invalidReason: "" },
      ]);
    }
  });

  it("are read whole from a stream, as out of a ZIP", async () => {
    const bytes = conceptParquet();
    const buffer = await bufferOfStream(new Response(bytes).body!, bytes.byteLength);
    const source: TableSource = { ...parquetSource(bytes), parquet: async () => buffer };
    expect((await rowsOf(source, null)).flatMap((b) => b.rows)).toHaveLength(3);
  });

  it("are not held whole past the limit, whether the ZIP announces it or the stream runs over", async () => {
    const bytes = conceptParquet();
    await expect(bufferOfStream(new Response(bytes).body!, bytes.byteLength, bytes.byteLength - 1)).rejects.toThrow(PARQUET_ERRORS.tooLargeInZip);
    await expect(bufferOfStream(new Response(bytes).body!, 10, bytes.byteLength - 1)).rejects.toThrow(PARQUET_ERRORS.tooLargeInZip);
  });
});

describe("CSV tables", () => {
  it("are read through the same reader: header, then rows, the progress in bytes", async () => {
    const text = "concept_id\tconcept_name\tvocabulary_id\n1\tA\tLOINC\n2\tB\tSNOMED\n";
    const bytes = new TextEncoder().encode(text);
    const batches = await rowsOf({ name: "CONCEPT.csv", size: bytes.byteLength, open: async () => new Response(bytes).body! }, CONCEPT_READ);
    expect(batches.flatMap((b) => b.rows)).toEqual([["1", "A", "LOINC"], ["2", "B", "SNOMED"]]);
    expect(batches.at(-1)!.done).toBe(bytes.byteLength);
    expect(batches[0].header.delimiter).toBe("\t");
  });
});
