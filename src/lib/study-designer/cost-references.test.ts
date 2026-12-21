import JSZip from "jszip";
import { describe, expect, it } from "vitest";
import {
  amountInput,
  costTableAsCopy,
  decimalInput,
  MAX_AMOUNT,
  parseDecimal,
  costTableAsReplacement,
  costTableFingerprint,
  duplicateCostTable,
  formatAmount,
  formatRate,
  matchesCostSearch,
  newCostRow,
  newCostTable,
  packCostTable,
  parseAmount,
  parseCostLibrary,
  parseRate,
  partitionCostImport,
  rateInput,
  readCostTable,
  rowCount,
  serializeCostLibrary,
  unpackCostTables,
  updateCostTable,
  type LibraryCostTable,
} from "./cost-references";

const NOW = new Date("2026-12-12T10:00:00Z");

/** A fictitious grid: every figure here is made up for the test. */
function grid(): LibraryCostTable {
  const entry = newCostTable({ fr: "Grille fictive", en: "Fictitious grid" }, "EUR", { now: NOW });
  entry.table.sources = [{ id: "s1", title: "Document fictif", url: "https://example.org/grid.pdf", date: "2026-01-01" }];
  entry.table.rows = [
    { id: "a", label: { fr: "Ingénieur de recherche" }, nature: "personnel", amount: 540000, per: "month", sourceId: "s1" },
    { id: "b", label: { fr: "Stockage" }, nature: "other", amount: 2500, per: "unit", unit: { fr: "To" } },
  ];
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

  it("refuses an amount that is not one rather than reading it as another", () => {
    // A decimal past the cent, groups that are not of three, a first group of 0.
    expect(parseAmount("0,023")).toBeNull();
    expect(parseAmount("1 234,567")).toBeNull();
    expect(parseAmount("1,2,3")).toBeNull();
    expect(parseAmount("12,34,5")).toBeNull();
    expect(parseAmount("1.234,5.6")).toBeNull();
    expect(parseAmount("12 34")).toBeNull();
    expect(parseAmount("-5")).toBeNull();
    expect(parseAmount("1e5")).toBeNull();
    // Past the cap (and past what a number holds to the cent).
    expect(parseAmount("99999999999999999")).toBeNull();
    expect(parseAmount("10 000 000 000")).toBe(MAX_AMOUNT);
    // Real groups, either mark, the browser's own spaces.
    expect(parseAmount("1 234 567,8")).toBe(123456780);
    expect(parseAmount("1.234.567,89")).toBe(123456789);
    expect(parseAmount("1\u202f234,56\u00a0€")).toBe(123456);
    expect(parseAmount("0,5")).toBe(50);
    expect(parseAmount(",5")).toBe(50);
    expect(parseAmount("12,")).toBe(1200);
  });

  it("reads a rate within bounds, never negative", () => {
    expect(parseRate("-1")).toBeNull();
    expect(parseRate("33.")).toBe(3300);
    expect(parseRate(".5")).toBe(50);
    expect(parseRate("33,333")).toBeNull();
    expect(parseRate("1,2,3")).toBeNull();
    expect(parseRate("99999999")).toBeNull();
  });

  it("reads a quantity or a duration in either language, groups and a lone decimal mark included", () => {
    expect(parseDecimal("0,5")).toBe(0.5);
    expect(parseDecimal(".5")).toBe(0.5);
    expect(parseDecimal("0,125")).toBe(0.125);
    expect(parseDecimal("1,234.5")).toBe(1234.5);
    expect(parseDecimal("1 234,5")).toBe(1234.5);
    expect(parseDecimal("12")).toBe(12);
    expect(parseDecimal("-1")).toBeNull();
    expect(parseDecimal("1,2,3")).toBeNull();
    expect(parseDecimal("1.2.3,4")).toBeNull();
    expect(parseDecimal("abc")).toBeNull();
    expect(parseDecimal("")).toBeNull();
    expect(decimalInput(0.5, "fr")).toBe("0,5");
    expect(decimalInput(0.5, "en")).toBe("0.5");
    expect(decimalInput(undefined, "fr")).toBe("");
  });
});

