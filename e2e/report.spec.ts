import type { Page } from "@playwright/test";
import { JSDOM } from "jsdom";
import { expect, test } from "./fixtures";
import { getStudyDesignerLabels } from "../src/lib/i18n";
import { buildExportData, renderHtmlExport } from "../src/lib/study-designer/export-render";
import { markdownToHtml } from "../src/lib/study-designer/report/markdown-html";
import { DEFAULT_TEMPLATE } from "../src/lib/study-designer/protocol-template";
import { landscapeCandidates, type ReportLayout } from "../src/lib/study-designer/report/report-options";
import { REPORT_FIXTURES } from "../src/lib/study-designer/testing/report-fixtures";
import type { StudyProtocol } from "../src/lib/study-designer/types";

/**
 * The protocol report's pagination, on protocols of every size (empty, short, the
 * example study, a long one), in each layout the export dialog offers (sections
 * flowing; each section on a new page; every wide element on landscape pages):
 * the default template's report (a paginated HTML export) filled as the export page
 * fills it, paginated by the app's script in Chromium at A4,
 * then checked for what a reader would notice: a cut block, a lost row, a heading
 * alone at the foot of a page, a table starting with a single row, a description
 * parted from its row, the appendix not on its own page, a landscape element on a
 * portrait sheet.
 */

// The export's sanitizer needs a DOM; the page is rendered here, in Node, then shown in Chromium.
(globalThis as { window?: unknown }).window ??= new JSDOM("").window;

const labels = getStudyDesignerLabels("fr");
const t = (key: string) => labels[key] ?? key;

const LAYOUTS: Record<string, (p: StudyProtocol) => ReportLayout> = {
  flowing: () => ({}),
  "sections on new pages": () => ({ sectionPageBreak: true }),
  "all landscape": (p) => ({ landscape: landscapeCandidates(p).map((c) => c.key) }),
};

async function renderReport(page: Page, protocol: StudyProtocol, layout: ReportLayout) {
  const warnings: string[] = [];
  page.on("console", (m) => {
    if (m.type() === "warning" || m.type() === "error") warnings.push(m.text());
  });
  page.on("pageerror", (e) => warnings.push(String(e)));
  await page.setViewportSize({ width: 1300, height: 1200 });
  const report = DEFAULT_TEMPLATE.exports!.find((e) => e.paginate)!;
  const data = buildExportData(protocol, t, "fr", layout);
  await page.setContent(await renderHtmlExport(report.source!, report.style!, data, { title: "IMPACT", lang: "fr", renderMarkdown: (md) => markdownToHtml(md), paginate: true, sectionBreak: layout.sectionPageBreak }));
  await page.waitForFunction(() => document.body.dataset.ready === "1");
  return warnings;
}

