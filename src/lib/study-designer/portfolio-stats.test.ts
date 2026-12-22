import { describe, expect, it } from "vitest";
import type { ProtocolFacets } from "./portfolio-facets";
import { computeWidget, DEFAULT_DASHBOARDS, GRID, median, parseDashboards, periodKey, periodRange, placeWidgets, readLayout, serializeDashboards, widgetCsv, type PortfolioRow, type Widget } from "./portfolio-stats";
import { DEFAULT_PROTOCOL_STATUSES } from "./protocol-statuses";

const t = (key: string) => ({ "sd.stats.noValue": "None", "sd.fields.yes": "Yes", "sd.fields.no": "No" })[key] ?? key;
const ctx = { statuses: DEFAULT_PROTOCOL_STATUSES, lang: "en", t };

function row(id: string, over: Partial<ProtocolFacets> = {}, assignees: PortfolioRow["assignees"] = []): PortfolioRow {
  return {
    id,
    assignees,
    facets: {
      v: 1,
      name: id,
      status: "draft",
      history: [],
      createdAt: "2026-01-15T00:00:00Z",
      updatedAt: "2026-06-01T00:00:00Z",
      template: { id: "default", name: { fr: "Défaut", en: "Default" } },
      studyType: "",
      badges: [],
      fields: [],
      indicators: { variables: 0, conceptSets: 0, criteria: 0 },
      ...over,
    },
  };
}

const call = (value?: string[]) => ({ key: "tag:call", type: "choice" as const, label: { en: "Call" }, ...(value ? { value } : {}), options: { national: { en: "National" }, regional: { en: "Regional" } } });
const rows = [
  row("a", { status: "approved", badges: ["AAP::Datae", "AAP::Déposé"], fields: [call(["national"])], indicators: { variables: 4, conceptSets: 1, criteria: 2, budget: { total: 100000, currency: "EUR" } } }, [{ userId: 1, displayName: "Alice" }]),
  row("b", { status: "submitted", badges: ["aap::datae"], fields: [call(["regional"])], createdAt: "2026-07-03T00:00:00Z", history: [{ status: "submitted", at: "2026-08-01T00:00:00Z" }], indicators: { variables: 10, conceptSets: 0, criteria: 0, budget: { total: 300000, currency: "EUR" } } }, [
    { userId: 1, displayName: "Alice" },
    { userId: 2, displayName: "Bob" },
  ]),
  row("c", { status: "draft", fields: [call()], indicators: { variables: 1, conceptSets: 0, criteria: 0 } }),
];
const widget = (over: Partial<Widget>): Widget => ({ id: "w", title: {}, measure: { kind: "count" }, filters: {}, display: "bar", ...over });

