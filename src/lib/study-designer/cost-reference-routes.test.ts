import { describe, expect, it } from "vitest";
import { costTableHref, resolveCostTable, tableParamOf } from "./cost-reference-routes";
import { newCostTable } from "./cost-references";

describe("cost reference addresses", () => {
  it("name a table by a short id, resolved back; the list has none", () => {
    const a = newCostTable("salary", { fr: "A" }, "EUR");
    const b = newCostTable("unit", { fr: "B" }, "EUR");
    const href = costTableHref("/cost-references", a, [a, b]);
    expect(href).toMatch(/^\/cost-references\?table=[0-9a-f]+$/);
    expect(resolveCostTable([a, b], tableParamOf(href))).toBe(a);
    expect(tableParamOf("/cost-references")).toBeNull();
    expect(resolveCostTable([a, b], "zzz")).toBeUndefined();
  });
});
