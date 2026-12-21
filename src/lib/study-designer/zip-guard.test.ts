import JSZip from "jszip";
import { describe, expect, it } from "vitest";
import { loadZip, ZIP_LIMITS, ZipLimitError } from "./zip-guard";

async function zipOf(files: Record<string, string>): Promise<Uint8Array> {
  const zip = new JSZip();
  for (const [path, text] of Object.entries(files)) zip.file(path, text);
  return zip.generateAsync({ type: "uint8array", compression: "DEFLATE" });
}

const limits = { maxEntries: 3, maxTotalBytes: 1000, maxTextBytes: 100 };

describe("loadZip", () => {
  it("reads a ZIP within its bounds", async () => {
    const zip = await loadZip(await zipOf({ "a.json": "{}", "b.bin": "x".repeat(500) }), limits);
    expect(await zip.file("a.json")!.async("string")).toBe("{}");
  });

  it("refuses a ZIP of too many entries", async () => {
    await expect(loadZip(await zipOf({ a: "1", b: "2", c: "3", d: "4" }), limits)).rejects.toMatchObject({ code: "too-many-entries" });
  });

  it("refuses a ZIP whose entries declare more than the total bound, before reading them", async () => {
    // Highly compressible: a few bytes in the ZIP, more than the bound once read.
    const data = await zipOf({ "a.bin": "0".repeat(600), "b.bin": "0".repeat(600) });
    expect(data.byteLength).toBeLessThan(1000);
    await expect(loadZip(data, limits)).rejects.toMatchObject({ code: "too-large" });
  });

  it("refuses a text entry over its own bound, naming it", async () => {
    const err = await loadZip(await zipOf({ "big.json": " ".repeat(200) }), limits).catch((e) => e);
    expect(err).toBeInstanceOf(ZipLimitError);
    expect(err).toMatchObject({ code: "entry-too-large", entry: "big.json", messageKey: "sd.zip.tooLarge" });
  });

  it("keeps the app's default bounds", () => {
    expect(ZIP_LIMITS).toEqual({ maxEntries: 10_000, maxTotalBytes: 200 * 1024 * 1024, maxTextBytes: 10 * 1024 * 1024 });
  });
});
