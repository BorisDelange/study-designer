import JSZip from "jszip";
import { describe, expect, it } from "vitest";
import { createExampleProtocol } from "./example-study";
import { exportProjectsJson } from "./persistence";
import { buildProtocolBackup, PROTOCOL_FILE, readBackupFile } from "./protocol-backup";
import type { ProtocolAttachment } from "./types";

const NOW = "2026-12-11T10:00:00.000Z";
const att = (id: string, fileName: string, mimeType: string): ProtocolAttachment => ({ id, fileName, mimeType, size: 3, description: "", createdAt: NOW });

describe("protocol backup", () => {
  it("is a ZIP of the protocol and its attachments, read back whole", async () => {
    const p = createExampleProtocol();
    p.context = { ...p.context, content: "![chart](attachments/chart.png)" };
    p.attachments = [att("a1", "chart.png", "image/png"), att("a2", "avis.pdf", "application/pdf")];
    const { data, missing } = await buildProtocolBackup(
      p,
      new Map([
        ["a1", new Uint8Array([1, 2, 3])],
        ["a2", new Uint8Array([4, 5, 6])],
      ]),
    );
    expect(missing).toEqual([]);
    const zip = await JSZip.loadAsync(data);
    expect(Object.keys(zip.files).filter((f) => !zip.files[f].dir).sort()).toEqual(["README.fr.md", "README.md", "attachments/avis.pdf", "attachments/chart.png", PROTOCOL_FILE]);

    const read = await readBackupFile(data);
    expect(read.projects.map((x) => [x.lineageId, x.context.content])).toEqual([[p.lineageId, p.context.content]]);
    expect(read.projects[0].attachments).toEqual(p.attachments);
    expect([...read.files.get("a2")!]).toEqual([4, 5, 6]);
    expect(read.missing).toEqual([]);
  });

  it("leaves out an attachment whose bytes are gone, from the protocol too", async () => {
    const p = createExampleProtocol();
    p.attachments = [att("a1", "chart.png", "image/png"), att("gone", "old.pdf", "application/pdf")];
    const { data, missing } = await buildProtocolBackup(p, new Map([["a1", new Uint8Array([1])]]));
    expect(missing).toEqual(["old.pdf"]);
    const read = await readBackupFile(data);
    expect(read.projects[0].attachments?.map((a) => a.fileName)).toEqual(["chart.png"]);
  });

  it("drops an attachment a hand-edited ZIP lacks, and says which", async () => {
    const p = createExampleProtocol();
    p.attachments = [att("a1", "chart.png", "image/png")];
    const zip = new JSZip();
    zip.file(PROTOCOL_FILE, exportProjectsJson([p]));
    const read = await readBackupFile(await zip.generateAsync({ type: "arraybuffer" }));
    expect(read.projects[0].attachments).toEqual([]);
    expect(read.missing).toEqual(["chart.png"]);
  });

  it("still reads a JSON backup, written before backups were ZIPs", async () => {
    const p = createExampleProtocol();
    const json = new TextEncoder().encode(exportProjectsJson([p])).buffer as ArrayBuffer;
    const read = await readBackupFile(json);
    expect(read.projects.map((x) => x.lineageId)).toEqual([p.lineageId]);
    expect(read.files.size).toBe(0);
  });

  it("refuses a ZIP that is not a backup", async () => {
    const zip = new JSZip();
    zip.file("notes.txt", "hello");
    await expect(readBackupFile(await zip.generateAsync({ type: "arraybuffer" }))).rejects.toThrow();
  });

  it("never stores a file's bytes under an attachment id this browser already keeps", async () => {
    const p = createExampleProtocol();
    p.attachments = [att("a1", "chart.png", "image/png"), att("a2", "avis.pdf", "application/pdf")];
    const { data } = await buildProtocolBackup(p, new Map([["a1", new Uint8Array([1])], ["a2", new Uint8Array([2])]]));
    const read = await readBackupFile(data, undefined, new Set(["a1"]));
    const [chart, avis] = read.projects[0].attachments!;
    expect(chart.id).not.toBe("a1");
    expect(chart.fileName).toBe("chart.png");
    expect(avis.id).toBe("a2");
    expect([...read.files.keys()].sort()).toEqual([avis.id, chart.id].sort());
    expect([...read.files.get(chart.id)!]).toEqual([1]);
  });

  it("reads a README its JSON lacks from the folder's README files", async () => {
    const p = createExampleProtocol();
    p.readme = { fr: "# Étude" };
    const zip = new JSZip();
    zip.file(PROTOCOL_FILE, exportProjectsJson([p]));
    zip.file("README.md", "# Study");
    zip.file("README.fr.md", "# Autre");
    const read = await readBackupFile(await zip.generateAsync({ type: "arraybuffer" }));
    expect(read.projects[0].readme).toEqual({ fr: "# Étude", en: "# Study" });
  });

  it("refuses a ZIP over the import bounds before reading it", async () => {
    const zip = new JSZip();
    zip.file(PROTOCOL_FILE, " ".repeat(11 * 1024 * 1024));
    await expect(readBackupFile(await zip.generateAsync({ type: "arraybuffer", compression: "DEFLATE" }))).rejects.toMatchObject({ code: "entry-too-large" });
  });
});
