import { describe, expect, it } from "vitest";
import { applyMarkdownFormat, MARKDOWN_FORMAT_GROUPS, MARKDOWN_FORMATS } from "./markdown-format";
import { getStudyDesignerLabels } from "@/lib/i18n";

const apply = (text: string, start: number, end: number, format: Parameters<typeof applyMarkdownFormat>[3]) => {
  const r = applyMarkdownFormat(text, start, end, format);
  return { text: r.text, selected: r.text.slice(r.cursorStart, r.cursorEnd) };
};

describe("applyMarkdownFormat", () => {
  it("puts every format in one toolbar group", () => {
    expect(MARKDOWN_FORMAT_GROUPS.flat().sort()).toEqual([...MARKDOWN_FORMATS].sort());
  });

  it("wraps the selection, or a placeholder left selected", () => {
    expect(apply("a word here", 2, 6, "bold")).toEqual({ text: "a **word** here", selected: "word" });
    expect(apply("x", 1, 1, "strikethrough")).toEqual({ text: "x~~text~~", selected: "text" });
    expect(apply("", 0, 0, "math_inline")).toEqual({ text: "$x^2$", selected: "x^2" });
    expect(apply("call f", 5, 6, "code").text).toBe("call `f`");
  });

  it("starts each selected line, numbering an ordered list", () => {
    expect(apply("a\nb", 0, 3, "ol").text).toBe("1. a\n2. b");
    expect(apply("a\nb", 0, 3, "checklist").text).toBe("- [ ] a\n- [ ] b");
    expect(apply("first\nsecond", 8, 8, "h1").text).toBe("first\n# second");
    expect(apply("said", 0, 0, "quote").text).toBe("> said");
  });

  it("leaves the address to type after a selected label, the label otherwise", () => {
    expect(apply("see docs", 4, 8, "link")).toEqual({ text: "see [docs](https://)", selected: "https://" });
    expect(apply("", 0, 0, "image")).toEqual({ text: "![description](https://)", selected: "description" });
  });

  it("numbers a footnote after the last one and writes its note at the end", () => {
    const r = apply("Claim[^1].\n\n[^1]: one", 5, 5, "footnote");
    expect(r.text).toBe("Claim[^2][^1].\n\n[^1]: one\n\n[^2]: note");
    expect(r.selected).toBe("note");
  });

  it("puts a block on lines of its own", () => {
    expect(apply("before after", 6, 6, "hr").text).toBe("before\n\n---\n\n after");
    expect(apply("", 0, 0, "math_block")).toEqual({ text: "$$\nx^2\n$$", selected: "x^2" });
    expect(apply("text\n", 5, 5, "table").text).toBe("text\n\n| Column | Column |\n| --- | --- |\n| Cell | Cell |");
  });

  it("writes its placeholder words in the page's language", () => {
    const fr = getStudyDesignerLabels("fr");
    const t = (key: string) => fr[key] ?? key;
    expect(applyMarkdownFormat("", 0, 0, "italic", t).text).toBe(`_${fr["sd.md.placeholder.text"]}_`);
    expect(applyMarkdownFormat("", 0, 0, "image", t).text).toBe(`![${fr["sd.md.placeholder.description"]}](https://)`);
    expect(applyMarkdownFormat("", 0, 0, "table", t).text).toBe(`| ${fr["sd.md.placeholder.column"]} | ${fr["sd.md.placeholder.column"]} |\n| --- | --- |\n| ${fr["sd.md.placeholder.cell"]} | ${fr["sd.md.placeholder.cell"]} |`);
    expect(applyMarkdownFormat("x", 1, 1, "footnote", t).text).toBe(`x[^1]\n\n[^1]: ${fr["sd.md.placeholder.note"]}`);
  });
});
