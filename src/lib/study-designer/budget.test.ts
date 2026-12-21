import { describe, expect, it } from "vitest";
import {
  budgetTotals,
  defaultBudgetConfig,
  flatSections,
  lineFromCostRow,
  lineTotal,
  readBudget,
  readBudgetConfig,
  ruleRate,
  sectionIds,
  sharesComplete,
  splitAmount,
  type BudgetConfig,
  type BudgetLine,
  type ProtocolBudget,
} from "./budget";

/** A call's headings, made up: Titre I (two sub-sections), Titre II; management fees on Titre I, capped at 10 %. */
const CONFIG: BudgetConfig = {
  currency: "EUR",
  sections: [
    {
      id: "t1",
      label: { fr: "Titre I" },
      children: [
        { id: "t1-perm", label: { fr: "Permanents" } },
        { id: "t1-temp", label: { fr: "Non permanents" } },
      ],
    },
    { id: "t2", label: { fr: "Titre II" } },
  ],
  rules: [
    { id: "fees", label: { fr: "Frais de gestion" }, rate: 800, max: 1000, editable: true, base: ["t1"] },
    { id: "overheads", label: { fr: "Frais de structure" }, rate: 500, base: [] },
  ],
};

const line = (over: Partial<BudgetLine>): BudgetLine => ({ id: Math.random().toString(36).slice(2), sectionId: "t2", label: { fr: "x" }, nature: "other", amount: 0, per: "once", quantity: 1, organizations: [], ...over });

const CHU = { lineageId: "chu", name: { fr: "CHU" } };
const UNIV = { lineageId: "univ", name: { fr: "Université" } };

describe("budget lines", () => {
  it("cost their amount × quantity (or share of time) × periods, in whole cents", () => {
    // A half-time engineer for 12 months at 5 668,00 € a month.
    expect(lineTotal({ amount: 566800, quantity: 0.5, duration: 12, per: "month" })).toBe(3400800);
    // 3 TB at 25,50 € each: no periods for a unit.
    expect(lineTotal({ amount: 2550, quantity: 3, duration: 99, per: "unit" })).toBe(7650);
    expect(lineTotal({ amount: 30000, quantity: 1, per: "once" })).toBe(30000);
    // A period without a duration yet costs nothing.
    expect(lineTotal({ amount: 120000, quantity: 1, per: "year" })).toBe(0);
  });

  it("are made from a cost reference row, its values copied with where they come from", () => {
    const l = lineFromCostRow({ id: "r1", label: { fr: "Ingénieur" }, nature: "personnel", amount: 566800, per: "month" }, { lineageId: "grid", version: "1.2.0" }, "t1-perm");
    expect(l).toMatchObject({ sectionId: "t1-perm", label: { fr: "Ingénieur" }, nature: "personnel", amount: 566800, per: "month", quantity: 1, duration: 12, source: { tableLineageId: "grid", version: "1.2.0", rowId: "r1" } });
    const unit = lineFromCostRow({ id: "r2", label: { fr: "Stockage" }, nature: "other", amount: 2550, per: "unit", unit: { fr: "To" } }, { lineageId: "grid", version: "1.2.0" }, "t2");
    expect(unit).toMatchObject({ unit: { fr: "To" } });
    expect(unit).not.toHaveProperty("duration");
  });

  it("are split among organisations in equal shares or shares typed, cent for cent", () => {
    expect(splitAmount(1000, [{}, {}, {}])).toEqual([334, 333, 333]);
    expect(splitAmount(1000, [{ share: 6000 }, { share: 4000 }])).toEqual([600, 400]);
    // One typed, the others share what is left.
    expect(splitAmount(1000, [{ share: 5000 }, {}, {}])).toEqual([500, 250, 250]);
    expect(splitAmount(1000, [])).toEqual([]);
    expect(sharesComplete([{}, {}])).toBe(true);
    expect(sharesComplete([{ share: 6000 }, { share: 4000 }])).toBe(true);
    expect(sharesComplete([{ share: 6000 }, { share: 3000 }])).toBe(false);
    expect(sharesComplete([{ share: 6000 }, {}])).toBe(true);
    expect(sharesComplete([{ share: 8000 }, { share: 3000 }])).toBe(false);
  });
});

