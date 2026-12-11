import { useState, useRef, useEffect, useCallback } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkBreaks from "remark-breaks";
import { cn } from "@/lib/utils";
import { autoResize, FieldLabel } from "./FormField";
import type { ReferenceItem } from "@/lib/study-designer/types";
import {
  Heading2,
  Heading3,
  Bold,
  Italic,
  List,
  ListOrdered,
  Link as LinkIcon,
  BookOpen,
  Eye,
  Pencil,
} from "lucide-react";

// ── Markdown formatting ──

type MarkdownFormat = "bold" | "italic" | "h2" | "h3" | "ul" | "ol" | "link";

function getFormatTokens(format: MarkdownFormat) {
  const m: Record<MarkdownFormat, { before: string; after: string; placeholder: string; newlinePrefix?: string }> = {
    bold:   { before: "**", after: "**", placeholder: "bold text" },
    italic: { before: "_", after: "_", placeholder: "italic text" },
    h2:     { before: "", after: "", placeholder: "", newlinePrefix: "## " },
    h3:     { before: "", after: "", placeholder: "", newlinePrefix: "### " },
    ul:     { before: "", after: "", placeholder: "", newlinePrefix: "- " },
    ol:     { before: "", after: "", placeholder: "", newlinePrefix: "1. " },
    link:   { before: "[", after: "](url)", placeholder: "link text" },
  };
  return m[format];
}

function applyMarkdownFormat(
  text: string,
  start: number,
  end: number,
  format: MarkdownFormat,
): { text: string; cursorStart: number; cursorEnd: number } {
  const selected = text.substring(start, end);
  const { before, after, placeholder, newlinePrefix } = getFormatTokens(format);

  let replacement: string;
  let cursorStart: number;
  let cursorEnd: number;

  if (newlinePrefix) {
    if (selected) {
      const prefixed = selected.split("\n").map((line) => `${newlinePrefix}${line}`).join("\n");
      replacement = text.substring(0, start) + prefixed + text.substring(end);
      cursorStart = start;
      cursorEnd = start + prefixed.length;
    } else {
      const lineStart = text.lastIndexOf("\n", start - 1) + 1;
      replacement = text.substring(0, lineStart) + newlinePrefix + text.substring(lineStart);
      cursorStart = cursorEnd = lineStart + newlinePrefix.length + (start - lineStart);
    }
  } else if (format === "link") {
    if (selected) {
      const insert = `[${selected}](url)`;
      replacement = text.substring(0, start) + insert + text.substring(end);
      cursorStart = start + selected.length + 3;
      cursorEnd = cursorStart + 3;
    } else {
      const insert = `[${placeholder}](url)`;
      replacement = text.substring(0, start) + insert + text.substring(end);
      cursorStart = start + 1;
      cursorEnd = start + 1 + placeholder.length;
    }
  } else {
    if (selected) {
      replacement = text.substring(0, start) + before + selected + after + text.substring(end);
      cursorStart = start + before.length;
      cursorEnd = cursorStart + selected.length;
    } else {
      replacement = text.substring(0, start) + before + placeholder + after + text.substring(end);
      cursorStart = start + before.length;
      cursorEnd = cursorStart + placeholder.length;
    }
  }

  return { text: replacement, cursorStart, cursorEnd };
}

// ── Toolbar ──

const toolbarGroups: { format: MarkdownFormat; icon: React.ReactNode; label: string }[][] = [
  [
    { format: "h2", icon: <Heading2 className="h-3.5 w-3.5" />, label: "Heading 2" },
    { format: "h3", icon: <Heading3 className="h-3.5 w-3.5" />, label: "Heading 3" },
  ],
  [
    { format: "bold", icon: <Bold className="h-3.5 w-3.5" />, label: "Bold" },
    { format: "italic", icon: <Italic className="h-3.5 w-3.5" />, label: "Italic" },
  ],
  [
    { format: "ul", icon: <List className="h-3.5 w-3.5" />, label: "Bullet list" },
    { format: "ol", icon: <ListOrdered className="h-3.5 w-3.5" />, label: "Numbered list" },
  ],
  [
    { format: "link", icon: <LinkIcon className="h-3.5 w-3.5" />, label: "Link" },
  ],
];

function ToolbarButton({ icon, label, onClick }: { icon: React.ReactNode; label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={label}
      className="flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground transition-colors"
    >
      {icon}
    </button>
  );
}

// ── Reference dropdown ──

