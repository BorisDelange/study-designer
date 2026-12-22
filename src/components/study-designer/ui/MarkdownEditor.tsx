import { useState, useRef, useEffect, useCallback } from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkBreaks from "remark-breaks";
import { cn } from "@/lib/utils";
import { autoResize, FieldLabel, type FieldIcon } from "./FormField";
import { RESIZE_HANDLE_ACTIVE, RESIZE_HANDLE_CLASS } from "@/hooks/use-resizable-sidebar";
import type { ReferenceItem } from "@/lib/study-designer/types";
import {
  Heading1,
  Heading2,
  Heading3,
  Bold,
  Italic,
  Strikethrough,
  List,
  ListOrdered,
  ListChecks,
  Code,
  Quote,
  Link as LinkIcon,
  Image as ImageIcon,
  Sigma,
  Minus,
  Table as TableIcon,
  BookOpen,
  CircleHelp,
  Eye,
  Pencil,
  Paperclip,
  ExternalLink,
} from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useLabels } from "../context/StudyDesignerContext";
import { applyMarkdownFormat, MARKDOWN_FORMAT_GROUPS, MARKDOWN_FORMATS, type MarkdownFormat } from "@/lib/study-designer/markdown-format";
import { attachmentMarkdown, attachmentNameFromUrl, opensInBrowser } from "@/lib/study-designer/attachments";
import { isEmbeddedImage, isWebAddress } from "@/lib/study-designer/markdown-images";
import { useAttachments } from "../context/AttachmentsContext";
import { AttachmentPickerDialog } from "../attachments/AttachmentParts";

// ── Toolbar ──

const FORMAT_ICONS: Record<MarkdownFormat, React.ReactNode> = {
  h1: <Heading1 className="h-3.5 w-3.5" />,
  h2: <Heading2 className="h-3.5 w-3.5" />,
  h3: <Heading3 className="h-3.5 w-3.5" />,
  bold: <Bold className="h-3.5 w-3.5" />,
  italic: <Italic className="h-3.5 w-3.5" />,
  strikethrough: <Strikethrough className="h-3.5 w-3.5" />,
  ul: <List className="h-3.5 w-3.5" />,
  ol: <ListOrdered className="h-3.5 w-3.5" />,
  checklist: <ListChecks className="h-3.5 w-3.5" />,
  code: <Code className="h-3.5 w-3.5" />,
  quote: <Quote className="h-3.5 w-3.5" />,
  link: <LinkIcon className="h-3.5 w-3.5" />,
  image: <ImageIcon className="h-3.5 w-3.5" />,
  math_inline: <Sigma className="h-3.5 w-3.5" />,
  math_block: <span className="text-[10px] font-bold leading-none">$$</span>,
  footnote: <span className="text-[10px] font-bold leading-none">fn</span>,
  hr: <Minus className="h-3.5 w-3.5" />,
  table: <TableIcon className="h-3.5 w-3.5" />,
};

/** What each format looks like when typed, for the syntax help. */
const FORMAT_SYNTAX: Record<MarkdownFormat, string> = {
  h1: "# …", h2: "## …", h3: "### …",
  bold: "**…**", italic: "_…_", strikethrough: "~~…~~",
  ul: "- …", ol: "1. …", checklist: "- [ ] …",
  code: "`…`", quote: "> …", link: "[…](https://…)", image: "![…](https://…)",
  math_inline: "$x^2$", math_block: "$$ … $$",
  footnote: "…[^1]   [^1]: …", hr: "---", table: "| … | … |",
};