/** Lines in Titre I and II, and one in a section gone. */
const budget: ProtocolBudget = {
  rates: { fees: 1500 },
  lines: [
    line({ sectionId: "t1-perm", nature: "personnel", amount: 500000, per: "month", quantity: 0.5, duration: 12, organizations: [CHU] }), // 30 000,00
    line({ sectionId: "t1-temp", nature: "personnel", amount: 300000, per: "month", quantity: 1, duration: 10, organizations: [CHU, UNIV] }), // 30 000,00
    line({ sectionId: "t2", amount: 100000, per: "once", quantity: 1, organizations: [UNIV] }), // 1 000,00
    line({ sectionId: "gone", amount: 5000, per: "once", quantity: 2 }), // 100,00, in a section the template dropped
  ],
};

describe("budget totals", () => {

  it("give each section its total, its sub-sections' included, and every line's", () => {
    const totals = budgetTotals(CONFIG, budget);
    expect(totals.sections.get("t1-perm")).toBe(3000000);
    expect(totals.sections.get("t1-temp")).toBe(3000000);
    expect(totals.sections.get("t1")).toBe(6000000);
    expect(totals.sections.get("t2")).toBe(100000);
    expect(totals.unsorted).toBe(10000);
    expect(totals.direct).toBe(6110000);
  });

  it("apply each rule's rate to the sections it names (the protocol's, within the cap), then add them up", () => {
    const totals = budgetTotals(CONFIG, budget);
    // Fees: 15 % asked, capped at 10 %, on Titre I only.
    expect(totals.rules[0]).toMatchObject({ rate: 1000, base: 6000000, amount: 600000 });
    // Overheads: not editable, 5 % of everything.
    expect(totals.rules[1]).toMatchObject({ rate: 500, base: 6110000, amount: 305500 });
    expect(totals.total).toBe(6110000 + 600000 + 305500);
    expect(ruleRate(CONFIG.rules[0], { rates: {} })).toBe(800);
    expect(ruleRate(CONFIG.rules[1], { rates: { overheads: 2000 } })).toBe(500);
  });

  it("give each organisation its share of lines and rules, adding up to the whole", () => {
    const totals = budgetTotals(CONFIG, budget);
    const byKey = Object.fromEntries(totals.organizations.map((o) => [o.key, o]));
    expect(byKey.chu.direct).toBe(3000000 + 1500000);
    expect(byKey.univ.direct).toBe(1500000 + 100000);
    // The lines naming no organisation come last.
    expect(totals.organizations.at(-1)).toMatchObject({ key: "", direct: 10000 });
    expect(totals.organizations.reduce((n, o) => n + o.total, 0)).toBe(totals.total);
  });

  it("are empty for an empty budget", () => {
    const totals = budgetTotals(defaultBudgetConfig(), { lines: [], rates: {} });
    expect(totals).toMatchObject({ direct: 0, total: 0, unsorted: 0, organizations: [] });
    expect([...totals.sections.values()]).toEqual([]);
  });

  it("apply a rule on the total so far: every line and the rules before it, per organisation", () => {
    const withFee: ProtocolBudget = { ...budget, rules: [{ id: "file", label: { fr: "Frais de dossier" }, rate: 200, base: [], onTotal: true }] };
    const totals = budgetTotals(CONFIG, withFee);
    const before = 6110000 + 600000 + 305500;
    expect(totals.rules.map((r) => r.rule.id)).toEqual(["fees", "overheads", "file"]);
    expect(totals.rules[2].base).toBe(before);
    // 2 % of the total so far, rounded once, shared among the organisations.
    expect(totals.rules[2].amount).toBe(Math.round(before * 0.02));
    expect(totals.total).toBe(before + totals.rules[2].amount);
    expect(totals.organizations.reduce((n, o) => n + o.total, 0)).toBe(totals.total);
  });
});

