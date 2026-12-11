import { expect, test } from "./fixtures";
import { getStudyDesignerLabels } from "../src/lib/i18n";
import { renderProtocolHtml } from "../src/lib/study-designer/report/render-html";
import { REPORT_FIXTURES } from "../src/lib/study-designer/testing/report-fixtures";

/**
 * The protocol report's pagination, on protocols of every size (empty, short, the
 * example study, a long one): rendered as the export makes it, paginated by its own
 * script in Chromium at A4, then checked for what a reader would notice: a cut
 * block, a lost row, a heading alone at the foot of a page, a table starting with a
 * single row, the appendix not on its own page.
 */

const labels = getStudyDesignerLabels("fr");
const t = (key: string) => labels[key] ?? key;

for (const [name, make] of Object.entries(REPORT_FIXTURES)) {
  test(`report layout: ${name} protocol`, async ({ page }) => {
    const warnings: string[] = [];
    page.on("console", (m) => {
      if (m.type() === "warning" || m.type() === "error") warnings.push(m.text());
    });
    page.on("pageerror", (e) => warnings.push(String(e)));
    await page.setViewportSize({ width: 900, height: 1200 });
    await page.setContent(renderProtocolHtml(make(), t, { locale: "fr", generatedAt: new Date("2026-06-01T10:00:00Z"), appVersion: "1.0.0" }));
    await page.waitForFunction(() => document.body.dataset.ready === "1");
    expect(warnings).toEqual([]);

    const report = await page.evaluate(() => {
      const book = document.getElementById("book")!;
      const source = document.getElementById("source")!;
      const sheets = [...book.querySelectorAll<HTMLElement>(".sheet")];
      const bodies = sheets.map((s) => s.querySelector<HTMLElement>(".sheet-body")!);
      const count = (root: Element, sel: string) => root.querySelectorAll(sel).length;
      const lastBlocks = bodies.slice(0, -1).map((b) => b.lastElementChild).filter(Boolean) as Element[];
      return {
        sheets: sheets.length,
        overflowing: bodies.filter((b) => b.scrollHeight > b.clientHeight + 1).length,
        headings: [count(source, "main h2"), count(book, ".sheet-body h2")],
        rows: [count(source, "main tbody tr"), count(book, ".sheet-body tbody tr")],
        items: [count(source, "main li"), count(book, ".sheet-body li")],
        figures: [count(source, "main .figure"), count(book, ".sheet-body .figure")],
        // A heading, a note or a lead-in sentence at the foot of a page, its content on the next.
        strandedHeadings: lastBlocks.filter((b) => b.matches("h2, h3, .table-note, .keep-next")).map((b) => b.textContent),
        // A table (not continued from the previous page) whose page holds only one or two of its rows.
        thinTableStarts: bodies.flatMap((b, i) => {
          if (i === bodies.length - 1) return [];
          const last = b.lastElementChild;
          if (!last?.matches(".table-block") || last.classList.contains("cont")) return [];
          const next = bodies[i + 1].firstElementChild;
          const rows = last.querySelectorAll("tbody tr").length;
          return next?.matches(".table-block.cont") && rows < 3 ? [rows] : [];
        }),
        tocPages: [...book.querySelectorAll(".toc-pg")].map((p) => Number(p.textContent)),
        annexFirstOnSheet: (() => {
          const h = [...book.querySelectorAll(".sheet-body h2")].find((x) => x.textContent?.includes("Annexe"));
          return h ? h.parentElement!.firstElementChild === h : null;
        })(),
      };
    });

    expect(report.overflowing, "no page cuts a block").toBe(0);
    expect(report.headings[1]).toBe(report.headings[0]);
    expect(report.rows[1], "every table row is placed").toBe(report.rows[0]);
    expect(report.items[1], "every list item is placed").toBe(report.items[0]);
    expect(report.figures[1]).toBe(report.figures[0]);
    expect(report.strandedHeadings).toEqual([]);
    expect(report.thinTableStarts).toEqual([]);
    expect(report.tocPages.every((n) => n >= 1 && n <= report.sheets)).toBe(true);
    expect(report.tocPages).toEqual([...report.tocPages].sort((a, b) => a - b));
    if (name === "example" || name === "long") expect(report.annexFirstOnSheet).toBe(true);
  });
}