describe("cost tables", () => {
  it("start empty, at version 0.1.0", () => {
    const empty = newCostTable({ fr: "Plateformes" }, "USD", { now: NOW });
    expect(empty.table).toMatchObject({ currency: "USD", version: "0.1.0", rows: [], sources: [] });
    expect(rowCount(empty.table)).toBe(0);
  });

  it("hold rows of one shape: what, its nature, an amount per a period or a unit", () => {
    const table = grid().table;
    expect(rowCount(table)).toBe(2);
    expect(readCostTable(JSON.parse(JSON.stringify(table)))!.rows).toEqual(table.rows);
    // A new row follows the last one's nature and period; the first, a month of personnel.
    expect(newCostRow(table)).toMatchObject({ nature: "other", per: "unit", unit: { fr: "To" }, amount: 0, label: {} });
    expect(newCostRow({ rows: [] })).toMatchObject({ nature: "personnel", per: "month" });
  });

  it("read a table of before as rows: a salary grid's loaded monthly costs, unit costs, rates left out", () => {
    const older = readCostTable({
      ...grid().table,
      rows: undefined,
      salary: {
        period: "month",
        index100Value: 600000,
        rates: [
          { id: "r1", label: { fr: "Contractuel" }, rate: 3500 },
          { id: "r2", label: { fr: "Titulaire" }, rate: 5000 },
        ],
        rows: [
          { id: "a", profile: { fr: "Ingénieur" }, grade: "Classe normale", step: "1", index: 400, sourceId: "s1" },
          { id: "b", profile: { fr: "Technicien" }, gross: 210000 },
        ],
      },
      units: [{ id: "u1", item: { fr: "Mois de plateforme" }, category: "Plateforme", unit: { fr: "mois" }, cost: 120000 }],
      rates: [{ id: "x", label: { fr: "Frais de gestion" }, rate: 1000 }],
    })!;
    // 400 × 6 000,00 € / 100 / 12 = 2 000,00 € gross; loaded at 35 % and at 50 %.
    expect(older.rows.map((r) => [r.label.fr, r.nature, r.amount, r.per])).toEqual([
      ["Ingénieur — Classe normale 1 — Contractuel", "personnel", 270000, "month"],
      ["Ingénieur — Classe normale 1 — Titulaire", "personnel", 300000, "month"],
      ["Technicien — Contractuel", "personnel", 283500, "month"],
      ["Technicien — Titulaire", "personnel", 315000, "month"],
      ["Mois de plateforme", "other", 120000, "unit"],
    ]);
    expect(older.rows[0].sourceId).toBe("s1");
    expect(older.rows[4]).toMatchObject({ unit: { fr: "mois" }, note: "Plateforme" });
    expect(older).not.toHaveProperty("salary");
    expect(older).not.toHaveProperty("rates");
    // One status: the row keeps the profile's name alone; none: the gross as the cost.
    const one = readCostTable({ ...grid().table, rows: undefined, salary: { rates: [{ label: { fr: "CDD" }, rate: 4000 }], rows: [{ profile: { fr: "TEC" }, gross: 100000 }] } })!;
    expect(one.rows.map((r) => [r.label.fr, r.amount])).toEqual([["TEC", 140000]]);
    const none = readCostTable({ ...grid().table, rows: undefined, salary: { period: "year", rows: [{ profile: { fr: "TEC" }, gross: 1200000 }] } })!;
    expect(none.rows.map((r) => r.amount)).toEqual([100000]);
  });

  it("are changed in place, their version a number set by hand; a list of versions written before is not kept", () => {
    const entry = updateCostTable(grid(), { ...grid().table, version: "1.1.0" }, NOW);
    expect(entry.table.version).toBe("1.1.0");
    expect(entry).toEqual({ table: entry.table });
    const older = parseCostLibrary(JSON.stringify({ version: 1, tables: [{ table: entry.table, versions: [{ version: "1.0.0", publishedAt: "", table: grid().table }] }] }));
    expect(older).toEqual([{ table: entry.table }]);
  });

  it("are searched by name, organisation, sources and rows", () => {
    const entry = grid();
    entry.table.organization = { name: { fr: "CHU fictif" } };
    expect(matchesCostSearch(entry, "chu grille")).toBe(true);
    expect(matchesCostSearch(entry, "document fictif")).toBe(true);
    expect(matchesCostSearch(entry, "ingenieur")).toBe(true);
    expect(matchesCostSearch(entry, "inserm")).toBe(false);
  });

  it("are duplicated with an identity of their own, recording their source, at 0.1.0", () => {
    const source = { table: { ...grid().table, version: "1.0.0" } };
    const copy = duplicateCostTable(source, { fr: "Copie" }, { now: NOW });
    expect(copy.table).toMatchObject({ parentLineageId: source.table.lineageId, version: "0.1.0", name: { fr: "Copie" } });
    expect(copy.table.lineageId).not.toBe(source.table.lineageId);
    expect(copy.table.rows).toEqual(source.table.rows);
  });

  it("round-trip in storage; what is not a table is dropped, unknown values left out", () => {
    const entry = grid();
    expect(parseCostLibrary(serializeCostLibrary([entry]))).toEqual([entry]);
    expect(parseCostLibrary("{not json")).toEqual([]);
    expect(readCostTable({ ...entry.table, currency: "GBP" })).toBeNull();
    const read = readCostTable({ ...entry.table, validFrom: "1st of May", sources: [{ title: "" }, { title: "Décret", date: "2026-13" }, "x"] })!;
    expect(read.validFrom).toBeUndefined();
    // A source being written, untitled yet, is kept; a date that is not one is left out.
    expect(read.sources).toEqual([{ id: expect.any(String), title: "" }, { id: expect.any(String), title: "Décret" }]);
    // A row's amount is whole cents; an unknown nature or period reads as the default; a unit only with `unit`.
    expect(readCostTable({ ...entry.table, rows: [{ label: "x", amount: 12.6, nature: "?", per: "week", unit: { fr: "To" } }] })!.rows).toEqual([
      { id: expect.any(String), label: { en: "x" }, nature: "personnel", amount: 13, per: "month" },
    ]);
    // A negative amount from a file reads as 0, as a budget line's does.
    expect(readCostTable({ ...entry.table, rows: [{ label: "x", amount: -500 }] })!.rows[0].amount).toBe(0);
    // Who made it: the known fields that are text, nothing else.
    expect(readCostTable({ ...entry.table, createdByDetails: { firstName: "Ada", orcid: 3, script: { x: 1 } } })!.createdByDetails).toEqual({ firstName: "Ada" });
    expect(readCostTable({ ...entry.table, createdByDetails: { orcid: 3 } })).not.toHaveProperty("createdByDetails");
  });
});