describe("a protocol's own layout", () => {
  it("starts from the template's sections, then keeps its own; its rules come after the template's, at their own rate", async () => {
    const { budgetLayout } = await import("./budget");
    expect(budgetLayout(CONFIG, {}).sections).toBe(CONFIG.sections);
    const own = [{ id: "mine", label: { fr: "Missions" } }];
    expect(budgetLayout(CONFIG, { sections: own }).sections).toBe(own);
    expect(budgetLayout(CONFIG, { sections: [] }).sections).toEqual([]);
    const rules = budgetLayout(CONFIG, { rules: [{ id: "file", label: {}, rate: 300, max: 100, editable: true, base: [] }, { id: "fees", label: {}, rate: 1, base: [] }] }).rules;
    // A protocol's rule has no cap nor switch; one reusing a template rule's id is left out.
    expect(rules.map((r) => r.id)).toEqual(["fees", "overheads", "file"]);
    expect(rules[2]).toEqual({ id: "file", label: {}, rate: 300, base: [] });
    const totals = budgetTotals(CONFIG, { lines: [line({ sectionId: "mine", amount: 1000, per: "once", quantity: 1 })], rates: {}, sections: own });
    expect(totals.sections.get("mine")).toBe(1000);
    expect(totals.unsorted).toBe(0);
  });

  it("moves a section among its siblings, removes one with its lines, moves a line", async () => {
    const { moveBudgetSectionTo, removeProtocolSection, moveBudgetLine } = await import("./budget");
    expect(moveBudgetSectionTo(CONFIG.sections, "t2", "t1").map((s) => s.id)).toEqual(["t2", "t1"]);
    expect(moveBudgetSectionTo(CONFIG.sections, "t1-temp", "t1-perm")[0].children?.map((s) => s.id)).toEqual(["t1-temp", "t1-perm"]);
    // Not siblings: unchanged.
    expect(sectionIds(moveBudgetSectionTo(CONFIG.sections, "t1-temp", "t2"))).toEqual(sectionIds(CONFIG.sections));
    const withRule: ProtocolBudget = { ...budget, rules: [{ id: "x", label: {}, rate: 100, base: ["t1-perm", "t2"] }] };
    const removed = removeProtocolSection(CONFIG, withRule, "t1");
    expect(sectionIds(removed.sections!)).toEqual(["t2"]);
    expect(removed.lines.map((l) => l.sectionId)).toEqual(["t2", "gone"]);
    expect(removed.rules![0].base).toEqual(["t2"]);
    const [a, b, c] = budget.lines.map((l) => l.id);
    expect(moveBudgetLine(budget, c, a).lines.map((l) => l.id).slice(0, 3)).toEqual([c, a, b]);
    expect(moveBudgetLine(budget, a, "nowhere")).toBe(budget);
  });
});

