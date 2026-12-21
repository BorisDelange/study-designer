import createDOMPurify, { type DOMPurify } from "dompurify";

/**
 * HTML and CSS from someone else (an export template's `source` and `style`: imported, from a
 * catalog or a git repository, stored as written) made safe to open in a page of the app's
 * origin or in a file people pass around. An allow-list (DOMPurify), not a deny-list: what runs
 * (scripts, event attributes, `javascript:`), what fetches (an image, a stylesheet or a font of
 * another site, a frame, an object), forms and the page's base are dropped. What stays fetches
 * nothing: a `data:image/` picture, a link a reader may click (http(s), mailto, a fragment, a
 * relative address), an SVG reference to the same page (`#id`).
 *
 * The exported page's Content-Security-Policy (`export-render.ts`) and the print frame's sandbox
 * (`report/print.ts`) hold even if something got through.
 */

/** Elements dropped with their content even where DOMPurify would keep them. */
const FORBID_TAGS = ["style", "form", "button", "select", "textarea", "option", "iframe", "frame", "frameset", "object", "embed", "applet", "base", "link", "meta", "noscript", "template", "audio", "video", "source", "track", "picture", "portal", "image", "feImage", "use", "animate", "animateMotion", "animateTransform", "set", "discard", "foreignObject", "script"];
const FORBID_ATTR = ["srcset", "srcdoc", "formaction", "action", "ping", "background", "poster", "lowsrc", "dynsrc", "xlink:href", "values", "from", "to", "by", "attributeName"];

/** The attributes that load something, or that a click follows. */
const URL_ATTRS = new Set(["src", "href", "data", "codebase", "cite", "longdesc", "usemap", "manifest"]);
const SAFE_IMAGE = /^data:image\/[a-z0-9.+-]+[;,]/i;
const LINK_SCHEME = /^([a-z][a-z0-9+.-]*):/i;

function isLinkTarget(value: string): boolean {
  const v = value.trim();
  if (v.startsWith("//")) return false;
  const scheme = LINK_SCHEME.exec(v)?.[1]?.toLowerCase();
  return scheme === undefined || scheme === "http" || scheme === "https" || scheme === "mailto";
}

let purifier: DOMPurify | null = null;

/** The sanitizer, bound to the page's DOM. Throws without one: never returns HTML unchecked. */
function sanitizer(): DOMPurify {
  if (purifier) return purifier;
  const win = (globalThis as { window?: Window & typeof globalThis }).window;
  if (!win?.document) throw new Error("Sanitizing HTML needs a DOM (window.document).");
  const p = createDOMPurify(win);
  if (!p.isSupported) throw new Error("This DOM cannot sanitize HTML.");
  p.addHook("uponSanitizeAttribute", (node, data) => {
    const name = data.attrName.toLowerCase();
    if (name === "style") {
      data.attrValue = sanitizeCss(data.attrValue);
      return;
    }
    if (!URL_ATTRS.has(name)) return;
    const value = data.attrValue.trim();
    const tag = node.nodeName.toLowerCase();
    // A link loads nothing until clicked: kept to the web, mail and the page itself.
    if (name === "href" && tag === "a") {
      if (!isLinkTarget(value)) data.keepAttr = false;
      return;
    }
    // A picture embedded in the page; an SVG reference to an element of the page.
    if ((name === "src" && tag === "img" && SAFE_IMAGE.test(value)) || (name === "href" && value.startsWith("#"))) return;
    data.keepAttr = false;
  });
  // A link to another page opens in a tab that cannot reach this one.
  p.addHook("afterSanitizeAttributes", (node) => {
    if (node.nodeName.toLowerCase() === "a" && node.hasAttribute("target")) node.setAttribute("rel", "noopener noreferrer");
  });
  purifier = p;
  return p;
}

/** HTML made safe (see above). Needs a DOM: the browser's, or one a test or a script provides. */
export function sanitizeHtml(html: string): string {
  return sanitizer().sanitize(html, {
    FORBID_TAGS,
    FORBID_ATTR,
    ADD_ATTR: ["target"],
    ALLOW_UNKNOWN_PROTOCOLS: false,
    WHOLE_DOCUMENT: false,
  });
}

// ── CSS ──

/** Functions that fetch or run something: written under a name no browser knows, so ignored. */
const BLOCKED_FUNCTIONS = new Set(["image-set", "-webkit-image-set", "src", "expression", "element", "-moz-element", "paint", "image"]);
const BLOCKED_IDENTS = new Set(["behavior", "-moz-binding"]);

const isHex = (c: string) => /^[0-9a-f]$/i.test(c);
const isIdentChar = (c: string | undefined) => c !== undefined && (/[a-z0-9_-]/i.test(c) || c.charCodeAt(0) > 0x7f);

/** Reads a CSS escape at `i` (just after the backslash): the character it stands for and where it ends. */
function readEscape(css: string, i: number): [string, number] {
  let hex = "";
  while (hex.length < 6 && i < css.length && isHex(css[i])) hex += css[i++];
  if (hex) {
    if (/\s/.test(css[i] ?? "")) i++;
    const code = parseInt(hex, 16);
    return [code === 0 || code > 0x10ffff || (code >= 0xd800 && code <= 0xdfff) ? "�" : String.fromCodePoint(code), i];
  }
  return [css[i] ?? "", i + 1];
}

