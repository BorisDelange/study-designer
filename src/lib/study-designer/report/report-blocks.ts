/**
 * The report's building blocks (`render-html.ts`): rich text, tables, the criteria, the appendix of
 * concepts, the Gantt chart. Each is a block the pagination script can place whole or split
 * (report-template.ts). Every text written is escaped.
 */
import type { ConceptSet, CriteriaTreeNode, StudyProtocol } from "../types";
import { escapeHtml as esc } from "../html-escape";
import { describeCriterion, groupHow } from "./describe-criteria";
import { markdownToHtml } from "./markdown-html";
import { GROUP_HEX } from "./report-icons";
import { ganttPhases } from "./report-options";

type T = (key: string) => string;

/** An attached image's `data:` address by its file name, for a text that shows it. */
export type AttachmentUrl = (fileName: string) => string | undefined;

/** A citation as the reference formatter writes it, where `*x*` marks a journal in italics. */
export function citationHtml(text: string | undefined): string {
  return esc(text).replace(/\*([^*]+)\*/g, "<em>$1</em>");
}

/**
 * A rich-text field, as the app's Markdown editor stores it. Its blocks are the
 * container's children, which the pagination script places one by one (`.md`).
 */
export function md(text: string | undefined, images: AttachmentUrl, cls = ""): string {
  const html = markdownToHtml(text ?? "", images);
  return html ? `<div class="md${cls ? ` ${cls}` : ""}">${html}</div>` : "";
}

/** A short rich-text field inside a table cell or a card: its paragraphs without the page's margins. */
export function mdCompact(text: string | undefined, images: AttachmentUrl): string {
  const html = markdownToHtml(text ?? "", images);
  return html ? `<div class="md-compact">${html}</div>` : "";
}

/**
 * `detail` gives a row a second, full-width row under it (`tr.detail`, a long
 * description), so the other columns stay narrow; the pagination keeps the two
 * together. `landscape` marks the block for a landscape page (`data-landscape`).
 */
export function tableBlock(
  note: string,
  head: string[],
  rows: string[][],
  opts: { dense?: boolean; widths?: number[]; cls?: string; rowClass?: (i: number) => string; detail?: (i: number) => string; landscape?: string; numeric?: number[] } = {},
): string {
  const num = (j: number) => (opts.numeric?.includes(j) ? ' class="num"' : "");
  const cols = opts.widths ? `<colgroup>${opts.widths.map((w) => `<col style="width:${w}%">`).join("")}</colgroup>` : "";
  const body = rows
    .map((r, i) => {
      const detail = opts.detail?.(i) ?? "";
      const cls = [opts.rowClass?.(i) ?? "", detail ? "has-detail" : ""].filter(Boolean).join(" ");
      const row = `<tr${cls ? ` class="${cls}"` : ""}>${r.map((c, j) => `<td${num(j)}>${c}</td>`).join("")}</tr>`;
      return detail ? `${row}<tr class="detail"><td colspan="${head.length}">${detail}</td></tr>` : row;
    })
    .join("");
  return `<div class="table-block${opts.cls ? ` ${opts.cls}` : ""}"${landscapeAttr(opts.landscape)}>${note ? `<p class="table-note">${esc(note)}</p>` : ""}<table class="rpt-table${opts.dense ? " dense" : ""}">${cols}<thead><tr>${head
    .map((h, j) => `<th${num(j)}>${esc(h)}</th>`)
    .join("")}</tr></thead><tbody>${body}</tbody></table></div>`;
}

/**
 * A numeric cell. An amount per something (a budget line's "€2,000.00 / attendance") writes what
 * it is per on a line under it: a numeric cell never wraps, and in a narrow column the end of the
 * line was cut off.
 */
export function numericCell(text: string): string {
  const i = text.indexOf(" / ");
  return i < 0 ? esc(text) : `${esc(text.slice(0, i))}<div class="cell-sub">${esc(text.slice(i + 1))}</div>`;
}

/** Marks a block for a landscape page of its own; the pagination script reads it. */
export function landscapeAttr(key: string | undefined): string {
  return key ? ` data-landscape="${esc(key)}"` : "";
}

/** A sub-heading with the section's colour, kept with what follows it. */
export function h3(title: string): string {
  return `<h3>${esc(title)}</h3>`;
}

// ── Criteria ──

function groupIntro(node: Extract<CriteriaTreeNode, { kind: "group" }>, t: T): string {
  const not = node.exclude ? `<span class="crit-op crit-not">${esc(t("sd.criteria.operatorNot"))}</span>` : "";
  const how = esc(groupHow(node, t));
  const How = how.charAt(0).toUpperCase() + how.slice(1);
  return `${not}${node.label ? `<strong>${esc(node.label)}</strong> <span class="crit-how">— ${how}</span>` : `<span class="crit-how">${How}</span>`}`;
}

function criterionHtml(node: CriteriaTreeNode, t: T): string {
  if (node.kind === "group") {
    return `${groupIntro(node, t)}<ul>${node.children.map((c) => `<li>${criterionHtml(c, t)}</li>`).join("")}</ul>`;
  }
  const not = node.exclude ? `<span class="crit-op crit-not">${esc(t("sd.criteria.operatorNot"))}</span>` : "";
  return `${not}<span class="${node.enabled ? "" : "crit-off"}">${esc(describeCriterion(node, t))}</span>`;
}