describe("budget settings and data from outside", () => {
  it("read a template's settings safely: unique section ids, rules naming known sections", () => {
    const read = readBudgetConfig({
      currency: "GBP",
      sections: [{ id: "a", label: "A", children: [{ id: "a1", label: { fr: "A1" } }, { id: "a", label: "twice" }] }, { id: "bad id" }, "x"],
      rules: [{ id: "r", label: "R", rate: 1000.4, max: -1, editable: "yes", base: ["a1", "nowhere"] }, { id: "r" }],
    });
    expect(read.currency).toBe("EUR");
    expect(sectionIds(read.sections)).toEqual(["a", "a1"]);
    expect(flatSections(read.sections).map((x) => x.depth)).toEqual([0, 1]);
    expect(read.rules).toEqual([{ id: "r", label: { fr: "R", en: "R" }, rate: 1000, base: ["a1"] }]);
    expect(readBudgetConfig(undefined)).toEqual(defaultBudgetConfig());
  });

  it("read a protocol's budget safely, round-tripping what it wrote", () => {
    const budget: ProtocolBudget = { rates: { fees: 900 }, lines: [line({ sectionId: "t2", amount: 1234, per: "unit", unit: { fr: "To" }, quantity: 2.5, organizations: [{ ...CHU, share: 6000 }], note: "n" })] };
    expect(readBudget(JSON.parse(JSON.stringify(budget)))).toEqual(budget);
    const odd = readBudget({ lines: [{ amount: -5, per: "week", quantity: "2", duration: 3, organizations: [{ name: "X", share: -1 }] }], rates: { a: "1", b: 200 } });
    expect(odd.lines[0]).toMatchObject({ amount: 0, per: "month", quantity: 1, duration: 3, nature: "other", organizations: [{ name: { fr: "X", en: "X" } }] });
    expect(odd.rates).toEqual({ b: 200 });
    expect(readBudget(null)).toEqual({ lines: [], rates: {} });
    // Its own sections and rules (a rule on the total names no section).
    const own = readBudget({ lines: [], rates: {}, sections: [{ id: "m", label: "M" }], rules: [{ id: "f", label: "F", rate: 200, onTotal: true, base: ["m"], editable: true }] });
    expect(own.sections).toEqual([{ id: "m", label: { fr: "M", en: "M" } }]);
    expect(own.rules).toEqual([{ id: "f", label: { fr: "F", en: "F" }, rate: 200, base: [], onTotal: true }]);
    expect(readBudget({ lines: [], rates: {}, sections: [] }).sections).toEqual([]);
  });
});

describe("editing a budget's sections", () => {
  it("adds, renames, moves and removes sections, nested freely; a rule no longer names a removed one", async () => {
    const { addBudgetSection, renameBudgetSection, moveBudgetSection, removeBudgetSection } = await import("./budget");
    const top = addBudgetSection(CONFIG.sections, null, { fr: "Titre III" });
    expect(top.sections.map((s) => s.id)).toEqual(["t1", "t2", top.id]);
    const sub = addBudgetSection(top.sections, "t1-perm", { fr: "Coordination" });
    expect(sectionIds(sub.sections)).toEqual(["t1", "t1-perm", sub.id, "t1-temp", "t2", top.id]);
    expect(flatSections(sub.sections).find((x) => x.section.id === sub.id)?.depth).toBe(2);
    expect(renameBudgetSection(sub.sections, "t2", { fr: "Fonctionnement" }).find((s) => s.id === "t2")?.label).toEqual({ fr: "Fonctionnement" });
    expect(moveBudgetSection(sub.sections, "t1-temp", -1)[0].children?.map((s) => s.id)).toEqual(["t1-temp", "t1-perm"]);
    expect(moveBudgetSection(sub.sections, "t1", -1).map((s) => s.id)).toEqual(["t1", "t2", top.id]);
    const removed = removeBudgetSection({ ...CONFIG, rules: [{ ...CONFIG.rules[0], base: ["t1-perm", "t2"] }] }, "t1");
    expect(sectionIds(removed.sections)).toEqual(["t2"]);
    expect(removed.rules[0].base).toEqual(["t2"]);
  });
});

