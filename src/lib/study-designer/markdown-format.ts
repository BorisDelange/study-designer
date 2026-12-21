/**
 * What the Markdown editor's toolbar writes (the formats of Linkr's README editor, but
 * attachments): pure text edits on the selection, so the toolbar and its tests share them.
 */

export const MARKDOWN_FORMATS = [
  "h1", "h2", "h3",
  "bold", "italic", "strikethrough",
  "ul", "ol", "checklist",
  "code", "quote", "link", "image",
  "math_inline", "math_block",
  "footnote", "hr", "table",
] as const;
export type MarkdownFormat = (typeof MARKDOWN_FORMATS)[number];

/** The toolbar's groups, in order. */
export const MARKDOWN_FORMAT_GROUPS: MarkdownFormat[][] = [
  ["h1", "h2", "h3"],
  ["bold", "italic", "strikethrough"],
  ["ul", "ol", "checklist"],
  ["code", "quote", "link", "image"],
  ["math_inline", "math_block"],
  ["footnote", "hr", "table"],
];

/** The words the toolbar writes where there is nothing selected, by key (`sd.md.placeholder.<key>`): English without labels. */
const PLACEHOLDER_WORDS = { text: "text", code: "code", description: "description", column: "Column", cell: "Cell", note: "note" } as const;
type PlaceholderWord = keyof typeof PLACEHOLDER_WORDS;

/** A format that wraps the selection (or a placeholder, selected after). */
const WRAPS: Partial<Record<MarkdownFormat, { before: string; after: string; placeholder: PlaceholderWord | { formula: string } }>> = {
  bold: { before: "**", after: "**", placeholder: "text" },
  italic: { before: "_", after: "_", placeholder: "text" },
  strikethrough: { before: "~~", after: "~~", placeholder: "text" },
  code: { before: "`", after: "`", placeholder: "code" },
  math_inline: { before: "$", after: "$", placeholder: { formula: "x^2" } },
};

/** A format that starts each line of the selection (or the cursor's line). */
const LINE_PREFIXES: Partial<Record<MarkdownFormat, string>> = {
  h1: "# ",
  h2: "## ",
  h3: "### ",
  ul: "- ",
  ol: "1. ",
  checklist: "- [ ] ",
  quote: "> ",
};

/** A format that inserts a block of its own, on its own lines. */
const BLOCKS: Partial<Record<MarkdownFormat, (word: (w: PlaceholderWord) => string) => { text: string; select?: string }>> = {
  math_block: () => ({ text: "$$\nx^2\n$$", select: "x^2" }),
  hr: () => ({ text: "---" }),
  table: (word) => ({ text: `| ${word("column")} | ${word("column")} |\n| --- | --- |\n| ${word("cell")} | ${word("cell")} |`, select: word("column") }),
};

export interface FormatResult {
  text: string;
  /** The selection after the edit: what to type over next. */
  cursorStart: number;
  cursorEnd: number;
}

/** The next footnote number: one more than the highest `[^n]` in the text. */
function nextFootnote(text: string): number {
  const numbers = [...text.matchAll(/\[\^(\d+)\]/g)].map((m) => Number(m[1]));
  return numbers.length ? Math.max(...numbers) + 1 : 1;
}

/**
 * The selection `start`–`end` of `text` with `format` applied. `t`: the page's labels, for the
 * words written where nothing is selected ("text", a table's "Column").
 */
export function applyMarkdownFormat(text: string, start: number, end: number, format: MarkdownFormat, t?: (key: string) => string): FormatResult {
  const word = (w: PlaceholderWord) => (t ? t(`sd.md.placeholder.${w}`) : PLACEHOLDER_WORDS[w]);
  const selected = text.slice(start, end);
  const head = text.slice(0, start);
  const tail = text.slice(end);

  const wrap = WRAPS[format];
  if (wrap) {
    const inner = selected || (typeof wrap.placeholder === "string" ? word(wrap.placeholder) : wrap.placeholder.formula);
    const cursorStart = start + wrap.before.length;
    return { text: head + wrap.before + inner + wrap.after + tail, cursorStart, cursorEnd: cursorStart + inner.length };
  }

  const prefix = LINE_PREFIXES[format];
  if (prefix) {
    if (selected) {
      const lines = selected.split("\n").map((line, i) => (format === "ol" ? `${i + 1}. ` : prefix) + line).join("\n");
      return { text: head + lines + tail, cursorStart: start, cursorEnd: start + lines.length };
    }
    const lineStart = text.lastIndexOf("\n", start - 1) + 1;
    const cursor = start + prefix.length;
    return { text: text.slice(0, lineStart) + prefix + text.slice(lineStart), cursorStart: cursor, cursorEnd: cursor };
  }

  if (format === "link" || format === "image") {
    const bang = format === "image" ? "!" : "";
    const label = selected || word(format === "image" ? "description" : "text");
    const inserted = `${bang}[${label}](https://)`;
    // With a label selected, the address is what remains to type; else the label.
    const cursorStart = selected ? start + bang.length + label.length + 3 : start + bang.length + 1;
    const cursorEnd = selected ? cursorStart + "https://".length : cursorStart + label.length;
    return { text: head + inserted + tail, cursorStart, cursorEnd };
  }

  if (format === "footnote") {
    const n = nextFootnote(text);
    const marker = `[^${n}]`;
    const placeholder = word("note");
    const note = `\n\n[^${n}]: ${placeholder}`;
    const body = head + selected + marker + tail;
    const noteStart = body.length + note.length - placeholder.length;
    return { text: body + note, cursorStart: noteStart, cursorEnd: noteStart + placeholder.length };
  }

  const block = BLOCKS[format]!(word);
  // A block sits on lines of its own, a blank line apart from the text around it.
  const before = head === "" || head.endsWith("\n\n") ? "" : head.endsWith("\n") ? "\n" : "\n\n";
  const after = tail === "" || tail.startsWith("\n\n") ? "" : tail.startsWith("\n") ? "\n" : "\n\n";
  const blockStart = start + before.length;
  const offset = block.select ? block.text.indexOf(block.select) : block.text.length;
  const cursorStart = blockStart + offset;
  const cursorEnd = cursorStart + (block.select?.length ?? 0);
  return { text: head + before + block.text + after + tail, cursorStart, cursorEnd };
}
