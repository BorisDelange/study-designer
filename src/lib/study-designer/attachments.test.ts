import { describe, expect, it } from "vitest";
import {
  attachmentFileName,
  attachmentMarkdown,
  attachmentNameFromUrl,
  attachmentUsage,
  formatFileSize,
  mimeTypeFromName,
  newAttachment,
  opensInBrowser,
  releasedAttachmentIds,
} from "./attachments";
import { createExampleProtocol } from "./example-study";
import type { ProtocolAttachment } from "./types";

const NOW = new Date("2026-12-11T10:00:00.000Z");

function attachment(id: string, fileName: string, mimeType = "image/png"): ProtocolAttachment {
  return { id, fileName, mimeType, size: 10, description: "", createdAt: NOW.toISOString() };
}

describe("attachment file names", () => {
  it("keeps a name safe for a Markdown link and a ZIP path", () => {
    expect(attachmentFileName("Figure 1 (flow chart).PNG", [])).toBe("Figure-1-flow-chart.png");
    expect(attachmentFileName("Lettre d'avis CPP.pdf", [])).toBe("Lettre-davis-CPP.pdf");
    expect(attachmentFileName("../../etc/passwd", [])).toBe("passwd");
    expect(attachmentFileName("C:\\Users\\me\\scan.pdf", [])).toBe("scan.pdf");
    expect(attachmentFileName("(((.png", [])).toBe("file.png");
    expect(attachmentFileName("README", [])).toBe("README");
  });

  it("numbers a name already taken, case aside", () => {
    expect(attachmentFileName("chart.png", ["Chart.png"])).toBe("chart-2.png");
    expect(attachmentFileName("chart.png", ["chart.png", "chart-2.png"])).toBe("chart-3.png");
  });

  it("makes an attachment's details from a file", () => {
    const a = newAttachment({ name: "chart.png", type: "", size: 42 }, [attachment("x", "chart.png")], "id-1", NOW);
    expect(a).toEqual({ id: "id-1", fileName: "chart-2.png", mimeType: "image/png", size: 42, description: "", createdAt: NOW.toISOString() });
  });

  it("guesses a type from the extension when none is given", () => {
    expect(mimeTypeFromName("Avis.PDF")).toBe("application/pdf");
    expect(mimeTypeFromName("data.parquet")).toBe("application/octet-stream");
  });
});

describe("attachments in Markdown", () => {
  it("shows an image in place and links any other file", () => {
    expect(attachmentMarkdown(attachment("a", "flow-chart_v2.png"))).toBe("![flow chart v2](attachments/flow-chart_v2.png)");
    expect(attachmentMarkdown(attachment("b", "avis.pdf", "application/pdf"))).toBe("[avis.pdf](attachments/avis.pdf)");
  });

  it("finds the attachment a link names, decoding what the parser encoded", () => {
    expect(attachmentNameFromUrl("attachments/chart.png")).toBe("chart.png");
    expect(attachmentNameFromUrl("./attachments/chart.png")).toBe("chart.png");
    expect(attachmentNameFromUrl("attachments/%C3%A9tude.png")).toBe("étude.png");
    expect(attachmentNameFromUrl("https://example.org/attachments/x.png")).toBeNull();
    expect(attachmentNameFromUrl("attachments/a/b.png")).toBeNull();
    expect(attachmentNameFromUrl(undefined)).toBeNull();
  });

  it("opens images, PDFs and text in the browser, and downloads the rest", () => {
    expect(opensInBrowser({ mimeType: "application/pdf" })).toBe(true);
    expect(opensInBrowser({ mimeType: "image/svg+xml" })).toBe(true);
    expect(opensInBrowser({ mimeType: "application/zip" })).toBe(false);
  });

  it("writes sizes as people read them", () => {
    expect(formatFileSize(512, "en")).toBe("512 B");
    expect(formatFileSize(1536, "en")).toBe("1.5 KB");
    expect(formatFileSize(1536, "fr")).toBe("1,5 Ko");
    expect(formatFileSize(5 * 1024 * 1024, "fr")).toBe("5 Mo");
  });

  it("lists the sections whose text shows the file", () => {
    const p = createExampleProtocol();
    p.context = { ...p.context, content: "See ![chart](attachments/chart.png)." };
    p.readme = { en: "## Annex\n\n[chart](attachments/chart.png)" };
    expect(attachmentUsage(p, "chart.png")).toEqual(["summary", "context"]);
    expect(attachmentUsage(p, "other.png")).toEqual([]);
  });

  it("finds a file cited in the language the page does not show", () => {
    const p = createExampleProtocol();
    p.context = { ...p.context, content: "No figure." };
    p.texts = { fr: { "context.content": "Voir ![schéma](attachments/chart.png).", "tasks.k1.text": "[chart](attachments/chart.png)" }, en: { "context.content": "No figure." } };
    expect(attachmentUsage(p, "chart.png")).toEqual(["context", "summary"]);
  });
});

describe("attachment bytes to keep", () => {
  it("releases the ids no protocol holds after a change, and only those held before", () => {
    const a = createExampleProtocol();
    a.attachments = [attachment("1", "a.png"), attachment("2", "b.png")];
    const copy = { ...a, id: "copy", attachments: [attachment("2", "b.png")] };
    const before = [a, copy];
    // The first protocol deleted: its own file goes, the one its copy shares stays.
    expect(releasedAttachmentIds(before, [copy])).toEqual(["1"]);
    // A protocol replaced by an import: what it no longer holds goes; the new file (id 3),
    // which this list never held, is not touched.
    expect(releasedAttachmentIds(before, [{ ...a, attachments: [attachment("3", "c.png")] }, copy])).toEqual(["1"]);
    expect(releasedAttachmentIds([], [])).toEqual([]);
  });
});
