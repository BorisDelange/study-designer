import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

/**
 * A concept set's long description (Markdown, INDICATE's `longDescription`).
 * Loaded on demand by the detail dialog. No raw HTML: the text comes from a
 * repository the user named, not from this app.
 */
export default function ConceptSetDescription({ text }: { text: string }) {
  return (
    <div className="space-y-3 text-sm leading-7 text-foreground [&_a]:text-primary [&_a]:underline [&_h1]:mt-6 [&_h1]:text-base [&_h1]:font-semibold [&_h2]:mt-6 [&_h2]:text-sm [&_h2]:font-semibold [&_h3]:mt-4 [&_h3]:text-sm [&_h3]:font-medium [&_li]:ml-5 [&_ol]:list-decimal [&_table]:w-full [&_table]:text-xs [&_td]:border [&_td]:px-2 [&_td]:py-1 [&_th]:border [&_th]:bg-muted/50 [&_th]:px-2 [&_th]:py-1 [&_th]:text-left [&_ul]:list-disc [&>*:first-child]:mt-0">
      <ReactMarkdown remarkPlugins={[remarkGfm]}>{text}</ReactMarkdown>
    </div>
  );
}