/** Reads a quoted string at `i` (on its quote): its raw text, its value, where it ends. */
function readString(css: string, i: number): [string, string, number] {
  const quote = css[i];
  let value = "";
  let j = i + 1;
  while (j < css.length && css[j] !== quote && css[j] !== "\n") {
    if (css[j] === "\\") {
      if (css[j + 1] === "\n") {
        j += 2;
        continue;
      }
      const [ch, next] = readEscape(css, j + 1);
      value += ch;
      j = next;
    } else value += css[j++];
  }
  if (css[j] === quote) j++;
  return [css.slice(i, j), value, j];
}

/** Reads an identifier at `i`: its raw text, its value (escapes decoded), where it ends. */
function readIdent(css: string, i: number): [string, string, number] {
  let value = "";
  let j = i;
  while (j < css.length) {
    if (css[j] === "\\" && css[j + 1] !== "\n" && j + 1 < css.length) {
      const [ch, next] = readEscape(css, j + 1);
      value += ch;
      j = next;
    } else if (isIdentChar(css[j])) value += css[j++];
    else break;
  }
  return [css.slice(i, j), value, j];
}

/** Reads a `url(` argument from `i` (just after the parenthesis): its value and where the call ends. */
function readUrl(css: string, i: number): [string, number] {
  let j = i;
  while (/\s/.test(css[j] ?? "")) j++;
  let value = "";
  if (css[j] === '"' || css[j] === "'") {
    const [, v, next] = readString(css, j);
    value = v;
    j = next;
    while (j < css.length && css[j] !== ")") j++;
  } else {
    while (j < css.length && css[j] !== ")") {
      if (css[j] === "\\") {
        const [ch, next] = readEscape(css, j + 1);
        value += ch;
        j = next;
      } else value += css[j++];
    }
  }
  return [value.trim(), Math.min(j + 1, css.length)];
}

/** Skips from `i` to the `close` matching an opening one just before it, strings and nesting included. */
function skipBalanced(css: string, i: number, open: string, close: string): number {
  let depth = 1;
  let j = i;
  while (j < css.length && depth > 0) {
    if (css[j] === '"' || css[j] === "'") j = readString(css, j)[2];
    else if (css[j] === "\\") j = readEscape(css, j + 1)[1];
    else {
      if (css[j] === open) depth++;
      else if (css[j] === close) depth--;
      j++;
    }
  }
  return j;
}

/** Skips an at-rule from `i` (after its name): its prelude, then its `;` or its block. */
function skipAtRule(css: string, i: number): number {
  let j = i;
  while (j < css.length && css[j] !== ";" && css[j] !== "{" && css[j] !== "}") {
    if (css[j] === '"' || css[j] === "'") j = readString(css, j)[2];
    else if (css[j] === "\\") j = readEscape(css, j + 1)[1];
    else j++;
  }
  if (css[j] === ";") return j + 1;
  if (css[j] === "{") return skipBalanced(css, j + 1, "{", "}");
  return j;
}

/** The at-rules a stylesheet keeps: layout only (`@import` and any other are dropped). */
const AT_RULES = new Set(["media", "page", "font-face", "supports", "keyframes", "-webkit-keyframes", "layer", "container", "counter-style", "property", "font-feature-values", "font-palette-values", "starting-style", "scope"]);

/**
 * CSS made safe: no `@import` (no at-rule but the layout's: `@media`, `@page`, `@font-face`…),
 * no `url()` but to a `data:image/` picture, no other function or
 * property that fetches or runs (`image-set()`, `src()`, `expression()`, `behavior`), read after
 * its escapes are decoded and its comments removed. `<` is written as an escape, so the text
 * cannot close the `<style>` element it is put in.
 */
export function sanitizeCss(css: string): string {
  let out = "";
  let i = 0;
  while (i < css.length) {
    const c = css[i];
    if (c === "/" && css[i + 1] === "*") {
      const end = css.indexOf("*/", i + 2);
      i = end < 0 ? css.length : end + 2;
      out += " ";
    } else if (c === '"' || c === "'") {
      const [raw, , next] = readString(css, i);
      out += raw.replace(/</g, "\\3c ");
      i = next;
    } else if (c === "@") {
      const [raw, name, next] = readIdent(css, i + 1);
      if (!AT_RULES.has(name.toLowerCase())) i = skipAtRule(css, next);
      else {
        out += `@${raw}`;
        i = next;
      }
    } else if (c === "<") {
      out += "\\3c ";
      i++;
    } else if (isIdentChar(c) || c === "\\") {
      const [raw, name, next] = readIdent(css, i);
      if (!raw) {
        out += c;
        i++;
        continue;
      }
      const lower = name.toLowerCase();
      if (css[next] === "(") {
        if (lower === "url") {
          const [url, end] = readUrl(css, next + 1);
          out += SAFE_IMAGE.test(url) ? css.slice(i, end).replace(/</g, "\\3c ") : "none";
          i = end;
          continue;
        }
        if (BLOCKED_FUNCTIONS.has(lower)) {
          out += "none";
          i = skipBalanced(css, next + 1, "(", ")");
        } else {
          out += raw;
          i = next;
        }
        continue;
      }
      out += BLOCKED_IDENTS.has(lower) ? "blocked-" : raw;
      i = next;
    } else {
      out += c;
      i++;
    }
  }
  return out;
}
