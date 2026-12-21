import { describe, expect, it } from "vitest";
import { markdownBlocks, markdownRuns, stripMarkdown } from "./markdown-blocks";

describe("a rich text's Markdown read for Word and plain text", () => {
  it("reads the inline marks the toolbar writes, underscores and strikes included", () => {
    expect(markdownRuns("a _b_ **c** __d__ *e* ~~f~~ `g` ***h***")).toEqual([
      { text: "a " },
      { text: "b", italic: true },
      { text: " " },
      { text: "c", bold: true },
      { text: " " },
      { text: "d", bold: true },
      { text: " " },
      { text: "e", italic: true },
      { text: " " },
      { text: "f", strike: true },
      { text: " " },
      { text: "g", code: true },
      { text: " " },
      { text: "h", bold: true, italic: true },
    ]);
    // An underscore inside a word is no mark (an SQL id, say).
    expect(markdownRuns("heart_rate_mean")).toEqual([{ text: "heart_rate_mean" }]);
  });

  it("writes an image as its description and a link as its text, its web address after it", () => {
    expect(markdownRuns("![Flow chart](attachments/flow.png)")).toEqual([{ text: "[Flow chart]" }]);
    expect(markdownRuns("[site](https://example.org) and [file](attachments/a.pdf)").map((r) => r.text).join("")).toBe("site (https://example.org) and file");
  });

  it("reads lists, numbered ones, checklists, quotes, code, tables and rules", () => {
    const blocks = markdownBlocks("# T\n- a\n  - b\n1. one\n- [x] done\n> said\n```\nSELECT 1\n```\n| A | B |\n| --- | ---: |\n| x | y \\| z |\n---\ntext");
    expect(blocks).toEqual([
      { kind: "heading", level: 1, text: "T" },
      { kind: "bullet", text: "a", depth: 0 },
      { kind: "bullet", text: "b", depth: 1 },
      { kind: "numbered", number: "1", text: "one", depth: 0 },
      { kind: "bullet", text: "done", depth: 0, checked: true },
      { kind: "quote", text: "said" },
      { kind: "code", lines: ["SELECT 1"] },
      { kind: "table", head: ["A", "B"], rows: [["x", "y | z"]] },
      { kind: "rule" },
      { kind: "paragraph", text: "text" },
    ]);
  });

  it("strips the syntax, keeping the words, the lists' marks and the tables' cells", () => {
    expect(stripMarkdown("## Title\n\nAn _italic_, ~~struck~~ **word**.\n\n1. First\n2. Second\n\n| A | B |\n| --- | --- |\n| x | *y* |\n\n```sql\nSELECT 1\n```\n\n> quoted\n\n---\n\n![Chart](attachments/c.png)")).toBe(
      "Title\n\nAn italic, struck word.\n\n1. First\n2. Second\n\nA | B\nx | y\n\nSELECT 1\n\nquoted\n\n\n[Chart]",
    );
  });
});
