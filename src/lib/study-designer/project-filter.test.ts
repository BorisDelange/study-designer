import { describe, expect, it } from "vitest";
import { createDefaultProtocol } from "./defaults";
import { activeQueryCount, EMPTY_PROJECT_QUERY, filterProjects } from "./project-filter";
import type { StudyProtocol, StudyStatus, StudyType } from "./types";

function protocol(acronym: string, status: StudyStatus | "", studyType: StudyType | "", updatedAt: string, createdAt = updatedAt): StudyProtocol {
  const p = createDefaultProtocol();
  p.generalInfo.acronym = acronym;
  p.generalInfo.status = status;
  p.generalInfo.studyType = studyType;
  p.updatedAt = updatedAt;
  p.createdAt = createdAt;
  return p;
}

const impact = protocol("IMPACT", "draft", "retrospective_cohort", "2026-03-01", "2026-01-01");
const sepsis = protocol("Sepsis 10", "approved", "prospective_cohort", "2026-02-01", "2026-02-01");
const sepsis2 = protocol("Sepsis 2", "", "retrospective_cohort", "2026-04-01", "2025-12-01");
const all = [impact, sepsis, sepsis2];
const names = (list: StudyProtocol[]) => list.map((p) => p.generalInfo.acronym);

describe("filtering the protocols page", () => {
  it("keeps every protocol, in the store's order, when nothing is set", () => {
    expect(names(filterProjects(all, EMPTY_PROJECT_QUERY))).toEqual(["IMPACT", "Sepsis 10", "Sepsis 2"]);
  });

  it("matches every search word, in any order and case", () => {
    expect(names(filterProjects(all, { ...EMPTY_PROJECT_QUERY, search: "10 SEPSIS" }))).toEqual(["Sepsis 10"]);
  });

  it("keeps the chosen statuses and study types, an unset status included", () => {
    expect(names(filterProjects(all, { ...EMPTY_PROJECT_QUERY, statuses: ["draft", ""] }))).toEqual(["IMPACT", "Sepsis 2"]);
    expect(names(filterProjects(all, { ...EMPTY_PROJECT_QUERY, studyTypes: ["retrospective_cohort"], search: "sepsis" }))).toEqual(["Sepsis 2"]);
  });

  it("sorts by name (numbers in order), by last change or by creation, both ways", () => {
    expect(names(filterProjects(all, { ...EMPTY_PROJECT_QUERY, sort: { key: "name", dir: "asc" } }))).toEqual(["IMPACT", "Sepsis 2", "Sepsis 10"]);
    expect(names(filterProjects(all, { ...EMPTY_PROJECT_QUERY, sort: { key: "updatedAt", dir: "desc" } }))).toEqual(["Sepsis 2", "IMPACT", "Sepsis 10"]);
    expect(names(filterProjects(all, { ...EMPTY_PROJECT_QUERY, sort: { key: "createdAt", dir: "asc" } }))).toEqual(["Sepsis 2", "IMPACT", "Sepsis 10"]);
  });

  it("keeps the protocols with one of the chosen badges, and finds a badge by search", () => {
    const tagged = { ...sepsis, badges: [{ id: "b", label: "ICU", color: "violet" as const }] };
    expect(names(filterProjects([impact, tagged, sepsis2], { ...EMPTY_PROJECT_QUERY, badges: ["icu"] }))).toEqual(["Sepsis 10"]);
    expect(names(filterProjects([impact, tagged, sepsis2], { ...EMPTY_PROJECT_QUERY, search: "icu" }))).toEqual(["Sepsis 10"]);
  });

  it("keeps the protocols assigned to one of the chosen accounts", () => {
    const assigned = (p: { id: string }) => (p.id === sepsis.id ? [7, 9] : p.id === impact.id ? [9] : []);
    expect(names(filterProjects(all, { ...EMPTY_PROJECT_QUERY, assignees: ["7"] }, "fr", assigned))).toEqual(["Sepsis 10"]);
    expect(names(filterProjects(all, { ...EMPTY_PROJECT_QUERY, assignees: ["9"] }, "fr", assigned))).toEqual(["IMPACT", "Sepsis 10"]);
    expect(filterProjects(all, { ...EMPTY_PROJECT_QUERY, assignees: ["7"] })).toEqual([]);
    expect(activeQueryCount({ ...EMPTY_PROJECT_QUERY, assignees: ["7"] })).toBe(1);
  });

  it("counts the filters and the sort that are on", () => {
    expect(activeQueryCount(EMPTY_PROJECT_QUERY)).toBe(0);
    expect(activeQueryCount({ ...EMPTY_PROJECT_QUERY, statuses: ["draft", "approved"], sort: { key: "name", dir: "asc" } })).toBe(3);
  });
});
