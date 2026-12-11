import JSZip from "jszip";
import { describe, expect, it } from "vitest";
import { readLines } from "./athena";
import { listZipEntries, openZipEntry } from "./zip-reader";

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
});
