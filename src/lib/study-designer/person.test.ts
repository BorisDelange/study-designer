import { describe, expect, it } from "vitest";
import { getStudyDesignerLabels } from "@/lib/i18n";
import {
  affiliationsKey,
  cleanAffiliations,
  cleanPersonTranslations,
  migratePerson,
  personAffiliation,
  personAffiliations,
  personText,
  professionLabel,
  PROFESSIONS,
} from "./person";
import { createDefaultProtocol } from "./defaults";
import { importProjectsJson } from "./persistence";
import {
  exportAuthorLibrary,
  isInSyncWithLibrary,
  mergeFromProtocolAuthor,
  newLibraryAuthor,
  parseAuthorLibraryFile,
  personFields,
  protocolAuthorFromLibrary,
  updateLibraryAuthor,
} from "./author-library";

const fr = getStudyDesignerLabels("fr");
const t = (key: string) => fr[key] ?? key;
const NOW = new Date("2026-12-12T10:00:00.000Z");

describe("a person's profession", () => {
  it("is a listed one by its label, every one of them labelled in both languages", () => {
    expect(professionLabel({ profession: "clinical_research_associate" }, t, "fr")).toBe("Attaché·e de recherche clinique (ARC)");
    const en = getStudyDesignerLabels("en");
    for (const p of PROFESSIONS) {
      expect(fr[`sd.profession.${p}`], p).toBeTruthy();
      expect(en[`sd.profession.${p}`], p).toBeTruthy();
    }
  });

  it("is, for 'other', what was typed in the page's language, else in the other one", () => {
    const midwife = { profession: "other", professionOther: "Midwife", translations: { fr: { professionOther: "Sage-femme" }, en: { professionOther: "Midwife" } } };
    expect(professionLabel(midwife, t, "fr")).toBe("Sage-femme");
    expect(professionLabel(midwife, t, "en")).toBe("Midwife");
    expect(professionLabel({ profession: "other", professionOther: "Sage-femme", translations: { fr: { professionOther: "Sage-femme" } } }, t, "en")).toBe("Sage-femme");
    expect(professionLabel({ profession: "other" }, t, "fr")).toBe("Autre");
  });

  it("keeps a free-text value written before the list", () => {
    expect(professionLabel({ profession: "Kinésithérapeute" }, t, "fr")).toBe("Kinésithérapeute");
    expect(professionLabel({ profession: "" }, t, "fr")).toBe("");
  });
});

describe("a person's affiliations and texts", () => {
  const rennes = {
    id: "a1",
    text: "Medical intensive care unit, Rennes University Hospital",
    translations: { fr: { text: "Service de médecine intensive - réanimation, CHU de Rennes" }, en: { text: "Medical intensive care unit, Rennes University Hospital" } },
  };

  it("lists the affiliations in the page's language, else as written, empty ones left out", () => {
    const p = { affiliations: [rennes, { id: "a2", text: "Inserm U1099" }, { id: "a3", text: "  " }] };
    expect(personAffiliations(p, "fr")).toEqual(["Service de médecine intensive - réanimation, CHU de Rennes", "Inserm U1099"]);
    expect(personAffiliation(p, "en")).toBe("Medical intensive care unit, Rennes University Hospital; Inserm U1099");
    expect(personAffiliation({}, "fr")).toBe("");
  });

  it("cleans affiliations read from outside: trimmed, ids given, empty lines dropped", () => {
    const clean = cleanAffiliations([{ text: " Inserm " }, { id: "x", text: "" }, "oops", { id: "y", text: "", translations: { fr: { text: "CHU" } } }]);
    expect(clean).toHaveLength(2);
    expect(clean[0].text).toBe("Inserm");
    expect(clean[0].id).toBeTruthy();
    expect(clean[1]).toEqual({ id: "y", text: "CHU", translations: { fr: { text: "CHU" } } });
    expect(cleanAffiliations("x")).toEqual([]);
  });

  it("compares affiliations by their texts, not their ids", () => {
    expect(affiliationsKey([{ id: "a", text: "CHU" }])).toBe(affiliationsKey([{ id: "b", text: " CHU " }]));
    expect(affiliationsKey([{ id: "a", text: "CHU" }])).not.toBe(affiliationsKey([{ id: "a", text: "AP-HP" }]));
  });

  it("gives the specialty in each language", () => {
    const p = { specialty: "Intensive care", translations: { fr: { specialty: "Réanimation" }, en: { specialty: "Intensive care" } } };
    expect(personText(p, "specialty", "fr")).toBe("Réanimation");
    expect(personText(p, "professionOther", "fr")).toBe("");
  });

  it("cleans translations: trimmed, empty and retired ones dropped", () => {
    expect(cleanPersonTranslations({ fr: { specialty: " Réa ", position: "Chef" }, en: { specialty: "  " }, de: { specialty: "x" } })).toEqual({ fr: { specialty: "Réa" } });
    expect(cleanPersonTranslations("x")).toBeUndefined();
  });
});