/** The Markdown the toolbar writes, with what each piece does. */
function MarkdownHelp({ t }: { t: (key: string) => string }) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={t("sd.md.help")}
          title={t("sd.md.help")}
          className="flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground transition-colors"
        >
          <CircleHelp className="h-3.5 w-3.5" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 p-3">
        <p className="mb-2 text-xs font-semibold uppercase text-muted-foreground">{t("sd.md.help")}</p>
        <table className="w-full text-xs">
          <tbody>
            {MARKDOWN_FORMATS.map((f) => (
              <tr key={f} className="border-b border-border/60 last:border-0">
                <td className="py-1 pr-2 font-mono whitespace-nowrap">{FORMAT_SYNTAX[f]}</td>
                <td className="py-1 text-muted-foreground">{t(`sd.md.${f}`)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </PopoverContent>
    </Popover>
  );
}

function ToolbarButton({ icon, label, onClick }: { icon: React.ReactNode; label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={label}
      aria-label={label}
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
  noReferences,
}: {
  references: ReferenceItem[];
  onInsert: (index: number) => void;
  onClose: () => void;
  noReferences: string;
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
        <div className="px-3 py-2 text-xs text-muted-foreground italic">{noReferences}</div>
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

// Linkr's README links: in the primary colour, underlined, greyed on hover, the same visited or not.
const LINK_CLASS = "text-[13px] font-medium text-primary underline underline-offset-2 transition-colors hover:text-muted-foreground";

/**
 * A link: to an attached file, the file itself (opened, or downloaded under its name); to the
 * web, a new tab with Linkr's small arrow after the text.
 */
function MarkdownLink({ children, href }: { children?: React.ReactNode; href?: string }) {
  const store = useAttachments();
  const name = attachmentNameFromUrl(href);
  if (name === null && href && /^(https?|mailto):/i.test(href)) {
    return (
      <a href={href} target="_blank" rel="noopener noreferrer" className={cn(LINK_CLASS, "inline-flex items-baseline gap-1")}>
        {children}
        <ExternalLink aria-hidden size={11} className="ml-px shrink-0 translate-y-px opacity-70" />
      </a>
    );
  }
  if (name === null || !store) return <a href={href} className={LINK_CLASS}>{children}</a>;
  const attachment = store.attachments.find((a) => a.fileName === name);
  const url = store.urlFor(name);
  if (!attachment || !url) return <span className={cn(LINK_CLASS, "no-underline opacity-60")}>{children}</span>;
  return opensInBrowser(attachment) ? (
    <a href={url} target="_blank" rel="noopener noreferrer" className={LINK_CLASS}>{children}</a>
  ) : (
    <a href={url} download={attachment.fileName} className={LINK_CLASS}>{children}</a>
  );
}

/**
 * An image: an attached one shows from this browser's copy, an embedded one (`data:`) as it is.
 * One on the web is a link to it, loaded only when the reader opens it (no request on its own:
 * the text may come from someone else). One not found shows its text.
 */
function MarkdownImage({ src, alt }: { src?: string; alt?: string }) {
  const store = useAttachments();
  const name = attachmentNameFromUrl(src);
  const url = name === null ? (isEmbeddedImage(src) ? src : undefined) : store?.urlFor(name);
  if (!url && name === null && isWebAddress(src)) return <MarkdownLink href={src}>{alt || src}</MarkdownLink>;
  if (!url) return <span className="text-[13px] italic text-muted-foreground">[{alt || name}]</span>;
  return <img src={url} alt={alt ?? ""} className="my-2 max-w-full rounded-md" />;
}

// Long-form text: justified, with a generous line height and a clear gap between
// paragraphs, so a page of context reads like a document rather than a form value.
const markdownComponents: Components = {
  h1: ({ children }: { children?: React.ReactNode }) => <h1 className="text-base font-bold mt-6 mb-2 first:mt-0 text-foreground">{children}</h1>,
  // The footnotes' title comes as an `sr-only` h2: it keeps that class, read but not shown.
  h2: ({ children, className, id }: { children?: React.ReactNode; className?: string; id?: string }) => <h2 id={id} className={cn("text-base font-bold mt-6 mb-2 first:mt-0 text-foreground", className)}>{children}</h2>,
  h3: ({ children }: { children?: React.ReactNode }) => <h3 className="text-sm font-semibold mt-5 mb-1.5 first:mt-0 text-foreground">{children}</h3>,
  h4: ({ children }: { children?: React.ReactNode }) => <h4 className="text-sm font-medium mt-4 mb-1 first:mt-0 text-foreground">{children}</h4>,
  // Body text at Linkr's README size (its `.prose`: 13px, line height 1.625), the same while editing.
  p: ({ children }: { children?: React.ReactNode }) => <p className="text-[13px] leading-relaxed my-3 first:mt-0 last:mb-0 text-justify hyphens-auto text-foreground">{children}</p>,
  // A checklist (`contains-task-list`) shows its boxes, not bullets.
  ul: ({ children, className }: { children?: React.ReactNode; className?: string }) => (
    <ul className={cn("text-[13px] leading-relaxed list-disc pl-5 my-3 first:mt-0 last:mb-0 space-y-1", className?.includes("contains-task-list") && "list-none pl-1")}>{children}</ul>
  ),
  ol: ({ children }: { children?: React.ReactNode }) => <ol className="text-[13px] leading-relaxed list-decimal pl-5 my-3 first:mt-0 last:mb-0 space-y-1">{children}</ol>,
  li: ({ children }: { children?: React.ReactNode }) => <li className="text-[13px] leading-relaxed text-foreground">{children}</li>,
  a: MarkdownLink,
  code: ({ children }: { children?: React.ReactNode }) => <code className="text-xs bg-muted px-1 py-0.5 rounded font-mono">{children}</code>,
  pre: ({ children }: { children?: React.ReactNode }) => <pre className="text-xs bg-muted p-2 rounded-md overflow-x-auto my-1">{children}</pre>,
  blockquote: ({ children }: { children?: React.ReactNode }) => <blockquote className="border-l-2 border-violet-300 dark:border-violet-700 pl-3 my-3 text-[13px] text-muted-foreground italic">{children}</blockquote>,
  strong: ({ children }: { children?: React.ReactNode }) => <strong className="font-semibold">{children}</strong>,
  table: ({ children }: { children?: React.ReactNode }) => <div className="overflow-x-auto my-1"><table className="text-[13px] border-collapse w-full">{children}</table></div>,
  th: ({ children }: { children?: React.ReactNode }) => <th className="border border-border px-2 py-1 bg-muted/50 text-left text-xs font-medium">{children}</th>,
  td: ({ children }: { children?: React.ReactNode }) => <td className="border border-border px-2 py-1 text-xs">{children}</td>,
  hr: () => <hr className="my-4 border-border" />,
  img: MarkdownImage,
  // A checklist item (GFM `- [ ]`): its box, read only.
  input: ({ type, checked }: { type?: string; checked?: boolean }) =>
    type === "checkbox" ? <input type="checkbox" checked={!!checked} readOnly disabled className="mr-1.5 align-middle accent-primary" /> : null,
  // Footnotes (GFM `[^1]`): the notes at the end, smaller and apart.
  section: ({ children, ...props }: { children?: React.ReactNode; className?: string }) => (
    <section {...props} className={cn(props.className, "mt-4 border-t border-border pt-2 text-xs text-muted-foreground [&_ol]:text-xs [&_li]:text-xs [&_p]:text-xs")}>{children}</section>
  ),
};

/** remark-breaks: a single line break typed in the editor stays a line break when read. */
const REMARK_PLUGINS = [remarkGfm, remarkBreaks];

/** A formula in the text: `$…$` or a `$$` block. */
const HAS_MATH = /\$\$|\$[^$\n]+\$/;
// KaTeX weighs ~300 KB: loaded the first time a text holds a formula, then kept.
type MathPlugins = { remark: unknown; rehype: unknown };
let mathPlugins: MathPlugins | null = null;

function useMathPlugins(content: string): MathPlugins | null {
  const [plugins, setPlugins] = useState<MathPlugins | null>(mathPlugins);
  const wanted = HAS_MATH.test(content);
  useEffect(() => {
    if (plugins || !wanted) return;
    let live = true;
    void Promise.all([import("remark-math"), import("rehype-katex"), import("katex/dist/katex.min.css")]).then(([remark, rehype]) => {
      mathPlugins = { remark: remark.default, rehype: rehype.default };
      if (live) setPlugins(mathPlugins);
    }).catch((err) => {
      // Offline after an update, say: the formulas stay as typed.
      console.error("Could not load the formula renderer:", err);
    });
    return () => {
      live = false;
    };
  }, [plugins, wanted]);
  return plugins;
}

export function MarkdownPreview({ content, className }: { content: string; className?: string }) {
  const t = useLabels();
  const math = useMathPlugins(content);
  return (
    <div className={cn("max-w-none px-4 py-3", className)}>
      <ReactMarkdown
        remarkPlugins={math ? [...REMARK_PLUGINS, math.remark as never] : REMARK_PLUGINS}
        rehypePlugins={math ? [math.rehype as never] : []}
        remarkRehypeOptions={{ footnoteLabel: t("sd.md.footnotes"), footnoteBackLabel: t("sd.md.footnoteBack") }}
        components={markdownComponents}
      >
        {content || ""}
      </ReactMarkdown>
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
  /** An icon before the title, for a block among several long fields. */
  icon?: FieldIcon;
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
  /**
   * The text and its rendering side by side (a README being written), instead of a preview
   * toggle; the edge between them is dragged to share the width (kept in this browser).
   */
  split?: boolean;
  /** Classes of the rendering beside the text (`split`): a README's justified text. */
  previewClassName?: string;
}

/** Text justified, words cut at the end of a line in the page's language; table cells and code left-aligned. */
export const JUSTIFIED_TEXT = "text-justify hyphens-auto [&_td]:text-left [&_th]:text-left [&_pre]:text-left";

const SPLIT_KEY = "linkr-sd-markdown-split";

function storedSplit(): number {
  try {
    const v = Number(localStorage.getItem(SPLIT_KEY));
    return Number.isFinite(v) && v >= 20 && v <= 80 ? v : 50;
  } catch {
    return 50;
  }
}

/**
 * The text and its rendering side by side, the edge between them dragged (or moved with the
 * arrow keys) to share the width, between a fifth and four fifths; a double click shares it
 * equally again.
 */
function SplitPanes({ left, right, fill, label }: { left: React.ReactNode; right: React.ReactNode; fill: boolean; label: string }) {
  const [share, setShare] = useState(storedSplit);
  const [dragging, setDragging] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const keep = (v: number) => {
    const next = Math.round(Math.min(80, Math.max(20, v)));
    setShare(next);
    try {
      localStorage.setItem(SPLIT_KEY, String(next));
    } catch {
      /* not kept */
    }
  };
  const at = (clientX: number) => {
    const r = box.current?.getBoundingClientRect();
    if (r && r.width) keep(((clientX - r.left) / r.width) * 100);
  };
  return (
    <div ref={box} className={cn("relative flex min-h-0", fill && "flex-1", dragging && "select-none")}>
      <div className="flex min-h-0 min-w-0 flex-col" style={{ width: `${share}%` }}>
        {left}
      </div>
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label={label}
        aria-valuenow={share}
        aria-valuemin={20}
        aria-valuemax={80}
        tabIndex={0}
        className={cn(RESIZE_HANDLE_CLASS, dragging && RESIZE_HANDLE_ACTIVE)}
        style={{ left: `${share}%` }}
        onPointerDown={(e) => {
          e.preventDefault();
          e.currentTarget.setPointerCapture(e.pointerId);
          setDragging(true);
        }}
        onPointerMove={(e) => dragging && at(e.clientX)}
        onPointerUp={() => setDragging(false)}
        onPointerCancel={() => setDragging(false)}
        onLostPointerCapture={() => setDragging(false)}
        onDoubleClick={() => keep(50)}
        onKeyDown={(e) => {
          if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
            e.preventDefault();
            keep(share + (e.key === "ArrowLeft" ? -5 : 5));
          }
        }}
      />
      <div className="min-h-0 min-w-0 flex-1 overflow-y-auto border-l border-border" data-testid="markdown-split-preview">
        {right}
      </div>
    </div>
  );
}

export function MarkdownEditor({
  label,
  value,
  onChange,
  placeholder,
  info,
  tooltip,
  icon,
  hideLabel = false,
  className,
  readOnly,
  references,
  minRows = 3,
  fill = false,
  split = false,
  previewClassName,
}: MarkdownEditorProps) {
  const t = useLabels();
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [preview, setPreview] = useState(false);
  const [refMenuOpen, setRefMenuOpen] = useState(false);
  const attachments = useAttachments();
  const [attachOpen, setAttachOpen] = useState(false);
  // Where the attachment goes: the selection when the dialog opened.
  const insertAt = useRef<[number, number] | null>(null);

  useEffect(() => {
    if (textareaRef.current && !preview && !fill) autoResize(textareaRef.current);
  }, [value, preview, fill]);

  /**
   * Writes a toolbar edit into the text area as if typed, so Cmd/Ctrl+Z undoes it: setting
   * the value from code would empty the browser's undo history. Only the part that changed
   * is replaced (`insertText`, which fires the usual input event); where the browser
   * refuses, the value is set directly.
   */
  const writeEdit = useCallback(
    (next: string, cursorStart: number, cursorEnd: number) => {
      const ta = textareaRef.current;
      if (!ta) return;
      const before = ta.value;
      let from = 0;
      while (from < before.length && from < next.length && before[from] === next[from]) from++;
      let tail = 0;
      while (tail < before.length - from && tail < next.length - from && before[before.length - 1 - tail] === next[next.length - 1 - tail]) tail++;
      ta.focus();
      ta.setSelectionRange(from, before.length - tail);
      const typed = document.execCommand("insertText", false, next.slice(from, next.length - tail));
      if (!typed || ta.value !== next) onChange(next);
      requestAnimationFrame(() => {
        ta.focus();
        ta.setSelectionRange(cursorStart, cursorEnd);
      });
    },
    [onChange],
  );

  const handleFormat = useCallback(
    (format: MarkdownFormat) => {
      const ta = textareaRef.current;
      if (!ta) return;
      const { text, cursorStart, cursorEnd } = applyMarkdownFormat(ta.value, ta.selectionStart, ta.selectionEnd, format, t);
      writeEdit(text, cursorStart, cursorEnd);
    },
    [writeEdit, t],
  );

  const handleInsertRef = useCallback(
    (index: number) => {
      const ta = textareaRef.current;
      if (!ta) return;
      const pos = ta.selectionStart;
      const insert = `[${index}]`;
      setRefMenuOpen(false);
      writeEdit(ta.value.slice(0, pos) + insert + ta.value.slice(pos), pos + insert.length, pos + insert.length);
    },
    [writeEdit],
  );

  /** Puts the Markdown naming attachments at the cursor (the selection kept when the dialog opened). */
  const insertMarkdown = useCallback(
    (markdown: string) => {
      const ta = textareaRef.current;
      if (!ta) {
        onChange(value ? `${value}\n\n${markdown}` : markdown);
        return;
      }
      const [start, end] = insertAt.current ?? [ta.selectionStart, ta.selectionEnd];
      insertAt.current = null;
      const before = ta.value.slice(0, start);
      const lead = before && !before.endsWith("\n") ? "\n" : "";
      const insert = `${lead}${markdown}`;
      writeEdit(before + insert + ta.value.slice(end), start + insert.length, start + insert.length);
    },
    [onChange, value, writeEdit],
  );

  /** Files pasted or dropped on the text: attached, and named where the cursor is. */
  const attachFiles = useCallback(
    async (files: File[]) => {
      if (!attachments || !files.length) return;
      const ta = textareaRef.current;
      if (ta) insertAt.current = [ta.selectionStart, ta.selectionEnd];
      const added = await attachments.add(files);
      if (added.length) insertMarkdown(added.map(attachmentMarkdown).join("\n\n"));
    },
    [attachments, insertMarkdown],
  );

  const fieldLabel = hideLabel ? null : <FieldLabel label={label} info={info ?? tooltip} icon={icon} />;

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

  const textarea = (
        <textarea
          ref={textareaRef}
          value={value}
          onChange={(e) => {
            onChange(e.target.value);
            if (e.target && !fill && !split) autoResize(e.target);
          }}
          onPaste={(e) => {
            const files = Array.from(e.clipboardData.files);
            if (!attachments || !files.length) return;
            e.preventDefault();
            void attachFiles(files);
          }}
          onDragOver={(e) => {
            if (attachments && e.dataTransfer.types.includes("Files")) e.preventDefault();
          }}
          onDrop={(e) => {
            const files = Array.from(e.dataTransfer.files);
            if (!attachments || !files.length) return;
            e.preventDefault();
            void attachFiles(files);
          }}
          placeholder={placeholder}
          rows={minRows}
          aria-label={label}
          className={cn(
            "w-full bg-transparent px-4 py-3 text-[13px] leading-relaxed text-foreground placeholder:text-muted-foreground/50 focus:outline-none",
            fill || split ? "flex-1 resize-none overflow-y-auto" : "overflow-hidden",
          )}
        />
  );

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
          {MARKDOWN_FORMAT_GROUPS.map((group, gi) => (
            <div key={gi} className="flex items-center">
              {gi > 0 && <span className="mx-0.5 h-4 w-px bg-border" />}
              {group.map((format) => (
                <ToolbarButton key={format} icon={FORMAT_ICONS[format]} label={t(`sd.md.${format}`)} onClick={() => handleFormat(format)} />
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
                  label={t("sd.md.insertReference")}
                  onClick={() => setRefMenuOpen((v) => !v)}
                />
                {refMenuOpen && (
                  <ReferenceDropdown
                    references={references}
                    onInsert={handleInsertRef}
                    onClose={() => setRefMenuOpen(false)}
                    noReferences={t("sd.md.noReferences")}
                  />
                )}
              </div>
            </>
          )}

          {/* Attachments: files kept with the protocol */}
          {attachments && (
            <>
              <span className="mx-0.5 h-4 w-px bg-border" />
              <ToolbarButton
                icon={<Paperclip className="h-3.5 w-3.5" />}
                label={t("sd.md.attach")}
                onClick={() => {
                  const ta = textareaRef.current;
                  insertAt.current = ta ? [ta.selectionStart, ta.selectionEnd] : null;
                  setAttachOpen(true);
                }}
              />
            </>
          )}

          {/* Preview toggle (side by side, the preview is always there) */}
          {!split && (
            <>
              <span className="mx-0.5 h-4 w-px bg-border" />
              <ToolbarButton
                icon={preview ? <Pencil className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                label={preview ? t("sd.md.edit") : t("sd.md.preview")}
                onClick={() => setPreview((v) => !v)}
              />
            </>
          )}
          <span className="ml-auto" />
          <MarkdownHelp t={t} />
        </div>

        {/* Content */}
        {split ? (
          <SplitPanes fill={fill} label={t("sd.md.resizeSplit")} left={textarea} right={<MarkdownPreview content={value} className={previewClassName} />} />
        ) : preview ? (
          <div className={cn("min-h-[80px]", fill && "flex-1 overflow-y-auto")}>
            <MarkdownPreview content={value} />
          </div>
        ) : (
          textarea
        )}
      </div>
      {attachments && <AttachmentPickerDialog open={attachOpen} onOpenChange={setAttachOpen} onInsert={insertMarkdown} />}
    </div>
  );
}