describe("caps on the template's sections", () => {
  it("are read from a template only, an amount, a share of the total or of the direct costs", () => {
    const read = readBudgetConfig({ sections: [{ id: "eq", label: "Équipement", cap: { amount: 5000000, share: 1500, of: "weird" } }, { id: "x", cap: { amount: -1 } }] });
    expect(read.sections[0].cap).toEqual({ amount: 5000000, share: 1500, of: "total" });
    expect(read.sections[1]).not.toHaveProperty("cap");
    expect(readBudget({ lines: [], rates: {}, sections: [{ id: "eq", cap: { amount: 1 } }] }).sections?.[0]).not.toHaveProperty("cap");
  });

  it("say how much each capped section takes, and whether it goes over", async () => {
    const { budgetCapChecks } = await import("./budget");
    const capped: BudgetConfig = { ...CONFIG, sections: [{ ...CONFIG.sections[0], cap: { share: 9000, of: "direct" } }, { ...CONFIG.sections[1], cap: { amount: 50000, share: 1000 } }] };
    const checks = budgetCapChecks(capped, budget);
    // Titre I: 60 000 of 61 100 direct (98,2 %), over 90 %.
    expect(checks[0]).toMatchObject({ sectionId: "t1", total: 6000000, share: 9820, overShare: true, overAmount: false });
    // Titre II: 1 000 over 500; 1 000 of the total, under 10 %.
    expect(checks[1]).toMatchObject({ sectionId: "t2", total: 100000, overAmount: true, overShare: false });
    // A section the protocol deleted is not checked.
    expect(budgetCapChecks(capped, { ...budget, sections: [CONFIG.sections[0]] }).map((c) => c.sectionId)).toEqual(["t1"]);
  });
});

describe("updates from the cost references", () => {
  const row = { id: "r1", label: { fr: "Ingénieur" }, nature: "personnel" as const, amount: 500000, per: "month" as const };
  const taken = { ...lineFromCostRow(row, { lineageId: "grid", version: "1.2.0" }, "t1-perm"), quantity: 0.5, label: { fr: "Ingénieur de recherche" }, organizations: [CHU] };

  it("list the lines whose table has a newer version, what changes, the rest kept", async () => {
    const { budgetUpdates, applyBudgetUpdates } = await import("./budget");
    const b: ProtocolBudget = { rates: {}, lines: [taken, line({})] };
    expect(budgetUpdates(b, [{ lineageId: "grid", version: "1.2.0", rows: [row] }])).toEqual([]);
    expect(budgetUpdates(b, [{ lineageId: "other", version: "9.0.0", rows: [row] }])).toEqual([]);
    const [u] = budgetUpdates(b, [{ lineageId: "grid", version: "1.10.0", rows: [{ ...row, amount: 525000 }] }]);
    expect(u.changes).toEqual(["amount"]);
    expect(u.next).toMatchObject({ amount: 525000, label: { fr: "Ingénieur de recherche" }, quantity: 0.5, duration: 12, organizations: [CHU], source: { version: "1.10.0" } });
    const applied = applyBudgetUpdates(b, [u]);
    expect(applied.lines[0].amount).toBe(525000);
    expect(applied.lines[1]).toBe(b.lines[1]);
    // The same values: only the version moves on.
    expect(budgetUpdates(b, [{ lineageId: "grid", version: "2.0.0", rows: [row] }])[0].changes).toEqual([]);
  });

  it("see a table edited at the same version, not a line edited by hand; once applied, nothing left to update", async () => {
    const { budgetUpdates, applyBudgetUpdates } = await import("./budget");
    const b: ProtocolBudget = { rates: {}, lines: [taken] };
    const edited = [{ lineageId: "grid", version: "1.2.0", rows: [{ ...row, amount: 510000 }] }];
    const [u] = budgetUpdates(b, edited);
    expect(u.next.amount).toBe(510000);
    // The line's own amount changed, the table not: no update.
    expect(budgetUpdates({ lines: [{ ...taken, amount: 450000 }] }, [{ lineageId: "grid", version: "1.2.0", rows: [row] }])).toEqual([]);
    expect(budgetUpdates(applyBudgetUpdates(b, [u]), edited)).toEqual([]);
    // A line kept before the copied values were: compared with its own values.
    const { copied: _c, ...old } = taken.source!;
    expect(budgetUpdates({ lines: [{ ...taken, source: old }] }, edited)).toHaveLength(1);
    // Kept across a reload.
    expect(readBudget(JSON.parse(JSON.stringify(b))).lines[0].source).toEqual(taken.source);
    // A row gone at the same version: nothing to say until a newer version.
    expect(budgetUpdates(b, [{ lineageId: "grid", version: "1.2.0", rows: [] }])).toEqual([]);
  });

  it("follow a new period, and say when the newer version no longer has the row", async () => {
    const { budgetUpdates, applyBudgetUpdates } = await import("./budget");
    const b: ProtocolBudget = { rates: {}, lines: [taken] };
    const [once] = budgetUpdates(b, [{ lineageId: "grid", version: "2.0.0", rows: [{ ...row, nature: "other", per: "once" }] }]);
    expect(once.changes).toEqual(["per", "nature"]);
    expect(once.next).not.toHaveProperty("duration");
    const [gone] = budgetUpdates(b, [{ lineageId: "grid", version: "2.0.0", rows: [] }]);
    expect(gone.row).toBeNull();
    expect(applyBudgetUpdates(b, [gone])).toEqual(b);
  });
});

