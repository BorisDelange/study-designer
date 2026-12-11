import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";

/**
 * A rich-text field (Markdown, as the editor stores it) as HTML for the report.
 * Raw HTML in the text is escaped, not rendered: the report is a file people
 * pass around, and nothing typed in a field should run in it.
 */
export function markdownToHtml(md: string): string {
  if (!md.trim()) return "";
  return renderToStaticMarkup(createElement(Markdown, { remarkPlugins: [remarkGfm] }, md));
}
