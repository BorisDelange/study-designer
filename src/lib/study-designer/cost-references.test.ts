import { describe, expect, it } from "vitest";
import {
  amountInput,
  COST_KINDS,
  costTableAsCopy,
  costTableAsReplacement,
  costTableFingerprint,
  currentCostVersion,
  duplicateCostTable,
  formatAmount,
  formatRate,
  hasUnpublishedCostChanges,
  loadedMonthlyCost,
  matchesCostSearch,
  monthlyGross,
  newCostTable,
  packCostTable,
  parseAmount,
  parseCostLibrary,
  parseRate,
  partitionCostImport,
  publishCostVersion,
  rateInput,
  readCostTable,
  rowCount,
  sectionInUse,
  sectionRowCount,
  serializeCostLibrary,
  unpackCostTables,
  updateCostTable,
  type LibraryCostTable,
  type SalaryGrid,
} from "./cost-references";

const NOW = new Date("2026-12-12T10:00:00Z");

/** A fictitious grid: every figure here is made up for the test. */
function grid(): LibraryCostTable {
  const entry = newCostTable({ fr: "Grille fictive", en: "Fictitious grid" }, "EUR", { now: NOW });
  entry.table.sources = [{ id: "s1", title: "Document fictif", url: "https://example.org/grid.pdf", date: "2026-01-01" }];
  entry.table.salary = {
    period: "month",
    index100Value: 600000,
    rates: [{ id: "r1", label: { fr: "Contractuel" }, rate: 3500 }],
    rows: [
      { id: "a", profile: { fr: "Ingénieur" }, grade: "Classe normale", step: "1", index: 400, sourceId: "s1" },
      { id: "b", profile: { fr: "Technicien" }, gross: 210000 },
    ],
  };
  return entry;
}

describe("money and rates", () => {
  it("reads amounts as typed in French or English, in cents", () => {
    expect(parseAmount("1 234,56")).toBe(123456);
    expect(parseAmount("1234.5")).toBe(123450);
    expect(parseAmount("1,234.56")).toBe(123456);
    expect(parseAmount("1.234")).toBe(123400);
    expect(parseAmount("12 €")).toBe(1200);
    expect(parseAmount("")).toBeNull();
    expect(parseAmount("abc")).toBeNull();
    expect(amountInput(123456, "fr")).toBe("1234,56");
    expect(amountInput(123456, "en")).toBe("1234.56");
  });

  it("writes amounts with their currency, and rates as percentages", () => {
    expect(formatAmount(123456, "EUR", "fr").replace(/\s/g, " ")).toBe("1 234,56 €");
    expect(formatAmount(123456, "USD", "en")).toBe("US$1,234.56");
    expect(parseRate("33,98 %")).toBe(3398);
    expect(parseRate("10")).toBe(1000);
    expect(parseRate("x")).toBeNull();
    expect(formatRate(3398, "en")).toBe("33.98%");
    expect(rateInput(3398, "fr")).toBe("33,98");
  });

  it("computes the monthly gross from an index or as typed, and the loaded cost, in whole cents", () => {
    const g = grid().table.salary as SalaryGrid;
    // 400 × 6 000,00 € / 100 / 12 = 2 000,00 €
    expect(monthlyGross(g.rows[0], g)).toBe(200000);
    expect(monthlyGross(g.rows[1], g)).toBe(210000);
    expect(monthlyGross(g.rows[1], { ...g, period: "year" })).toBe(17500);
    expect(monthlyGross({ id: "x", profile: {} }, g)).toBeNull();
    expect(loadedMonthlyCost(200000, 3500)).toBe(270000);
    expect(loadedMonthlyCost(100001, 3398)).toBe(133981);
  });
});

