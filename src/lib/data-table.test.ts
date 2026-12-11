import { describe, expect, it } from "vitest";
import { clampPage, compareCells, filterRows, nextSorting, pageCountOf, pageRows, parseColumnVisibility, sortRows } from "./data-table";

describe("nextSorting", () => {
  it("goes ascending, descending, then off", () => {
    const asc = nextSorting(null, "name");
    expect(asc).toEqual({ columnId: "name", desc: false });
    const desc = nextSorting(asc, "name");
    expect(desc).toEqual({ columnId: "name", desc: true });
    expect(nextSorting(desc, "name")).toBeNull();
  });

  it("starts over on another column", () => {
    expect(nextSorting({ columnId: "name", desc: true }, "code")).toEqual({ columnId: "code", desc: false });
  });
});

describe("sortRows", () => {
  const rows = [{ v: "b" }, { v: "" }, { v: "a10" }, { v: "a9" }];

  it("sorts text naturally and keeps empty values last", () => {
    expect(sortRows(rows, (r) => r.v, false).map((r) => r.v)).toEqual(["a9", "a10", "b", ""]);
    expect(sortRows(rows, (r) => r.v, true).map((r) => r.v)).toEqual(["b", "a10", "a9", ""]);
  });

  it("sorts numbers and booleans by value", () => {
    expect(compareCells(2, 10)).toBeLessThan(0);
    expect(sortRows([{ f: true }, { f: false }], (r) => r.f, false).map((r) => r.f)).toEqual([false, true]);
  });

  it("does not touch the input", () => {
    const copy = [...rows];
    sortRows(rows, (r) => r.v, false);
    expect(rows).toEqual(copy);
  });
});

describe("filterRows", () => {
  const rows = ["Hémoglobine glyquée", "Heart rate", "Systolic blood pressure"];

  it("matches every word, in any order, accents and case aside", () => {
    expect(filterRows(rows, (r) => r, "GLYQUEE hemo")).toEqual(["Hémoglobine glyquée"]);
    expect(filterRows(rows, (r) => r, "pressure blood")).toEqual(["Systolic blood pressure"]);
  });

  it("keeps every row for an empty filter", () => {
    expect(filterRows(rows, (r) => r, "  ")).toEqual(rows);
  });
});

describe("parseColumnVisibility", () => {
  const defaults = { name: true, code: true, klass: false };

  it("returns the defaults when nothing is stored or the value is unreadable", () => {
    expect(parseColumnVisibility(null, defaults)).toEqual(defaults);
    expect(parseColumnVisibility("{not json", defaults)).toEqual(defaults);
    expect(parseColumnVisibility("[true]", defaults)).toEqual(defaults);
    expect(parseColumnVisibility("null", defaults)).toEqual(defaults);
  });

  it("applies stored booleans over the defaults", () => {
    expect(parseColumnVisibility('{"code":false,"klass":true}', defaults)).toEqual({ name: true, code: false, klass: true });
  });

  it("ignores unknown columns and values that are not booleans", () => {
    expect(parseColumnVisibility('{"gone":false,"name":"no","code":0}', defaults)).toEqual(defaults);
  });
});

describe("paging", () => {
  const rows = Array.from({ length: 23 }, (_, i) => i);

  it("counts the pages, one at least, one when there is no page size", () => {
    expect(pageCountOf(23, 10)).toBe(3);
    expect(pageCountOf(20, 10)).toBe(2);
    expect(pageCountOf(0, 10)).toBe(1);
    expect(pageCountOf(23)).toBe(1);
  });

  it("gives a page's rows, the last one short, every row without a page size", () => {
    expect(pageRows(rows, 0, 10)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(pageRows(rows, 2, 10)).toEqual([20, 21, 22]);
    expect(pageRows(rows, 0)).toHaveLength(23);
  });

  it("brings a page past the end back to the last one", () => {
    expect(clampPage(5, 23, 10)).toBe(2);
    expect(clampPage(-1, 23, 10)).toBe(0);
    expect(pageRows(rows, 9, 10)).toEqual([20, 21, 22]);
  });
});
