import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import Markdown, { defaultUrlTransform } from "react-markdown";
import { attachmentNameFromUrl } from "../attachments";
import remarkGfm from "remark-gfm";
import remarkBreaks from "remark-breaks";

/**
 * A rich-text field (Markdown, as the editor stores it) as HTML for the report.
 * Raw HTML in the text is escaped, not rendered: the report is a file people
 * pass around, and nothing typed in a field should run in it. A single line break
 * stays a line break (remark-breaks), as it does in the app's read view.
 */
export function markdownToHtml(md: string, attachmentUrl?: (fileName: string) => string | undefined): string {
  if (!md.trim()) return "";
  // An attached image is embedded (its `data:` address); any other address is checked as usual.
  const urlTransform = (url: string) => {
    const name = attachmentNameFromUrl(url);
    const embedded = name !== null ? attachmentUrl?.(name) : undefined;
    return embedded ?? defaultUrlTransform(url);
  };
  return renderToStaticMarkup(createElement(Markdown, { remarkPlugins: [remarkGfm, remarkBreaks], urlTransform }, md));
}