describe("portfolio statistics", () => {
  it("count the protocols, by status in the statuses' order", () => {
    const r = computeWidget(widget({ groupBy: { kind: "status" } }), rows, ctx);
    expect(r.total).toBe(3);
    expect(r.groups.map((g) => [g.key, g.value])).toEqual([["draft", 1], ["submitted", 1], ["approved", 1]]);
  });

  it("put a protocol in each of its values' groups, those with none last", () => {
    const r = computeWidget(widget({ groupBy: { kind: "assignee" } }), rows, ctx);
    expect(r.groups.map((g) => [g.label, g.value])).toEqual([["Alice", 2], ["Bob", 1], ["None", 1]]);
    expect(r.total).toBe(3);
  });

  it("group a field across templates by its tag, and name a choice by its label", () => {
    const r = computeWidget(widget({ groupBy: { kind: "field", key: "tag:call" } }), rows, ctx);
    expect(r.groups.map((g) => [g.label, g.value])).toEqual([["National", 1], ["Regional", 1], ["None", 1]]);
  });

  it("keep the protocols carrying every badge asked, in any case", () => {
    expect(computeWidget(widget({ filters: { badges: ["AAP::Datae"] } }), rows, ctx).total).toBe(2);
    expect(computeWidget(widget({ filters: { badges: ["AAP::Datae", "aap::déposé"] } }), rows, ctx).total).toBe(1);
    const byCall = computeWidget(widget({ groupBy: { kind: "badge", category: "AAP" } }), rows, ctx);
    expect(byCall.groups.map((g) => [g.key, g.value])).toEqual([["datae", 2], ["déposé", 1], ["", 1]]);
  });

  it("filter by stage and by period, on the date a status was reached", () => {
    expect(computeWidget(widget({ filters: { stages: ["active"] } }), rows, ctx).total).toBe(2);
    expect(computeWidget(widget({ filters: { period: { date: "status:submitted", from: "2026-07-01", to: "2026-08-31" } } }), rows, ctx).total).toBe(1);
    expect(computeWidget(widget({ filters: { period: { date: "created", to: "2026-06-30" } } }), rows, ctx).total).toBe(2);
  });

  it("sum and take the median of an indicator; money says its currency", () => {
    const sum = computeWidget(widget({ measure: { kind: "sum", of: { indicator: "budget" } }, groupBy: { kind: "status" } }), rows, ctx);
    expect(sum.total).toBe(400000);
    expect(sum.currency).toBe("EUR");
    expect(sum.groups.find((g) => g.key === "draft")?.value).toBe(0);
    expect(computeWidget(widget({ measure: { kind: "median", of: { indicator: "variables" } } }), rows, ctx).total).toBe(4);
    expect(median([1, 2, 3, 4])).toBe(2.5);
    expect(median([])).toBe(0);
  });

  it("over time, give every period between the first and the last, the empty ones included", () => {
    const r = computeWidget(widget({ groupBy: { kind: "period", date: "created", unit: "quarter" }, display: "line" }), rows, ctx);
    expect(r.groups.map((g) => [g.key, g.value])).toEqual([["2026-Q1", 2], ["2026-Q2", 0], ["2026-Q3", 1]]);
    expect(periodKey("2026-12-05", "month")).toBe("2026-12");
    expect(periodRange("2026-11", "2027-02", "month")).toEqual(["2026-11", "2026-12", "2027-01", "2027-02"]);
  });

  it("put a number in its bins", () => {
    const n = (value: number) => ({ key: "n", type: "number" as const, label: {}, value });
    const many = [row("x", { fields: [n(5)] }), row("y", { fields: [n(50)] }), row("z", { fields: [n(500)] })];
    const r = computeWidget(widget({ groupBy: { kind: "field", key: "n", bins: [10, 100] } }), many, ctx);
    expect(r.groups.map((g) => [g.label, g.value])).toEqual([["< 10", 1], ["10 – 100", 1], ["≥ 100", 1]]);
  });

  it("split each group by a second dimension, and write it as CSV", () => {
    const r = computeWidget(widget({ groupBy: { kind: "field", key: "tag:call" }, splitBy: { kind: "stage" }, display: "table" }), rows, ctx);
    expect(r.split?.columns.map((c) => c.key)).toEqual(["open", "active"]);
    expect(r.split?.cells.national).toEqual({ open: 0, active: 1 });
    const csv = widgetCsv(r, { group: "Group", value: "Value", count: "Protocols", total: "Total" });
    expect(csv.split("\r\n")[0]).toBe("Group,sd.statuses.stage.open,sd.statuses.stage.active,Value");
    expect(csv).toContain("Total,3,3");
  });

  it("write a cell a spreadsheet would run as a formula as text", () => {
    const csv = widgetCsv({ total: 1, count: 1, groups: [{ key: "x", label: "=HYPERLINK(1)", value: 1, count: 1 }] }, { group: "G", value: "V", count: "C", total: "T" });
    expect(csv.split("\r\n")[1]).toBe("'=HYPERLINK(1),1,1");
  });

  it("read back the dashboards they write, dropping what is not a widget", () => {
    expect(parseDashboards(serializeDashboards(DEFAULT_DASHBOARDS))).toEqual(DEFAULT_DASHBOARDS);
    expect(parseDashboards(null)).toEqual(DEFAULT_DASHBOARDS);
    expect(parseDashboards("{")).toEqual(DEFAULT_DASHBOARDS);
    const raw = JSON.stringify([{ id: "d", title: { en: "Mine" }, widgets: [{ id: "w", groupBy: { kind: "nope" }, display: "bar" }, { nope: 1 }, { id: "w2", measure: { kind: "sum", of: { indicator: "budget" } }, groupBy: { kind: "period", date: "status:approved", unit: "year" }, filters: { badges: ["AAP::Datae", 3], period: { from: "2026-01-01", to: "bad" } } }] }]);
    const [d] = parseDashboards(raw);
    expect(d.widgets).toEqual([
      { id: "w", title: { fr: "", en: "" }, measure: { kind: "count" }, filters: {}, display: "number" },
      { id: "w2", title: { fr: "", en: "" }, measure: { kind: "sum", of: { indicator: "budget" } }, groupBy: { kind: "period", date: "status:approved", unit: "year" }, filters: { badges: ["AAP::Datae"], period: { date: "created", from: "2026-01-01" } }, display: "bar" },
    ]);
  });
});

describe("the dashboard's grid", () => {
  const widget = (id: string, display: Widget["display"], layout?: Widget["layout"]): Widget => ({ id, title: { fr: id, en: id }, measure: { kind: "count" }, filters: {}, display, ...(display === "number" ? {} : { groupBy: { kind: "status" } }), ...(layout ? { layout } : {}) });

  it("keeps a stored place and puts the others at the first free spot, at their display's size", () => {
    const placed = placeWidgets([widget("a", "bar", { x: 0, y: 0, w: 6, h: 9 }), widget("b", "number"), widget("c", "table")]);
    expect(placed.map((w) => w.layout)).toEqual([
      { x: 0, y: 0, w: 6, h: 9 },
      { x: 6, y: 0, w: 3, h: 4 },
      // Under the small one: the first row where six columns are free.
      { x: 6, y: 4, w: 6, h: 7 },
    ]);
  });

  it("brings a stored place back within the grid, and drops one it cannot read", () => {
    expect(readLayout({ x: 11, y: -3, w: 40, h: 1 })).toEqual({ x: 0, y: 0, w: GRID.cols, h: GRID.minH });
    expect(readLayout({ x: 10.4, y: 2, w: 4, h: 5 })).toEqual({ x: 8, y: 2, w: 4, h: 5 });
    expect(readLayout({ x: "1", y: 0, w: 4, h: 4 })).toBeUndefined();
    expect(readLayout(null)).toBeUndefined();
  });

  it("keeps the places through a save and a read", () => {
    const back = parseDashboards(serializeDashboards([...DEFAULT_DASHBOARDS]));
    expect(back[0].widgets.map((w) => w.layout)).toEqual(DEFAULT_DASHBOARDS[0].widgets.map((w) => w.layout));
  });
});