describe("cost table files", () => {
  it("travel as Linkr's entity tree and come back under a new local id", async () => {
    const entry = { table: { ...grid().table, readme: { fr: "# Grille", en: "# Grid" }, version: "1.0.0" } };
    const [{ entry: back }] = await unpackCostTables(await packCostTable(entry, "1.1.0"));
    expect(back.table.id).not.toBe(entry.table.id);
    expect(back.table.version).toBe("1.0.0");
    expect(costTableFingerprint(back.table)).toBe(costTableFingerprint(entry.table));
    expect(back.table.lineageId).toBe(entry.table.lineageId);
    await expect(unpackCostTables(new Uint8Array([1, 2, 3]))).rejects.toThrow("not-a-cost-table");
  });

  it("carry their README's files in attachments/; one whose bytes are missing is left out", async () => {
    const chart = { id: "att-1", fileName: "grille.png", mimeType: "image/png", size: 3, description: "", createdAt: "2026-12-12" };
    const lost = { ...chart, id: "att-2", fileName: "perdu.pdf" };
    const entry = { table: { ...grid().table, readme: { fr: "![grille](attachments/grille.png)" }, attachments: [chart, lost] } };
    const data = await packCostTable(entry, "", new Map([["att-1", new Uint8Array([7, 8, 9])]]));
    const zip = await JSZip.loadAsync(data);
    expect(zip.file("attachments/grille.png")).not.toBeNull();
    const [read] = await unpackCostTables(data);
    expect(read.entry.table.attachments).toEqual([chart]);
    expect([...read.attachmentFiles.get("att-1")!]).toEqual([7, 8, 9]);
  });

  it("never store a file's bytes over those this browser keeps for something else", async () => {
    const chart = { id: "att-1", fileName: "grille.png", mimeType: "image/png", size: 3, description: "", createdAt: "2026-12-12" };
    const entry = { table: { ...grid().table, readme: { fr: "![grille](attachments/grille.png)" }, attachments: [chart] } };
    const data = await packCostTable(entry, "", new Map([["att-1", new Uint8Array([7, 8, 9])]]));
    const [read] = await unpackCostTables(data, new Set(["att-1"]));
    const [kept] = read.entry.table.attachments!;
    expect(kept.id).not.toBe("att-1");
    expect(kept.fileName).toBe("grille.png");
    expect(read.attachmentFiles.has("att-1")).toBe(false);
    expect([...read.attachmentFiles.get(kept.id)!]).toEqual([7, 8, 9]);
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

  it("make the same table twice in one file two tables, the second recording the first", () => {
    const one = grid();
    const twice = { table: { ...one.table, id: "again" } };
    const { fresh, conflicts } = partitionCostImport([], [one, twice]);
    expect(conflicts).toEqual([]);
    expect(fresh[0]).toBe(one);
    expect(fresh[1].table).toMatchObject({ parentLineageId: one.table.lineageId });
    expect(fresh[1].table.lineageId).not.toBe(one.table.lineageId);
    expect(fresh[1].table.id).not.toBe(one.table.id);
  });
});