describe("a person saved before affiliations were lines", () => {
  it("gets its institution, and the parts typed with it, as its first affiliation", () => {
    const old = { id: "a", firstName: "Ada", institution: "CHU de Rennes", department: "Réanimation", city: "Rennes", country: "", rpps: "1", idhal: "x", position: "PH" };
    const migrated = migratePerson(old);
    expect(migrated.affiliations).toEqual([{ id: expect.any(String), text: "Réanimation, CHU de Rennes, Rennes" }]);
    for (const retired of ["institution", "department", "city", "country", "rpps", "idhal", "position"]) expect(migrated).not.toHaveProperty(retired);
    expect(migrated.firstName).toBe("Ada");
  });

  it("keeps the affiliations of a person already up to date, and gives none to one without", () => {
    expect(migratePerson({ affiliations: [{ id: "k", text: "Inserm" }] }).affiliations).toEqual([{ id: "k", text: "Inserm" }]);
    expect(migratePerson({ firstName: "Ada", institution: "" })).toEqual({ firstName: "Ada" });
  });

  it("is migrated in a stored protocol and in a directory file", () => {
    const protocol = { ...createDefaultProtocol(), id: "p1" };
    (protocol.generalInfo.authors as unknown[]) = [{ id: "a", firstName: "Ada", lastName: "L", role: "", profession: "", institution: "Inserm", email: "", orcid: "" }];
    const [loaded] = importProjectsJson(JSON.stringify({ projects: [protocol] }));
    expect(loaded.generalInfo.authors[0]).toMatchObject({ affiliations: [{ text: "Inserm" }] });
    expect(loaded.generalInfo.authors[0]).not.toHaveProperty("institution");

    const [entry] = parseAuthorLibraryFile(JSON.stringify({ format: "study-designer-authors", authors: [{ firstName: "Ada", institution: "Inserm" }] }), NOW);
    expect(entry.affiliations).toEqual([{ id: expect.any(String), text: "Inserm" }]);
  });
});

describe("the directory's wider entry", () => {
  const entry = () =>
    newLibraryAuthor(
      {
        title: "Dr",
        firstName: "Camille",
        lastName: "Martin",
        profession: "other",
        professionOther: "Midwife",
        affiliations: [{ id: "m", text: "Maternity unit", translations: { fr: { text: "Maternité" }, en: { text: "Maternity unit" } } }],
        phone: "+33 2 99 00 00 00",
        scopusId: "57000000000",
        translations: { fr: { professionOther: "Sage-femme" }, en: { professionOther: "Midwife" } },
      },
      { now: NOW, notes: "Disponible le mardi" },
    );

  it("travels in the directory file with its translations and notes", () => {
    const e = entry();
    const [back] = parseAuthorLibraryFile(exportAuthorLibrary([e], NOW), NOW);
    expect(back).toMatchObject({ title: "Dr", phone: "+33 2 99 00 00 00", scopusId: "57000000000", notes: "Disponible le mardi", translations: e.translations, affiliations: e.affiliations });
  });

  it("goes into a protocol without the notes, and stays in step with it", () => {
    const e = entry();
    const author = protocolAuthorFromLibrary(e);
    expect(author).not.toHaveProperty("notes");
    expect(author.translations).toEqual(e.translations);
    expect(isInSyncWithLibrary(author, e)).toBe(true);
    // An affiliation written in the other language is a change to save.
    expect(isInSyncWithLibrary({ ...author, affiliations: [{ id: "m", text: "Maternity unit", translations: { fr: { text: "Maternité" } } }] }, e)).toBe(false);
    // Another language's text is a change to save.
    const edited = { ...author, translations: { ...author.translations, fr: { professionOther: "Maïeuticienne" } } };
    expect(isInSyncWithLibrary(edited, e)).toBe(false);
    const { entry: merged } = mergeFromProtocolAuthor([e], edited, { now: NOW });
    expect(merged.translations?.fr?.professionOther).toBe("Maïeuticienne");
    expect(merged.notes).toBe("Disponible le mardi");
  });

  it("keeps its notes through an edit of its fields, and changes them when asked", () => {
    const e = entry();
    expect(updateLibraryAuthor(e, { phone: "+33 1" }, NOW).notes).toBe("Disponible le mardi");
    expect(updateLibraryAuthor(e, {}, NOW, "")).not.toHaveProperty("notes");
  });

  it("gives a form every field, as typed", () => {
    const f = personFields({ firstName: "Ada ", lastName: "Lovelace" });
    expect(f.firstName).toBe("Ada ");
    expect(f.phone).toBe("");
  });
});
