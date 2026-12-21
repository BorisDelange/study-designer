import { describe, expect, it } from "vitest";
import { DEFAULT_TEMPLATE } from "./protocol-template";
import { defaultExportFileUrl, missingDefaultFiles } from "./default-template-files";

describe("the default template's Word files", () => {
  const word = DEFAULT_TEMPLATE.exports!.find((e) => e.format === "docx")!;

  it("ship with the app, one per Word export of the template", () => {
    expect(defaultExportFileUrl(word.id)).toBeTruthy();
    expect(defaultExportFileUrl("nope")).toBeUndefined();
  });

  it("are installed when missing, read from the app's files, and not again once stored", async () => {
    const bytes = new Uint8Array([80, 75, 3, 4]).buffer;
    const asked: string[] = [];
    const fetchFn = async (url: string) => {
      asked.push(url);
      return new Response(bytes);
    };
    const files = await missingDefaultFiles([], fetchFn);
    // The default template's, and the call for projects' installed with it.
    expect(files.map((f) => f.id)).toEqual([word.id, "application-word"]);
    expect(files[0]).toMatchObject({ fileName: word.fileName, size: 4 });
    expect(asked[0]).toBe(defaultExportFileUrl(word.id));
    expect(await missingDefaultFiles(files, fetchFn)).toEqual([]);
  });

  it("are left out when they cannot be read (offline)", async () => {
    expect(await missingDefaultFiles([], async () => new Response("", { status: 404 }))).toEqual([]);
    expect(await missingDefaultFiles([], async () => Promise.reject(new Error("offline")))).toEqual([]);
  });
});
