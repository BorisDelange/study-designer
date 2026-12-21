import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import Markdown, { defaultUrlTransform } from "react-markdown";
import { attachmentNameFromUrl } from "../attachments";
import { isEmbeddedImage, isWebAddress } from "../markdown-images";
import remarkGfm from "remark-gfm";
import remarkBreaks from "remark-breaks";

/**
 * A rich-text field (Markdown, as the editor stores it) as HTML for the report.
 * Raw HTML in the text is escaped, not rendered: the report is a file people
 * pass around, and nothing typed in a field should run in it. A single line break
 * stays a line break (remark-breaks), as it does in the app's read view.
 *
 * An attached image is embedded (its `data:` address, `attachmentUrl`); an image on the web is
 * written as a link to it, loaded by no one until clicked; one attached but not found, as its text.
 */
export function markdownToHtml(md: string, attachmentUrl?: (fileName: string) => string | undefined): string {
  if (!md.trim()) return "";
  const urlTransform = (url: string, key: string) => {
    const name = attachmentNameFromUrl(url);
    const embedded = key === "src" && name !== null ? attachmentUrl?.(name) : undefined;
    return embedded ?? defaultUrlTransform(url);
  };
  const img = ({ src, alt }: { src?: string; alt?: string }) => {
    if (isEmbeddedImage(src)) return createElement("img", { src, alt: alt ?? "" });
    const label = alt || src || "";
    if (isWebAddress(src)) return createElement("a", { href: src, target: "_blank", rel: "noopener noreferrer" }, label);
    return createElement("span", null, `[${label}]`);
  };
  return renderToStaticMarkup(createElement(Markdown, { remarkPlugins: [remarkGfm, remarkBreaks], urlTransform, components: { img } }, md));
}
