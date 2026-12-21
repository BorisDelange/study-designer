import JSZip from "jszip";
import { describe, expect, it } from "vitest";
import { heldAttachmentIds, readAttachmentFiles, readAttachmentList, writeAttachmentFiles } from "./entity-attachments";
import { newLibraryTemplate, packTemplate, unpackTemplates } from "./protocol-template-library";
import { DEFAULT_TEMPLATE } from "./protocol-template";

const file = (id: string, fileName: string) => ({ id, fileName, mimeType: "image/png", size: 3, description: "", createdAt: "2026-12-12" });

describe("an entity's README files", () => {
  it("are read from a file: each with an id and a name, once; none listed is undefined", () => {
    expect(readAttachmentList(undefined)).toBeUndefined();
    expect(readAttachmentList([])).toBeUndefined();
    expect(readAttachmentList([file("a", "a.png"), file("a", "b.png"), { id: "c" }, "x", { id: "d", fileName: "d.pdf" }])).toEqual([
      file("a", "a.png"),
      { id: "d", fileName: "d.pdf", mimeType: "application/octet-stream", size: 0, description: "", createdAt: "" },
    ]);
  });

  it("are written in attachments/ and read back by id; one without bytes is left out", async () => {
    const zip = new JSZip();
    const written = writeAttachmentFiles(zip, "t/", [file("a", "a.png"), file("b", "b.png")], new Map([["a", new Uint8Array([1])]]));
    expect(written.map((a) => a.id)).toEqual(["a"]);
    const { kept, files } = await readAttachmentFiles(zip, "t/", [file("a", "a.png"), file("b", "b.png")]);
    expect(kept.map((a) => a.id)).toEqual(["a"]);
    expect([...files.get("a")!]).toEqual([1]);
    expect(heldAttachmentIds([[file("a", "a.png")], undefined, [file("b", "b.png")]])).toEqual(new Set(["a", "b"]));
  });

  it("travel with a template's ZIP", async () => {
    const entry = newLibraryTemplate(DEFAULT_TEMPLATE, { fr: "CHU" });
    entry.template.readme = { en: "![logo](attachments/logo.png)" };
    entry.template.attachments = [file("logo", "logo.png")];
    const { data } = await packTemplate(entry, new Map(), "", new Map([["logo", new Uint8Array([4, 2])]]));
    const [read] = await unpackTemplates(data);
    expect(read.entry.template.attachments).toEqual([file("logo", "logo.png")]);
    expect([...read.attachmentFiles.get("logo")!]).toEqual([4, 2]);
    // Without its bytes, the template is read without it.
    const [bare] = await unpackTemplates((await packTemplate(entry, new Map())).data);
    expect(bare.entry.template).not.toHaveProperty("attachments");
  });
});
