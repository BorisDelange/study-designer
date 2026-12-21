import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createDefaultProtocol } from "./defaults";
import {
  BADGE_CATEGORIES_CHANGED_EVENT,
  BADGE_CATEGORIES_KEY,
  addCategorizedBadge,
  badgeFilterOptions,
  badgeReplacedBy,
  categoryName,
  categoryNameError,
  categoryOfLabel,
  countCategoryBadges,
  describeBadge,
  joinBadgeLabel,
  newBadgeCategory,
  parseBadgeCategories,
  renameBadgeCategory,
  renameCategoryInLabel,
  renameCategoryInProtocols,
  badgeCategoryStore,
  splitBadgeLabel,
  type BadgeCategory,
} from "./badge-categories";
import { readStoredProtocols } from "./persistence";
import type { ProtocolBadge, StudyProtocol } from "./types";

const phase: BadgeCategory = { id: "c1", name: { fr: "Phase", en: "Phase" }, color: "violet", exclusive: true };
const specialty: BadgeCategory = { id: "c2", name: { fr: "Spécialité", en: "Specialty" }, color: "green", exclusive: false };
const frOnly: BadgeCategory = { id: "c3", name: { fr: "Financement", en: "" }, color: "amber", exclusive: false };
const categories = [phase, specialty, frOnly];

const badge = (id: string, label: string, color: ProtocolBadge["color"] = "blue"): ProtocolBadge => ({ id, label, color });
function withBadges(id: string, badges: ProtocolBadge[]): StudyProtocol {
  return { ...createDefaultProtocol(), id, badges };
}

function memoryStorage(): Storage {
  const data = new Map<string, string>();
  return {
    get length() { return data.size; },
    clear: () => data.clear(),
    getItem: (k) => data.get(k) ?? null,
    key: (i) => [...data.keys()][i] ?? null,
    removeItem: (k) => { data.delete(k); },
    setItem: (k, v) => { data.set(k, String(v)); },
  };
}

describe("labels", () => {
  it("splits on the first separator, and keeps a label with nothing on one side whole", () => {
    expect(splitBadgeLabel("Phase::III")).toEqual({ prefix: "Phase", value: "III" });
    expect(splitBadgeLabel("Phase::a::b")).toEqual({ prefix: "Phase", value: "a::b" });
    expect(splitBadgeLabel("::III")).toEqual({ prefix: null, value: "::III" });
    expect(splitBadgeLabel("Phase::  ")).toEqual({ prefix: null, value: "Phase::  " });
    expect(splitBadgeLabel("ICU")).toEqual({ prefix: null, value: "ICU" });
    expect(joinBadgeLabel(" Phase ", " III ")).toBe("Phase::III");
  });

  it("finds a badge's category from a prefix in either language, case aside", () => {
    expect(categoryOfLabel("specialty::Cardiology", categories)?.id).toBe("c2");
    expect(categoryOfLabel("Spécialité::Cardiologie", categories)?.id).toBe("c2");
    expect(categoryOfLabel("Sponsor::ANR", categories)).toBeUndefined();
  });

  it("shows a badge in the page's language, falling back to the other", () => {
    expect(describeBadge("Specialty::Cardiology", categories, "fr")).toMatchObject({ categoryLabel: "Spécialité", value: "Cardiology" });
    expect(describeBadge("Financement::ANR", categories, "en")).toMatchObject({ categoryLabel: "Financement", value: "ANR" });
    expect(describeBadge("Sponsor::ANR", categories, "en")).toEqual({ category: undefined, value: "Sponsor::ANR" });
    expect(categoryName(specialty, "en")).toBe("Specialty");
    expect(categoryName({ ...specialty, name: { fr: "Spécialité", en: " " } }, "en")).toBe("Spécialité");
  });
});

describe("names", () => {
  it("refuses a colon and a name another category has in any language", () => {
    expect(categoryNameError(categories, "Phase: I")).toBe("colon");
    expect(categoryNameError(categories, " specialty ")).toBe("taken");
    expect(categoryNameError(categories, "Spécialité")).toBe("taken");
    expect(categoryNameError(categories, "Specialty", "c2")).toBeNull();
    expect(categoryNameError(categories, "Sponsor")).toBeNull();
    expect(categoryNameError(categories, "")).toBeNull();
  });

  it("makes a category with trimmed names, not exclusive", () => {
    expect(newBadgeCategory("x", { fr: " Centre ", en: "Site" }, "cyan")).toEqual({ id: "x", name: { fr: "Centre", en: "Site" }, color: "cyan", exclusive: false });
  });
});