/**
 * The criteria tree, one level unfolded: each top-level group is a heading and a
 * list, so a long group splits between pages item by item.
 */
export function criteriaBlocks(root: Extract<CriteriaTreeNode, { kind: "group" }>, t: T): string {
  let out = `<p class="crit-root keep-next">${groupIntro(root, t)}</p>`;
  let loose: string[] = [];
  const flush = () => {
    if (loose.length) out += `<ul class="crit-tree">${loose.join("")}</ul>`;
    loose = [];
  };
  for (const child of root.children) {
    if (child.kind === "group") {
      flush();
      const tone = child.exclude ? " crit-block-out" : "";
      out += `<p class="crit-head keep-next${tone}">${groupIntro(child, t)}</p><ul class="crit-tree crit-block${tone}">${child.children.map((c) => `<li>${criterionHtml(c, t)}</li>`).join("")}</ul>`;
    } else {
      loose.push(`<li>${criterionHtml(child, t)}</li>`);
    }
  }
  flush();
  return out;
}

/** Every concept of every set: one dense table, a row per set heading its concepts, split by row across pages. */
export function conceptAnnex(sets: ConceptSet[], setName: (cs: ConceptSet) => string, t: T, landscape?: string): string {
  const rows: string[][] = [];
  const classes: string[] = [];
  for (const cs of sets) {
    if (!cs.expression.items.length) continue;
    rows.push([`<strong>${esc(setName(cs))}</strong> <span class="cell-sub-inline">· ${cs.expression.items.length} ${esc(t("sd.conceptSets.concepts").toLowerCase())}</span>`]);
    classes.push("grp");
    for (const i of cs.expression.items) {
      const flags = [
        i.isExcluded ? `<span class="flag flag-out">${esc(t("sd.report.flagExcluded"))}</span>` : "",
        i.includeDescendants ? `<span class="flag">${esc(t("sd.report.flagDescendants"))}</span>` : "",
        i.includeMapped ? `<span class="flag">${esc(t("sd.report.flagMapped"))}</span>` : "",
      ].join("");
      rows.push([
        `<span class="num">${esc(i.concept.conceptId)}</span>`,
        esc(i.concept.conceptName),
        esc(i.concept.domainId),
        esc(i.concept.vocabularyId),
        `<span class="num">${esc(i.concept.conceptCode ?? "")}</span>`,
        flags,
      ]);
      classes.push("");
    }
  }
  const head = [t("sd.conceptSets.conceptId"), t("sd.conceptSets.conceptName"), t("sd.conceptSets.domainId"), t("sd.conceptSets.vocabularyId"), t("sd.conceptSets.conceptCode"), t("sd.report.flags")];
  const html = tableBlock(t("sd.report.annexNote"), head, rows, { dense: true, cls: "annex", widths: [12, 42, 12, 12, 11, 11], rowClass: (i) => classes[i], landscape });
  // A set's heading row spans the table.
  return html.replace(/<tr class="grp"><td>(.*?)<\/td><\/tr>/g, '<tr class="grp"><td colspan="6">$1</td></tr>');
}

/** Phases as horizontal bars on the project's time span, with a tick per month: a small Gantt chart, drawn with boxes, not SVG. */
export function gantt(protocol: StudyProtocol, locale: string, landscape?: string): string {
  const phases = ganttPhases(protocol);
  const times = phases.flatMap((p) => [Date.parse(p.startDate), Date.parse(p.endDate)]).filter((x) => !Number.isNaN(x));
  if (!phases.length || !times.length) return "";
  const min = Math.min(...times);
  const max = Math.max(...times);
  const span = Math.max(max - min, 1);
  const pct = (x: number) => (((x - min) / span) * 100).toFixed(2);
  const ticks: string[] = [];
  const d = new Date(min);
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + 1);
  const months = Math.round(span / (30.44 * 864e5));
  const every = months > 24 ? 6 : months > 12 ? 3 : 1;
  for (let i = 0; d.getTime() < max && i < 120; i++, d.setUTCMonth(d.getUTCMonth() + 1)) {
    if (d.getUTCMonth() % every) continue;
    ticks.push(`<span class="gantt-tick" style="left:${pct(d.getTime())}%"><span>${esc(d.toLocaleDateString(locale, { month: "short", year: d.getUTCMonth() === 0 || !ticks.length ? "2-digit" : undefined, timeZone: "UTC" }))}</span></span>`);
  }
  const rows = phases
    .map((p) => {
      const start = Date.parse(p.startDate);
      const end = Date.parse(p.endDate);
      if (Number.isNaN(start) || Number.isNaN(end)) return "";
      const width = Math.max(((end - start) / span) * 100, 1.5);
      const color = /^#[0-9a-f]{3,8}$/i.test(p.color) ? p.color : GROUP_HEX.conduct;
      return `<div class="gantt-row"><div class="gantt-name">${esc(p.name)}</div><div class="gantt-track"><span class="gantt-bar" style="left:${pct(start)}%;width:${width.toFixed(2)}%;background:${color}"></span></div></div>`;
    })
    .join("");
  return `<div class="figure gantt"${landscapeAttr(landscape)}>${rows}<div class="gantt-axis"><div></div><div class="gantt-ticks">${ticks.join("")}</div></div></div>`;
}