for (const [name, make] of Object.entries(REPORT_FIXTURES)) {
  for (const [layoutName, layoutOf] of Object.entries(LAYOUTS)) {
    test(`report layout: ${name} protocol, ${layoutName}`, async ({ page }) => {
      const protocol = make();
      const layout = layoutOf(protocol);
      const warnings = await renderReport(page, protocol, layout);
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
          overflowing: bodies.filter((b) => b.scrollHeight > b.clientHeight + 1 || b.scrollWidth > b.clientWidth + 1).length,
          headings: [count(source, "main h2"), count(book, ".sheet-body h2")],
          rows: [count(source, "main tbody tr"), count(book, ".sheet-body tbody tr")],
          items: [count(source, "main li"), count(book, ".sheet-body li")],
          figures: [count(source, "main .figure"), count(book, ".sheet-body .figure")],
          // A heading, a note or a lead-in sentence at the foot of a page, its content on the next.
          strandedHeadings: lastBlocks.filter((b) => b.matches("h2, h3, .table-note, .keep-next")).map((b) => b.textContent),
          // A table (not continued from the previous page) whose page holds only one or two of its rows (a row and its description count as one).
          thinTableStarts: bodies.flatMap((b, i) => {
            if (i === bodies.length - 1) return [];
            const last = b.lastElementChild;
            if (!last?.matches(".table-block") || last.classList.contains("cont")) return [];
            const next = bodies[i + 1].firstElementChild;
            const rows = last.querySelectorAll("tbody tr:not(.detail)").length;
            return next?.matches(".table-block.cont") && rows < 3 ? [rows] : [];
          }),
          // A description row parted from its variable's row.
          orphanDetails: [...book.querySelectorAll("tr.detail")].filter((r) => !r.previousElementSibling?.matches("tr.has-detail")).length,
          tocPages: [...book.querySelectorAll(".toc-pg")].map((p) => Number(p.textContent)),
          annexFirstOnSheet: (() => {
            const h = [...book.querySelectorAll(".sheet-body h2")].find((x) => x.textContent?.includes("Annexe"));
            return h ? h.parentElement!.firstElementChild === h : null;
          })(),
          sectionsFirstOnSheet: [...book.querySelectorAll(".sheet-body h2")].map((h) => h.parentElement!.firstElementChild === h),
          sizes: sheets.map((s) => ({ landscape: s.classList.contains("landscape"), w: s.getBoundingClientRect().width, h: s.getBoundingClientRect().height })),
          // Landscape blocks on portrait sheets, and sheets mixing two landscape elements.
          landscapeOnPortrait: [...book.querySelectorAll(".sheet:not(.landscape) [data-landscape]")].length,
          mixedLandscapeSheets: sheets.filter((s) => new Set([...s.querySelectorAll("[data-landscape]")].map((e) => e.getAttribute("data-landscape"))).size > 1).length,
          landscapeKeysPlaced: [...new Set([...book.querySelectorAll(".sheet.landscape [data-landscape]")].map((e) => e.getAttribute("data-landscape")))],
        };
      });

      expect(report.overflowing, "no page cuts a block").toBe(0);
      expect(report.headings[1]).toBe(report.headings[0]);
      expect(report.rows[1], "every table row is placed").toBe(report.rows[0]);
      expect(report.items[1], "every list item is placed").toBe(report.items[0]);
      expect(report.figures[1]).toBe(report.figures[0]);
      expect(report.strandedHeadings).toEqual([]);
      expect(report.thinTableStarts).toEqual([]);
      expect(report.orphanDetails).toBe(0);
      expect(report.tocPages.every((n) => n >= 1 && n <= report.sheets)).toBe(true);
      expect(report.tocPages).toEqual([...report.tocPages].sort((a, b) => a - b));
      if (name === "example" || name === "long") expect(report.annexFirstOnSheet).toBe(true);
      if (layout.sectionPageBreak) expect(report.sectionsFirstOnSheet.every(Boolean), "each section opens its page").toBe(true);

      // A4 portrait is 210 × 297 mm, landscape 297 × 210 mm (96 px per inch).
      const mm = (px: number) => Math.round((px * 25.4) / 96);
      for (const s of report.sizes) expect([mm(s.w), mm(s.h)]).toEqual(s.landscape ? [297, 210] : [210, 297]);
      expect(report.landscapeOnPortrait).toBe(0);
      expect(report.mixedLandscapeSheets).toBe(0);
      expect(report.landscapeKeysPlaced.sort()).toEqual([...(layout.landscape ?? [])].sort());
      if (!layout.landscape?.length) expect(report.sizes.every((s) => !s.landscape)).toBe(true);
    });
  }
}

test("report PDF: landscape sheets print on landscape pages", async ({ page }) => {
  const protocol = REPORT_FIXTURES.long();
  await renderReport(page, protocol, { landscape: landscapeCandidates(protocol).map((c) => c.key) });
  const orientations = await page.evaluate(() => [...document.querySelectorAll(".sheet")].map((s) => s.classList.contains("landscape")));
  const pdf = (await page.pdf({ preferCSSPageSize: true, printBackground: true })).toString("latin1");
  // One PDF page per sheet, in order, each at A4 in the sheet's orientation (595 × 842 pt).
  const boxes = [...pdf.matchAll(/\/MediaBox\s*\[\s*0 0 ([\d.]+) ([\d.]+)\s*\]/g)].map((m) => Number(m[1]) > Number(m[2]));
  expect(orientations.some(Boolean)).toBe(true);
  expect(boxes).toEqual(orientations);
});

test("report HTML: the anchor timeline shows a tooltip on hover", async ({ page }) => {
  await renderReport(page, REPORT_FIXTURES.example(), {});
  const row = page.locator("#book .tl-figure .tl-row").first();
  await row.scrollIntoViewIfNeeded();
  await row.hover();
  const tip = page.getByRole("tooltip");
  await expect(tip).toBeVisible();
  await expect(tip).toContainText(labels["sd.variables.temporalAnchor"]);
  await page.mouse.move(5, 5);
  await expect(tip).toBeHidden();
  await page.emulateMedia({ media: "print" });
  await row.hover();
  await expect(tip).toBeHidden();
});