describe("adding a badge", () => {
  it("adds once, case aside, and never an empty label", () => {
    const list = [badge("1", "ICU")];
    expect(addCategorizedBadge(list, badge("2", "icu"), categories)).toBe(list);
    expect(addCategorizedBadge(list, badge("2", "  "), categories)).toBe(list);
    expect(addCategorizedBadge([], badge("2", " ICU "), categories)).toEqual([badge("2", "ICU")]);
  });

  it("replaces the value of an exclusive category, and stacks the others", () => {
    const list = [badge("1", "Phase::II"), badge("2", "Specialty::Cardiology"), badge("3", "ICU")];
    expect(addCategorizedBadge(list, badge("4", "phase::III"), categories).map((b) => b.label)).toEqual(["Specialty::Cardiology", "ICU", "phase::III"]);
    expect(addCategorizedBadge(list, badge("4", "Specialty::Neurology"), categories)).toHaveLength(4);
    expect(badgeReplacedBy(list, "Phase::III", categories)?.id).toBe("1");
    expect(badgeReplacedBy(list, "Phase::II", categories)).toBeUndefined();
    expect(badgeReplacedBy(list, "Specialty::Neurology", categories)).toBeUndefined();
  });
});

describe("usage and rename", () => {
  const projects = [
    withBadges("a", [badge("1", "Spécialité::Cardiologie"), badge("2", "ICU")]),
    withBadges("b", [badge("3", "Specialty::Neurology"), badge("4", "Phase::III")]),
    withBadges("c", []),
  ];

  it("counts the badges of a category across protocols, in either language", () => {
    expect(countCategoryBadges(projects, specialty)).toBe(2);
    expect(countCategoryBadges(projects, phase)).toBe(1);
    expect(countCategoryBadges(projects, frOnly)).toBe(0);
  });

  it("renames a badge's prefix in the language it was written in", () => {
    const next = { ...specialty, name: { fr: "Discipline", en: "Field" } };
    expect(renameCategoryInLabel("Spécialité::Cardiologie", specialty, next, "en")).toBe("Discipline::Cardiologie");
    expect(renameCategoryInLabel("specialty::Neurology", specialty, next, "fr")).toBe("Field::Neurology");
    expect(renameCategoryInLabel("ICU", specialty, next, "fr")).toBe("ICU");
    // Only the English name changed: a French prefix stays.
    const enOnly = { ...specialty, name: { fr: "Spécialité", en: "Field" } };
    expect(renameCategoryInLabel("Spécialité::Cardiologie", specialty, enOnly, "en")).toBe("Spécialité::Cardiologie");
    // A prefix that is both languages' name goes with the page's language.
    const split = { ...phase, name: { fr: "Phase", en: "Stage" } };
    expect(renameCategoryInLabel("Phase::III", phase, split, "en")).toBe("Stage::III");
    expect(renameCategoryInLabel("Phase::III", phase, split, "fr")).toBe("Phase::III");
    // A language left empty takes the other's name.
    expect(renameCategoryInLabel("Specialty::X", specialty, { ...specialty, name: { fr: "Discipline", en: "" } }, "en")).toBe("Discipline::X");
  });

  it("rewrites only the protocols that use it, and counts the badges changed", () => {
    const next = { ...specialty, name: { fr: "Discipline", en: "Field" } };
    const result = renameCategoryInProtocols(projects, specialty, next, "fr");
    expect(result.changed).toBe(2);
    expect(result.projects[0].badges!.map((b) => b.label)).toEqual(["Discipline::Cardiologie", "ICU"]);
    expect(result.projects[1].badges!.map((b) => b.label)).toEqual(["Field::Neurology", "Phase::III"]);
    expect(result.projects[2]).toBe(projects[2]);
    expect(renameCategoryInProtocols(projects, frOnly, { ...frOnly, name: { fr: "Bailleur", en: "" } }, "fr").projects[0]).toBe(projects[0]);
  });

  it("keeps one badge when a rename makes two labels the same", () => {
    const p = [withBadges("a", [badge("1", "Field::X"), badge("2", "Specialty::X")])];
    const result = renameCategoryInProtocols(p, specialty, { ...specialty, name: { fr: "Spécialité", en: "Field" } }, "en");
    expect(result.projects[0].badges!.map((b) => b.id)).toEqual(["1"]);
  });
});

