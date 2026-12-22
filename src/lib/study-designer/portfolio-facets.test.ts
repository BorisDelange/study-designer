import { describe, expect, it } from "vitest";
import { createDefaultProtocol } from "./defaults";
import { protocolFacets, readFacets } from "./portfolio-facets";
import { parseProtocolTemplate } from "./protocol-template";
import { FIELDS_TEMPLATE_JSON } from "./testing/fields-template";
import type { StudyProtocol } from "./types";

function fundingTemplate() {
  type Page = { id?: string; tabs?: { fields: Record<string, unknown>[] }[] };
  const json = structuredClone(FIELDS_TEMPLATE_JSON) as unknown as { sections: Page[] };
  const page = json.sections.find((s) => s.id === "funding")!;
  const call = page.tabs![0].fields.find((f) => f.id === "call")!;
  call.tag = "call";
  page.tabs![1].fields.push({ id: "money", type: "block", block: "budget", label: { fr: "Budget", en: "Budget" } });
  return parseProtocolTemplate(json)!;
}

function protocol(over: Partial<StudyProtocol> = {}): StudyProtocol {
  const p = createDefaultProtocol("Sepsis");
  return {
    ...p,
    generalInfo: { ...p.generalInfo, acronym: "SEPSIS", status: "submitted", studyType: "retrospective_cohort" },
    statusHistory: [{ status: "draft", at: "" }, { status: "submitted", at: "2026-03-02T10:00:00.000Z", by: "Eve" }],
    badges: [{ id: "b1", label: "AAP::Datae", color: "violet" }],
    template: fundingTemplate(),
    fields: { call: "regional", partners: ["hospital", "company"], multicentre: true, duration: 24, start: "2026-09-01", summary: "Not counted" },
    budget: { rates: {}, lines: [{ id: "l1", sectionId: "x", label: { fr: "Poste" }, nature: "other", amount: 100000, per: "once", quantity: 2, organizations: [] }] },
    ...over,
  };
}

describe("protocol facets", () => {
  it("read the status, its dated history, the template, the badges", () => {
    const f = protocolFacets(protocol());
    expect(f).toMatchObject({ v: 1, name: "SEPSIS", status: "submitted", studyType: "retrospective_cohort", badges: ["AAP::Datae"] });
    expect(f.history).toEqual([{ status: "submitted", at: "2026-03-02T10:00:00.000Z" }]);
    expect(f.template).toEqual({ id: "funding", name: { fr: "Dossier de financement", en: "Funding application" } });
  });

  it("keep the typed fields only, a tagged one by its tag, another by its template", () => {
    const byKey = Object.fromEntries(protocolFacets(protocol()).fields.map((f) => [f.key, f]));
    expect(Object.keys(byKey).sort()).toEqual(["field:funding:duration", "field:funding:multicentre", "field:funding:partners", "field:funding:start", "tag:call"]);
    expect(byKey["tag:call"]).toMatchObject({ type: "choice", value: ["regional"], options: { regional: { fr: "Régional", en: "Regional" } } });
    expect(byKey["field:funding:partners"].value).toEqual(["hospital", "company"]);
    expect(byKey["field:funding:multicentre"].value).toBe(true);
    expect(byKey["field:funding:duration"]).toMatchObject({ value: 24, unit: "mo" });
    expect(byKey["field:funding:start"].value).toBe("2026-09-01");
  });

  it("leave a field not filled, or filled with a choice it does not offer, without a value", () => {
    const f = protocolFacets(protocol({ fields: { call: "gone", partners: [] } }));
    expect(f.fields.find((x) => x.key === "tag:call")).not.toHaveProperty("value");
    expect(f.fields.find((x) => x.key === "field:funding:partners")).not.toHaveProperty("value");
  });

  it("count the content: variables, concept sets, criteria, and the budget's total", () => {
    const f = protocolFacets(protocol());
    expect(f.indicators).toMatchObject({ variables: 0, conceptSets: 0, budget: { total: 200000, currency: "EUR" } });
    expect(f.indicators.criteria).toBe(0);
    // No budget block in its template: no budget.
    expect(protocolFacets(protocol({ template: undefined })).indicators.budget).toBeUndefined();
  });

  it("are read back only when of this version", () => {
    const f = protocolFacets(protocol());
    expect(readFacets(JSON.parse(JSON.stringify(f)))).toEqual(f);
    expect(readFacets({ ...f, v: 2 })).toBeNull();
    expect(readFacets(null)).toBeNull();
  });
});