describe("a rule whose sections are removed", () => {
  const titleOnly: BudgetConfig = { ...CONFIG, rules: [{ id: "fees", label: { fr: "Frais de gestion" }, rate: 1000, base: ["t1"] }] };

  it("applies to nothing once its only section is gone, never to every line", async () => {
    const { removeBudgetSection, removeProtocolSection, appliesToSections } = await import("./budget");
    const removed = removeBudgetSection(titleOnly, "t1");
    expect(removed.rules[0]).toMatchObject({ base: [], onSections: true });
    expect(appliesToSections(removed.rules[0])).toBe(true);
    expect(budgetTotals(removed, budget).rules[0]).toMatchObject({ base: 0, amount: 0 });
    // The same for a protocol's own rule.
    const own: ProtocolBudget = { ...budget, rules: [{ id: "x", label: {}, rate: 100, base: ["t2"] }] };
    const after = removeProtocolSection(CONFIG, own, "t2");
    expect(after.rules![0]).toMatchObject({ base: [], onSections: true });
    expect(budgetTotals(CONFIG, after).rules.at(-1)).toMatchObject({ amount: 0 });
    // A rule naming another section left keeps applying to it.
    expect(removeBudgetSection({ ...CONFIG, rules: [{ ...titleOnly.rules[0], base: ["t1", "t2"] }] }, "t1").rules[0]).toEqual({ ...titleOnly.rules[0], base: ["t2"] });
  });

  it("is read back as it was: on no section, not on the direct costs", () => {
    expect(readBudgetConfig({ sections: [], rules: [{ id: "r", rate: 100, base: ["gone"] }] }).rules[0]).toMatchObject({ base: [], onSections: true });
    expect(readBudgetConfig({ sections: [], rules: [{ id: "r", rate: 100, base: [], onSections: true }] }).rules[0]).toMatchObject({ onSections: true });
    // A rule on the direct costs stays one.
    expect(readBudgetConfig({ sections: [], rules: [{ id: "r", rate: 100, base: [] }] }).rules[0]).not.toHaveProperty("onSections");
    expect(readBudget({ lines: [], rates: {}, rules: [{ id: "x", rate: 100, base: [], onSections: true }] }).rules![0]).toMatchObject({ onSections: true });
  });

  it("says so in the documents", async () => {
    const { baseText } = await import("./budget-output");
    const t = (k: string) => k;
    expect(baseText({ base: [], onSections: true }, CONFIG.sections, t, "fr")).toBe("sd.budget.noBaseSection");
    expect(baseText({ base: ["gone"] }, CONFIG.sections, t, "fr")).toBe("sd.budget.noBaseSection");
    expect(baseText({ base: [] }, CONFIG.sections, t, "fr")).toBe("sd.budget.wholeBudget");
    expect(baseText({ base: ["t1", "gone"] }, CONFIG.sections, t, "fr")).toBe("Titre I");
  });
});