describe("filter options", () => {
  const projects = [
    withBadges("a", [badge("1", "Specialty::Neurology"), badge("2", "ICU", "red"), badge("3", "Phase::III")]),
    withBadges("b", [badge("4", "Spécialité::Cardiologie"), badge("5", "icu"), badge("6", "Sepsis")]),
  ];

  it("groups the labels in use under their category, in declared order, then the others", () => {
    const options = badgeFilterOptions(projects, categories, "en", "No category");
    expect(options.map((o) => [o.subheading, o.label, o.value])).toEqual([
      ["Phase", "III", "Phase::III"],
      ["Specialty", "Cardiologie", "Spécialité::Cardiologie"],
      ["Specialty", "Neurology", "Specialty::Neurology"],
      ["No category", "ICU", "ICU"],
      ["No category", "Sepsis", "Sepsis"],
    ]);
    expect(options[0].badgeClass).toContain("violet");
    expect(options[3].badgeClass).toContain("red");
  });

  it("stays a flat list when no category is in use", () => {
    expect(badgeFilterOptions(projects, [], "fr", "Sans catégorie").every((o) => o.subheading === undefined)).toBe(true);
  });
});

describe("storage", () => {
  let events: number;
  beforeEach(() => {
    vi.stubGlobal("localStorage", memoryStorage());
    const target = new EventTarget();
    events = 0;
    target.addEventListener(BADGE_CATEGORIES_CHANGED_EVENT, () => events++);
    vi.stubGlobal("window", target);
  });
  afterEach(() => vi.unstubAllGlobals());

  it("round-trips the categories, versioned, and tells the other screens", async () => {
    await badgeCategoryStore.write(categories);
    expect(events).toBe(1);
    expect(await badgeCategoryStore.read()).toEqual(categories);
    expect(JSON.parse(localStorage.getItem(BADGE_CATEGORIES_KEY)!).version).toBe(1);
  });

  it("reads nothing readable as no category, and drops entries with no name", () => {
    expect(parseBadgeCategories(null)).toEqual([]);
    expect(parseBadgeCategories("{not json")).toEqual([]);
    expect(parseBadgeCategories(JSON.stringify({ version: 1, categories: [{ id: "x", name: { fr: "", en: "" } }, { id: "y", name: { fr: "Centre" }, color: "nope" }, 3] }))).toEqual([
      { id: "y", name: { fr: "Centre", en: "" }, color: "blue", exclusive: false },
    ]);
  });

  it("renames for good: the stored protocols' badges, then the category", async () => {
    const state = { version: 2, projects: [withBadges("a", [badge("1", "Specialty::Neurology"), badge("2", "ICU")])], activeProjectId: "a" };
    localStorage.setItem("linkr-study-designer", JSON.stringify(state));
    await badgeCategoryStore.write(categories);
    const next = { ...specialty, name: { fr: "Spécialité", en: "Field" } };
    expect(await renameBadgeCategory(categories, specialty, next, "en")).toBe(1);
    expect(readStoredProtocols()[0].badges!.map((b) => b.label)).toEqual(["Field::Neurology", "ICU"]);
    expect(JSON.parse(localStorage.getItem("linkr-study-designer")!).activeProjectId).toBe("a");
    expect((await badgeCategoryStore.read()).find((c) => c.id === "c2")!.name).toEqual({ fr: "Spécialité", en: "Field" });
  });

  it("renames with no protocol stored", async () => {
    await badgeCategoryStore.write(categories);
    expect(await renameBadgeCategory(categories, frOnly, { ...frOnly, name: { fr: "Bailleur", en: "Funder" } }, "fr")).toBe(0);
    expect(localStorage.getItem("linkr-study-designer")).toBeNull();
    expect(categoryName((await badgeCategoryStore.read())[2], "en")).toBe("Funder");
  });
});
