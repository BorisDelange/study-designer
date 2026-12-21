// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { sanitizeCss, sanitizeHtml } from "./html-sanitize";
import { REPORT_STYLE } from "./report/report-template";
import { DEFAULT_TEMPLATE } from "./protocol-template";

/** What a sanitized page may never hold: a script, an event attribute, a script address, a frame, a form, a remote resource. */
function expectInert(html: string) {
  const doc = new DOMParser().parseFromString(`<body>${html}</body>`, "text/html");
  expect(doc.querySelectorAll("script, iframe, frame, object, embed, form, base, link, meta, style, image, use, animate, set").length).toBe(0);
  for (const el of Array.from(doc.querySelectorAll("*"))) {
    for (const a of Array.from(el.attributes)) {
      expect(a.name).not.toMatch(/^on/i);
      expect(a.name).not.toMatch(/^(srcdoc|srcset|formaction|action|xlink:href)$/i);
      if (/^(src|href|data|poster|background)$/i.test(a.name)) {
        const v = a.value.trim();
        if (a.name === "href" && el.localName === "a") expect(v).not.toMatch(/^(?!https?:|mailto:)[a-z][a-z0-9+.-]*:/i);
        else expect(v).toMatch(/^(data:image\/|#)/i);
      }
    }
  }
}

describe("an export's HTML made safe", () => {
  it("runs no script, whatever the markup's spelling", () => {
    for (const input of [
      `<p onclick="steal()">Hi</p><script>alert(1)</script>`,
      `<svg/onload=alert(1)>`,
      `<img/src=x/onerror=alert(1)>`,
      `<img src="x" alt='"' onerror=alert(1)//'>`,
      `<a title="a>" onclick="alert(1)">x</a>`,
      `<scr<script>x</script>ipt>alert(1)</script>`,
      `<<script>script>alert(1)<</script>/script>`,
      `<a href="&#106;avascript:alert(1)">x</a>`,
      `<a href="java&#x09;script:alert(1)">x</a>`,
      `<a href=" JaVaScRiPt:alert(1)">x</a>`,
      `<svg><a xlink:href="javascript:alert(1)"><text>x</text></a></svg>`,
      `<svg><animate attributeName="href" values="javascript:alert(1)"/></svg>`,
      `<svg><set attributeName="onmouseover" to="alert(1)"/></svg>`,
      `<math><mtext><table><mglyph><style><img src=x onerror=alert(1)>`,
      `<iframe srcdoc="<script>alert(1)</script>"></iframe>`,
      `<object data="javascript:alert(1)"></object>`,
      `<form action="https://x"><input formaction="javascript:alert(1)"><button>go</button></form>`,
      `<meta http-equiv="refresh" content="0;url=https://x">`,
      `<base href="https://x/">`,
    ]) {
      const out = sanitizeHtml(input);
      expectInert(out);
      expect(out).not.toMatch(/<script|javascript:/i);
    }
  });

  it("fetches nothing from another site, whatever the markup's spelling", () => {
    for (const input of [
      `<img src="https://tracker.example/p.png">`,
      `<img src="&#104;ttps://tracker.example/p.png">`,
      `<img src="//tracker.example/p.png">`,
      `<img srcset="https://tracker.example/p.png 1x">`,
      `<picture><source srcset="https://tracker.example/p.png"></picture>`,
      `<svg><image href="https://tracker.example/p.png"/></svg>`,
      `<svg><use href="https://tracker.example/s.svg#a"/></svg>`,
      `<svg><feImage href="https://tracker.example/p.png"/></svg>`,
      `<video poster="https://tracker.example/p.png"></video>`,
      `<table background="https://tracker.example/p.png"></table>`,
      `<link rel="stylesheet" href="https://tracker.example/s.css">`,
      `<input type="image" src="https://tracker.example/p.png">`,
      `<div style="background:url(https://tracker.example/p.png)"></div>`,
      `<div style="background:u\\72l(https://tracker.example/p.png)"></div>`,
      `<div style="background:url(&quot;https://tracker.example/p.png&quot;)"></div>`,
      `<div style="background-image:image-set('https://tracker.example/p.png' 1x)"></div>`,
      `<style>@import "https://tracker.example/s.css";</style>`,
    ]) {
      const out = sanitizeHtml(input);
      expectInert(out);
      expect(out).not.toContain("tracker.example");
    }
  });

  it("keeps what the report and a template write: its layout, data attributes, figures, embedded images and links", () => {
    const report = `<section style="--sec:#3b82f6"><h2 data-toc="s1" id="s1"><span class="h2-ic"><svg viewBox="0 0 24 24" width="17" height="17"><path d="M0 0h24"/></svg></span><span>Contexte</span></h2><div class="table-block" data-landscape="variables-table"><table class="rpt-table"><colgroup><col style="width:30%"></colgroup><tbody><tr class="detail"><td colspan="7">x</td></tr></tbody></table></div><svg viewBox="0 0 100 88"><defs><linearGradient id="g"><stop offset="0%" stop-color="#00d4ff"/></linearGradient></defs><polygon points="1,2 3,4" fill="url(#g)"/><g class="tl-row" data-tip="[[&quot;a&quot;,&quot;b&quot;]]"><text x="1" text-anchor="end">Âge</text><tspan dy="-3.5">1</tspan></g></svg><img src="data:image/png;base64,AAA" alt="flow"><a href="#s1">1</a><a href="https://example.org" target="_blank">site</a><a href="mailto:a@b.org">mail</a><input type="checkbox" checked disabled></section>`;
    const out = sanitizeHtml(report);
    for (const kept of [`style="--sec:#3b82f6"`, `data-toc="s1"`, `id="s1"`, `data-landscape="variables-table"`, `colspan="7"`, `style="width:30%"`, `stop-color="#00d4ff"`, `fill="url(#g)"`, `data-tip="[[&quot;a&quot;,&quot;b&quot;]]"`, `text-anchor="end"`, `src="data:image/png;base64,AAA"`, `href="#s1"`, `href="https://example.org"`, `href="mailto:a@b.org"`, `type="checkbox"`]) {
      expect(out).toContain(kept);
    }
    // A link to another page cannot reach the one it was opened from.
    expect(out).toContain('target="_blank" rel="noopener noreferrer"');
  });

  it("refuses to run without a DOM, rather than return the HTML unchecked", async () => {
    vi.resetModules();
    vi.stubGlobal("window", undefined);
    try {
      const fresh = await import("./html-sanitize");
      expect(() => fresh.sanitizeHtml("<script>alert(1)</script>")).toThrow(/DOM/);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe("an export's stylesheet made safe", () => {
  const fetches = /url\((?!\s*["']?data:image\/)|@import|image-set\(|\bsrc\(|expression\(|behavior|-moz-binding/i;

  it("imports nothing and fetches nothing, whatever the CSS's spelling", () => {
    for (const input of [
      `@import url("https://x/a.css");`,
      `@import "https://x/a.css";`,
      `@IMPORT 'https://x/a.css'`,
      `@\\69mport "https://x/a.css";`,
      `@im@importport "https://x/a.css";`,
      `@im/**/port "https://x/a.css";`,
      `body { background: url(https://x/bg.png); }`,
      `body { background: URL( 'https://x/bg.png' ); }`,
      `body { background: u\\72l(https://x/bg.png); }`,
      `body { background: u\\000072 l(https://x/bg.png); }`,
      `body { background: url(&quot;https://x/bg.png&quot;); }`,
      `body { background: url("https://x/a)b.png"); }`,
      `body { background: image-set("https://x/bg.png" 1x); }`,
      `body { background: -webkit-image-set(url(https://x/bg.png) 1x); }`,
      `@font-face { font-family: x; src: url(https://x/f.woff2); }`,
      `body { width: expression(alert(1)); behavior: url(x.htc); -moz-binding: url(x.xml#a); }`,
    ]) {
      const out = sanitizeCss(input);
      expect(out, input).not.toMatch(fetches);
      expect(out, input).not.toContain("https://x");
    }
  });

  it("cannot close the style element it is written in", () => {
    for (const input of [`</style><script>alert(1)</script>`, `</sty</style>le><script>`, `a { content: "</style><script>" }`, `\\3c/style>`]) {
      const out = sanitizeCss(input);
      expect(out).not.toMatch(/<\/?style/i);
      expect(out).not.toContain("<");
    }
  });

  it("keeps the CSS a report is laid out with", () => {
    const css = `.cover { color:#1e293b; margin:0 auto; }\n@page landscape { size:A4 landscape; }\n.h2-n::before { content: attr(data-n) ". "; }\nh1 { background: url(data:image/png;base64,AA) }\n@media print { .rpt-tip { display:none !important; } }`;
    expect(sanitizeCss(css)).toBe(css);
    // The report's own, and the default template's report export's: only their comments go.
    const uncommented = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, " ");
    expect(sanitizeCss(REPORT_STYLE)).toBe(uncommented(REPORT_STYLE));
    const style = DEFAULT_TEMPLATE.exports!.find((e) => e.paginate)!.style!;
    expect(sanitizeCss(style)).toBe(uncommented(style));
  });
});