describe("cost tables", () => {
  it("start empty in every section, at version 0.1.0, unpublished", () => {
    const empty = newCostTable({ fr: "Plateformes" }, "USD", { now: NOW });
    expect(empty.table).toMatchObject({ currency: "USD", version: "0.1.0", salary: { period: "month", rates: [], rows: [] }, units: [], rates: [], sources: [] });
    expect(COST_KINDS.filter((k) => sectionInUse(empty.table, k))).toEqual([]);
    expect(hasUnpublishedCostChanges(empty)).toBe(true);
  });

  it("hold rows of every kind at once, counted together", () => {
    const table = grid().table;
    table.units = [{ id: "u1", item: { fr: "Mois de plateforme" }, unit: { fr: "mois" }, cost: 120000 }];
    table.rates = [{ id: "r1", label: { fr: "Frais de gestion" }, rate: 1000, appliesTo: {} }];
    expect(rowCount(table)).toBe(4);
    expect(COST_KINDS.map((k) => sectionRowCount(table, k))).toEqual([2, 1, 1]);
    expect(COST_KINDS.filter((k) => sectionInUse(table, k))).toEqual(["salary", "unit", "rate"]);
    // A salary grid with its settings and no row yet is in use.
    const settingsOnly = newCostTable({ fr: "Grille" }, "EUR").table;
    settingsOnly.salary.index100Value = 600000;
    expect(sectionInUse(settingsOnly, "salary")).toBe(true);
    const back = readCostTable(JSON.parse(JSON.stringify(table)))!;
    expect(back.units).toEqual(table.units);
    expect(back.rates).toEqual(table.rates);
  });

  it("publish versions: the draft goes on, a change shows as unpublished, a version is never reused", () => {
    let entry = publishCostVersion(grid(), "1.0.0", NOW);
    expect(currentCostVersion(entry).version).toBe("1.0.0");
    expect(hasUnpublishedCostChanges(entry)).toBe(false);
    entry = updateCostTable(entry, { ...entry.table, salary: { ...entry.table.salary, index100Value: 610000 } }, NOW);
    expect(hasUnpublishedCostChanges(entry)).toBe(true);
    expect(currentCostVersion(entry).salary?.index100Value).toBe(600000);
    expect(() => publishCostVersion(entry, "1.0.0")).toThrow();
    expect(() => publishCostVersion(entry, "1.1")).toThrow();
  });

  it("are searched by name, organisation and sources", () => {
    const entry = grid();
    entry.table.organization = { name: { fr: "CHU fictif" } };
    expect(matchesCostSearch(entry, "chu grille")).toBe(true);
    expect(matchesCostSearch(entry, "document fictif")).toBe(true);
    expect(matchesCostSearch(entry, "inserm")).toBe(false);
  });

  it("are duplicated with an identity of their own, recording their source, without versions", () => {
    const source = publishCostVersion(grid(), "1.0.0", NOW);
    const copy = duplicateCostTable(source, { fr: "Copie" }, { now: NOW });
    expect(copy.versions).toEqual([]);
    expect(copy.table).toMatchObject({ parentLineageId: source.table.lineageId, version: "0.1.0", name: { fr: "Copie" } });
    expect(copy.table.lineageId).not.toBe(source.table.lineageId);
    expect(copy.table.salary).toEqual(source.table.salary);
  });

  it("round-trip in storage; what is not a table is dropped, unknown values left out", () => {
    const entry = publishCostVersion(grid(), "1.0.0", NOW);
    expect(parseCostLibrary(serializeCostLibrary([entry]))).toEqual([entry]);
    expect(parseCostLibrary("{not json")).toEqual([]);
    // A table written when tables had a kind reads as one without it, every section read.
    const older = readCostTable({ ...entry.table, kind: "salary", units: undefined, rates: undefined })!;
    expect(older).not.toHaveProperty("kind");
    expect(older).toMatchObject({ units: [], rates: [], salary: { rows: entry.table.salary.rows } });
    expect(readCostTable({ ...entry.table, currency: "GBP" })).toBeNull();
    const read = readCostTable({ ...entry.table, validFrom: "1st of May", sources: [{ title: "" }, { title: "Décret", date: "2026-13" }, "x"] })!;
    expect(read.validFrom).toBeUndefined();
    // A source being written, untitled yet, is kept; a date that is not one is left out.
    expect(read.sources).toEqual([{ id: expect.any(String), title: "" }, { id: expect.any(String), title: "Décret" }]);
    // A row's numbers are whole: cents and basis points.
    expect(readCostTable({ ...entry.table, salary: { rows: [{ gross: 12.6, index: "400" }], rates: [{ rate: 33.98 }] } })!.salary).toMatchObject({
      period: "month",
      rows: [{ gross: 13 }],
      rates: [{ rate: 34 }],
    });
  });
});

describe("cost table files", () => {
  it("travel as Linkr's entity tree and come back under a new local id", async () => {
    const entry = publishCostVersion({ ...grid(), table: { ...grid().table, readme: "# Grille" } }, "1.0.0", NOW);
    const [back] = await unpackCostTables(await packCostTable(entry, "1.1.0"));
    expect(back.table.id).not.toBe(entry.table.id);
    expect(back.versions[0].table.id).toBe(back.table.id);
    expect(costTableFingerprint(back.table)).toBe(costTableFingerprint(entry.table));
    expect(back.table.lineageId).toBe(entry.table.lineageId);
    await expect(unpackCostTables(new Uint8Array([1, 2, 3]))).rejects.toThrow("not-a-cost-table");
  });

  it("are recognized by lineage on import: Replace keeps the local id, Keep both records its source", () => {
    const here = grid();
    const incoming = { ...here, table: { ...here.table, id: "other", name: { fr: "Grille 2027" } } };
    const { fresh, conflicts } = partitionCostImport([here], [incoming, newCostTable({ fr: "Frais" }, "EUR")]);
    expect(conflicts).toEqual([{ incoming, existing: here }]);
    expect(fresh).toHaveLength(1);
    expect(costTableAsReplacement(incoming, here).table).toMatchObject({ id: here.table.id, name: { fr: "Grille 2027" } });
    const copy = costTableAsCopy(incoming, { fr: "copie", en: "copy" });
    expect(copy.table).toMatchObject({ parentLineageId: here.table.lineageId, name: { fr: "Grille 2027 (copie)" } });
    expect(copy.table.lineageId).not.toBe(here.table.lineageId);
  });
});