function ReferenceDropdown({
  references,
  onInsert,
  onClose,
}: {
  references: ReferenceItem[];
  onInsert: (index: number) => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [onClose]);

  const sorted = [...references].sort((a, b) => a.order - b.order);

  return (
    <div
      ref={ref}
      className="absolute top-full left-0 z-50 mt-1 min-w-[200px] max-w-[320px] rounded-md border border-border bg-popover shadow-lg"
    >
      {sorted.length === 0 ? (
        <div className="px-3 py-2 text-xs text-muted-foreground italic">No references</div>
      ) : (
        <div className="max-h-[200px] overflow-y-auto py-1">
          {sorted.map((r, i) => {
            const preview = r.authors || r.title
              ? [r.authors, r.title].filter(Boolean).join(". ")
              : r.text || "—";
            return (
              <button
                key={r.id}
                type="button"
                onClick={() => onInsert(i + 1)}
                className="w-full text-left px-3 py-1.5 text-xs hover:bg-accent transition-colors flex gap-2"
              >
                <span className="text-muted-foreground shrink-0">[{i + 1}]</span>
                <span className="truncate">{preview}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ── Preview ──

// Long-form text: justified, with a generous line height and a clear gap between
// paragraphs, so a page of context reads like a document rather than a form value.
const markdownComponents = {
  h1: ({ children }: { children?: React.ReactNode }) => <h1 className="text-base font-bold mt-6 mb-2 first:mt-0 text-foreground">{children}</h1>,
  h2: ({ children }: { children?: React.ReactNode }) => <h2 className="text-base font-bold mt-6 mb-2 first:mt-0 text-foreground">{children}</h2>,
  h3: ({ children }: { children?: React.ReactNode }) => <h3 className="text-sm font-semibold mt-5 mb-1.5 first:mt-0 text-foreground">{children}</h3>,
  h4: ({ children }: { children?: React.ReactNode }) => <h4 className="text-sm font-medium mt-4 mb-1 first:mt-0 text-foreground">{children}</h4>,
  // Body text at Linkr's README size (its `.prose`: 13px, line height 1.625), the same while editing.
  p: ({ children }: { children?: React.ReactNode }) => <p className="text-[13px] leading-relaxed my-3 first:mt-0 last:mb-0 text-justify hyphens-auto text-foreground">{children}</p>,
  ul: ({ children }: { children?: React.ReactNode }) => <ul className="text-[13px] leading-relaxed list-disc pl-5 my-3 first:mt-0 last:mb-0 space-y-1">{children}</ul>,
  ol: ({ children }: { children?: React.ReactNode }) => <ol className="text-[13px] leading-relaxed list-decimal pl-5 my-3 first:mt-0 last:mb-0 space-y-1">{children}</ol>,
  li: ({ children }: { children?: React.ReactNode }) => <li className="text-[13px] leading-relaxed text-foreground">{children}</li>,
  a: ({ children, href }: { children?: React.ReactNode; href?: string }) => <a href={href} className="text-[13px] text-violet-600 dark:text-violet-400 underline">{children}</a>,
  code: ({ children }: { children?: React.ReactNode }) => <code className="text-xs bg-muted px-1 py-0.5 rounded font-mono">{children}</code>,
  pre: ({ children }: { children?: React.ReactNode }) => <pre className="text-xs bg-muted p-2 rounded-md overflow-x-auto my-1">{children}</pre>,
  blockquote: ({ children }: { children?: React.ReactNode }) => <blockquote className="border-l-2 border-violet-300 dark:border-violet-700 pl-3 my-3 text-[13px] text-muted-foreground italic">{children}</blockquote>,
  strong: ({ children }: { children?: React.ReactNode }) => <strong className="font-semibold">{children}</strong>,
  table: ({ children }: { children?: React.ReactNode }) => <div className="overflow-x-auto my-1"><table className="text-[13px] border-collapse w-full">{children}</table></div>,
  th: ({ children }: { children?: React.ReactNode }) => <th className="border border-border px-2 py-1 bg-muted/50 text-left text-xs font-medium">{children}</th>,
  td: ({ children }: { children?: React.ReactNode }) => <td className="border border-border px-2 py-1 text-xs">{children}</td>,
};

/** remark-breaks: a single line break typed in the editor stays a line break when read. */
const REMARK_PLUGINS = [remarkGfm, remarkBreaks];

function MarkdownPreview({ content, className }: { content: string; className?: string }) {
  return (
    <div className={cn("max-w-none px-4 py-3", className)}>
      <ReactMarkdown remarkPlugins={REMARK_PLUGINS} components={markdownComponents as any}>{content || ""}</ReactMarkdown>
    </div>
  );
}

// ── Main component ──

interface MarkdownEditorProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  /** What the field expects, in a tooltip beside its label. */
  info?: string;
  /** @deprecated use `info` */
  tooltip?: string;
  /**
   * No visible label: the section's title already names the field (a section
   * that holds this one field). The text area keeps `label` as its accessible name.
   */
  hideLabel?: boolean;
  className?: string;
  readOnly?: boolean;
  references?: ReferenceItem[];
  minRows?: number;
  /**
   * Take the full height of a flex-column parent while editing: the text area
   * stretches and scrolls inside, instead of growing with its content.
   */
  fill?: boolean;
}

export function MarkdownEditor({
  label,
  value,
  onChange,
  placeholder,
  info,
  tooltip,
  hideLabel = false,
  className,
  readOnly,
  references,
  minRows = 3,
  fill = false,
}: MarkdownEditorProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [preview, setPreview] = useState(false);
  const [refMenuOpen, setRefMenuOpen] = useState(false);

  useEffect(() => {
    if (textareaRef.current && !preview && !fill) autoResize(textareaRef.current);
  }, [value, preview, fill]);

  const handleFormat = useCallback(
    (format: MarkdownFormat) => {
      const ta = textareaRef.current;
      if (!ta) return;
      const { text, cursorStart, cursorEnd } = applyMarkdownFormat(
        value,
        ta.selectionStart,
        ta.selectionEnd,
        format,
      );
      onChange(text);
      requestAnimationFrame(() => {
        ta.focus();
        ta.setSelectionRange(cursorStart, cursorEnd);
      });
    },
    [value, onChange],
  );

  const handleInsertRef = useCallback(
    (index: number) => {
      const ta = textareaRef.current;
      if (!ta) return;
      const pos = ta.selectionStart;
      const insert = `[${index}]`;
      const newText = value.substring(0, pos) + insert + value.substring(pos);
      onChange(newText);
      setRefMenuOpen(false);
      requestAnimationFrame(() => {
        ta.focus();
        const newPos = pos + insert.length;
        ta.setSelectionRange(newPos, newPos);
      });
    },
    [value, onChange],
  );

  const fieldLabel = hideLabel ? null : <FieldLabel label={label} info={info ?? tooltip} />;

  // Read-only: render markdown directly
  if (readOnly) {
    if (!value) {
      return (
        <div className={cn("space-y-1.5", className)}>
          {fieldLabel}
          <span className="text-sm text-muted-foreground/50 italic">—</span>
        </div>
      );
    }
    return (
      <div className={cn("space-y-1.5", className)}>
        {fieldLabel}
        {/* Aligned with its label: no inner padding when read. */}
        <MarkdownPreview content={value} className="px-0 py-1" />
      </div>
    );
  }

  return (
    <div className={cn("space-y-2", fill && "flex flex-1 flex-col", className)}>
      {fieldLabel}
      <div className={cn(
        // Linkr's field look around the whole editor: its border, and the ring when the text has focus.
        "rounded-md border border-input overflow-hidden bg-background shadow-xs transition-[color,box-shadow] dark:bg-input/30 focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/50",
        fill && "flex min-h-[16rem] flex-1 flex-col",
      )}>
        {/* Toolbar */}
        <div className="flex flex-wrap items-center gap-0.5 border-b border-border px-1.5 py-1 bg-muted/30">
          {toolbarGroups.map((group, gi) => (
            <div key={gi} className="flex items-center">
              {gi > 0 && <span className="mx-0.5 h-4 w-px bg-border" />}
              {group.map(({ format, icon, label: btnLabel }) => (
                <ToolbarButton key={format} icon={icon} label={btnLabel} onClick={() => handleFormat(format)} />
              ))}
            </div>
          ))}

          {/* Reference button */}
          {references && (
            <>
              <span className="mx-0.5 h-4 w-px bg-border" />
              <div className="relative">
                <ToolbarButton
                  icon={<BookOpen className="h-3.5 w-3.5" />}
                  label="Insert reference"
                  onClick={() => setRefMenuOpen((v) => !v)}
                />
                {refMenuOpen && (
                  <ReferenceDropdown
                    references={references}
                    onInsert={handleInsertRef}
                    onClose={() => setRefMenuOpen(false)}
                  />
                )}
              </div>
            </>
          )}

          {/* Preview toggle */}
          <span className="mx-0.5 h-4 w-px bg-border" />
          <ToolbarButton
            icon={preview ? <Pencil className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
            label={preview ? "Edit" : "Preview"}
            onClick={() => setPreview((v) => !v)}
          />
        </div>

        {/* Content */}
        {preview ? (
          <div className={cn("min-h-[80px]", fill && "flex-1 overflow-y-auto")}>
            <MarkdownPreview content={value} />
          </div>
        ) : (
          <textarea
            ref={textareaRef}
            value={value}
            onChange={(e) => {
              onChange(e.target.value);
              if (e.target && !fill) autoResize(e.target);
            }}
            placeholder={placeholder}
            rows={minRows}
            aria-label={label}
            className={cn(
              "w-full bg-transparent px-4 py-3 text-[13px] leading-relaxed text-foreground placeholder:text-muted-foreground/50 focus:outline-none",
              fill ? "flex-1 resize-none overflow-y-auto" : "overflow-hidden",
            )}
          />
        )}
      </div>
    </div>
  );
}