describe("a rule's amount", () => {
  it("is its rate on the whole base rounded once, shared among the organisations without a cent lost", () => {
    // Three organisations, 5 cents each, at 10 %: 1,5 cents rounds to 2, not to 3 halves rounded up.
    const orgs = ["a", "b", "c"].map((k) => ({ lineageId: k, name: { fr: k } }));
    const b: ProtocolBudget = { rates: {}, lines: orgs.map((o) => line({ sectionId: "t2", amount: 5, organizations: [o] })) };
    const config: BudgetConfig = { ...CONFIG, rules: [{ id: "r", label: {}, rate: 1000, base: ["t2"] }, { id: "w", label: {}, rate: 1000, base: [], onTotal: true }] };
    const totals = budgetTotals(config, b);
    expect(totals.rules[0]).toMatchObject({ base: 15, amount: 2 });
    expect(totals.rules[1]).toMatchObject({ base: 17, amount: 2 });
    expect(totals.organizations.reduce((n, o) => n + o.rules, 0)).toBe(4);
    expect(totals.organizations.reduce((n, o) => n + o.total, 0)).toBe(totals.total);
  });
});

describe("splitting an amount", () => {
  it("follows typed shares over 100 % or all under it in proportion, and gives nothing of nothing", () => {
    expect(splitAmount(1000, [{ share: 8000 }, { share: 8000 }])).toEqual([500, 500]);
    expect(splitAmount(1000, [{ share: 3000 }, { share: 1000 }])).toEqual([750, 250]);
    // Typed over 100 %, the open one gets nothing.
    expect(splitAmount(1000, [{ share: 6000 }, { share: 6000 }, {}])).toEqual([500, 500, 0]);
    expect(splitAmount(0, [{}, { share: 5000 }])).toEqual([0, 0]);
    expect(splitAmount(1000, [{ share: 0 }, { share: 0 }])).toEqual([0, 0]);
  });
});

describe("a line's duration when its period changes", () => {
  const monthly = { id: "r1", label: { fr: "Ingénieur" }, nature: "personnel" as const, amount: 500000, per: "month" as const };

  it("is counted in the new period where that is exact, else set as a new line's and pointed out", async () => {
    const { budgetUpdates, convertDuration, durationForPeriod } = await import("./budget");
    expect(convertDuration(12, "month", "year")).toBe(1);
    expect(convertDuration(2, "year", "month")).toBe(24);
    expect(convertDuration(3, "day", "day")).toBe(3);
    expect(convertDuration(1, "month", "day")).toBeNull();
    expect(convertDuration(8, "hour", "day")).toBeNull();
    expect(durationForPeriod({ per: "once" }, { nature: "other", per: "month" })).toEqual({ duration: 1, reset: true });
    expect(durationForPeriod({ per: "month", duration: 6 }, { nature: "other", per: "unit" })).toEqual({ reset: false });

    // Twelve months of an engineer, the table now giving the cost a year: one year, not twelve.
    const taken = lineFromCostRow(monthly, { lineageId: "grid", version: "1.0.0" }, "t1-perm");
    const [u] = budgetUpdates({ lines: [taken] }, [{ lineageId: "grid", version: "1.1.0", rows: [{ ...monthly, amount: 6000000, per: "year" }] }]);
    expect(u.next).toMatchObject({ per: "year", duration: 1, amount: 6000000 });
    expect(lineTotal(u.next)).toBe(lineTotal(taken));
    expect(u.changes).toEqual(["amount", "per", "duration"]);
    expect(u.durationReset).toBe(false);
    // A month in days does not convert: a new line's duration, to check.
    const [days] = budgetUpdates({ lines: [taken] }, [{ lineageId: "grid", version: "1.1.0", rows: [{ ...monthly, amount: 30000, per: "day" }] }]);
    expect(days.next).toMatchObject({ per: "day", duration: 1 });
    expect(days.durationReset).toBe(true);
  });
});

