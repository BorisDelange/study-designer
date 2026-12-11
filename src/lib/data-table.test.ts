import { describe, expect, it } from "vitest";
import { compareCells, filterRows, nextSorting, parseColumnVisibility, sortRows } from "./data-table";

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
