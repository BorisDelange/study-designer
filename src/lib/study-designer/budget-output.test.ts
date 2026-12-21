import { describe, expect, it } from "vitest";
import { getStudyDesignerLabels } from "@/lib/i18n";
import type { BudgetConfig, BudgetLine, ProtocolBudget } from "./budget";
import { budgetTables } from "./budget-output";
import { createDefaultProtocol } from "./defaults";
import { exportToMarkdown } from "./export-markdown";
import { fieldsPageOutput } from "./fields-output";
import { fieldsPage, fieldsPagesPlacement, parseProtocolTemplate, templateFields } from "./protocol-template";
import { reportFragments } from "./report/render-html";
import { addAppItem } from "./template-edit";
import { FIELDS_TEMPLATE_JSON } from "./testing/fields-template";

const fr = getStudyDesignerLabels("fr");
const t = (key: string) => fr[key] ?? key;
/** Spaces as the French number format writes them, made plain to compare. */
const plain = (s: string) => s.replace(/[  ]/g, " ");

/** Every figure here is made up. */
const CONFIG: BudgetConfig = {
  currency: "EUR",
  sections: [{ id: "t1", label: { fr: "Titre I" }, children: [{ id: "perm", label: { fr: "Permanents" } }] }, { id: "t2", label: { fr: "Titre II" } }],
  rules: [{ id: "fees", label: { fr: "Frais de gestion" }, rate: 1000, base: ["t1"] }],
};
const line = (over: Partial<BudgetLine>): BudgetLine => ({ id: Math.random().toString(36).slice(2), sectionId: "t2", label: { fr: "x" }, nature: "other", amount: 0, per: "once", quantity: 1, organizations: [], ...over });
const BUDGET: ProtocolBudget = {
  rates: {},
  lines: [
    line({ sectionId: "perm", label: { fr: "Ingénieur" }, nature: "personnel", amount: 500000, per: "month", quantity: 0.5, duration: 12, organizations: [{ lineageId: "chu", name: { fr: "CHU fictif" } }] }),
    line({ sectionId: "t2", label: { fr: "Congrès" }, amount: 100000, quantity: 2, note: "Deux congrès" }),
  ],
};

describe("a budget in the documents", () => {
  it("writes nothing for a budget with no line", () => {
    expect(budgetTables("b", CONFIG, undefined, t, "fr")).toEqual([]);
    expect(budgetTables("b", CONFIG, { lines: [], rates: {} }, t, "fr")).toEqual([]);
  });

  it("writes a table per section holding lines, named by its path, its total in bold; then the totals and the split per organisation", () => {
    const tables = budgetTables("b", CONFIG, BUDGET, t, "fr");
    expect(tables.map((x) => x.label)).toEqual(["Titre I › Permanents", "Titre II", "Totaux", "Par organisation"]);
    const [perm, t2, totals, orgs] = tables;
    expect(perm.rows.map((r) => r.map(plain))).toEqual([
      ["Ingénieur", "CHU fictif", "5 000,00 € / mois", "0,5", "12", "30 000,00 €"],
      ["Total", "", "", "", "", "30 000,00 €"],
    ]);
    expect(perm).toMatchObject({ strong: [1], numeric: [2, 3, 4, 5] });
    expect(t2.rows[0].map(plain)).toEqual(["Congrès — Deux congrès", "", "1 000,00 € / forfait (une fois)", "2", "—", "2 000,00 €"]);
    expect(totals.rows.map((r) => r.map(plain))).toEqual([
      ["Titre I", "", "30 000,00 €"],
      ["Titre II", "", "2 000,00 €"],
      ["Coûts directs", "", "32 000,00 €"],
      ["Frais de gestion (Sur : Titre I)", "10 %", "3 000,00 €"],
      ["Total", "", "35 000,00 €"],
    ]);
    expect(totals.strong).toEqual([2, 4]);
    expect(orgs.rows.map((r) => r.map(plain))).toEqual([
      ["CHU fictif", "30 000,00 €", "3 000,00 €", "33 000,00 €"],
      ["Sans organisation", "2 000,00 €", "0,00 €", "2 000,00 €"],
    ]);
  });

  it("goes on its template page, in the Markdown and the report", () => {
    const base = parseProtocolTemplate(FIELDS_TEMPLATE_JSON)!;
    const added = addAppItem(base, "funding", fieldsPage(base, "funding")!.tabs?.[0]?.id ?? null, { block: "budget" })!;
    const template = added.template;
    const field = templateFields(template).find((f) => f.block === "budget")!;
    field.budget = CONFIG;
    // The page is written for its budget alone too.
    expect(fieldsPagesPlacement(template, []).get("")?.map((p) => p.id)).toContain("funding");
    const page = fieldsPagesPlacement(template, []).get("")!.find((p) => p.id === "funding")!;
    expect(fieldsPageOutput(page, {}, t, "fr", BUDGET)?.parts.flatMap((p) => p.fields.map((f) => f.label))).toContain("Totaux");

    const protocol = { ...createDefaultProtocol(), template, budget: BUDGET };
    const md = plain(exportToMarkdown(protocol, t, "fr"));
    expect(md).toContain("**Titre I › Permanents**");
    expect(md).toContain("|---|---|---:|---:|---:|---:|");
    expect(md).toContain("| **Total** |  |  |  |  | **30 000,00 €** |");
    expect(md).toContain("| **Total** |  | **35 000,00 €** |");

    const html = plain(Object.values(reportFragments(protocol, t, { locale: "fr", generatedAt: new Date("2026-12-12T10:00:00Z"), appVersion: "1.1.0" })).join("\n"));
    expect(html).toContain('<tr class="total"><td>Total</td><td class="num"></td><td class="num">35 000,00 €</td></tr>');
  });
});

describe("a line's cost, step by step", () => {
  it("shows its amount, share of time or quantity, and periods, then its cost", async () => {
    const { lineFormula } = await import("./budget-output");
    const f = lineFormula(line({ nature: "personnel", amount: 240000, per: "month", quantity: 0.5, duration: 12 }), "EUR", t, "fr");
    expect(f.steps.map(plain)).toEqual(["2 400,00 € / mois", "× 0,5 ETP", "× 12 mois"]);
    expect(plain(f.total)).toBe("14 400,00 €");
    expect(lineFormula(line({ amount: 100000, per: "once", quantity: 2 }), "EUR", t, "fr").steps.map(plain)).toEqual(["1 000,00 € / forfait (une fois)", "× 2"]);
    expect(lineFormula(line({ amount: 2550, per: "unit", unit: { fr: "To" }, quantity: 4 }), "EUR", t, "fr").steps.map(plain)).toEqual(["25,50 € / To", "× 4 To"]);
    const en = getStudyDesignerLabels("en");
    const tEn = (key: string) => en[key] ?? key;
    expect(lineFormula(line({ amount: 100, per: "year", quantity: 1, duration: 1 }), "EUR", tEn, "en").steps).toEqual(["€1.00 / year", "× 1 year"]);
    expect(lineFormula(line({ amount: 100, per: "year", quantity: 1, duration: 3 }), "EUR", tEn, "en").steps[1]).toBe("× 3 years");
  });
});