describe("currency and VAT of the lines copied", () => {
  const row = { id: "r1", label: { fr: "Stockage" }, nature: "other" as const, amount: 1000, per: "unit" as const };
  const table = { lineageId: "grid", version: "1.0.0", currency: "EUR" as const, rows: [row] };

  it("are kept with the line's source and read back", () => {
    const l = lineFromCostRow(row, { ...table, vatIncluded: true }, "t2");
    expect(l.source).toMatchObject({ currency: "EUR", vatIncluded: true });
    expect(readBudget(JSON.parse(JSON.stringify({ lines: [l], rates: {} }))).lines[0].source).toEqual(l.source);
    expect(readBudget({ lines: [{ source: { tableLineageId: "g", rowId: "r", currency: "GBP", vatIncluded: "yes" } }] }).lines[0].source).not.toHaveProperty("currency");
  });

  it("block an update from a table in another currency, and show a change of VAT", async () => {
    const { budgetUpdates, applyBudgetUpdates } = await import("./budget");
    const b: ProtocolBudget = { rates: {}, lines: [lineFromCostRow(row, table, "t2")] };
    const [usd] = budgetUpdates(b, [{ ...table, currency: "USD" }], "EUR");
    expect(usd.blocked).toBe("currency");
    expect(applyBudgetUpdates(b, [usd])).toEqual(b);
    // The budget's currency changed since: the table's amounts are no longer in it.
    expect(budgetUpdates(b, [{ ...table, version: "2.0.0", rows: [{ ...row, amount: 1200 }] }], "USD")[0].blocked).toBe("currency");
    const [vat] = budgetUpdates(b, [{ ...table, vatIncluded: true }], "EUR");
    expect(vat.blocked).toBeUndefined();
    expect(vat.changes).toEqual(["vat"]);
    expect(applyBudgetUpdates(b, [vat]).lines[0].source?.vatIncluded).toBe(true);
  });

  it("say which lines come from a table in another currency, and when VAT-included and VAT-excluded costs mix", async () => {
    const { linesInOtherCurrency, mixesVat } = await import("./budget");
    const ht = lineFromCostRow(row, table, "t2");
    const ttc = lineFromCostRow(row, { ...table, vatIncluded: true }, "t2");
    const typed = line({});
    expect(linesInOtherCurrency({ lines: [ht, typed] }, "USD")).toEqual([ht]);
    expect(linesInOtherCurrency({ lines: [ht, typed] }, "EUR")).toEqual([]);
    expect(mixesVat({ lines: [ht, typed] })).toBe(false);
    expect(mixesVat({ lines: [ht, ttc] })).toBe(true);
  });
});

describe("a table at an older version than the line's", () => {
  it("is offered as the table edited, said older, and not offered when its values are the same", async () => {
    const { budgetUpdates } = await import("./budget");
    const row = { id: "r1", label: { fr: "x" }, nature: "other" as const, amount: 1000, per: "once" as const };
    const b = { lines: [lineFromCostRow(row, { lineageId: "grid", version: "2.0.0" }, "t2")] };
    expect(budgetUpdates(b, [{ lineageId: "grid", version: "1.0.0", rows: [row] }])).toEqual([]);
    const [u] = budgetUpdates(b, [{ lineageId: "grid", version: "1.0.0", rows: [{ ...row, amount: 900 }] }]);
    expect(u).toMatchObject({ older: true, changes: ["amount"] });
    expect(budgetUpdates(b, [{ lineageId: "grid", version: "1.0.0", rows: [] }])).toEqual([]);
  });
});

describe("a budget's line ids", () => {
  it("are made unique when read: a duplicate gets a new one", () => {
    const read = readBudget({ lines: [{ id: "a", amount: 1 }, { id: "a", amount: 2 }, { amount: 3 }], rates: {} });
    expect(read.lines[0].id).toBe("a");
    expect(new Set(read.lines.map((l) => l.id)).size).toBe(3);
    expect(read.lines.map((l) => l.amount)).toEqual([1, 2, 3]);
  });
});
