import { describe, expect, it } from "vitest";
import { getStudyDesignerLabels } from "@/lib/i18n";
import { cleanPersonTranslations, personAffiliation, personText, professionLabel, PROFESSIONS } from "./person";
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

describe("a person's affiliation and texts", () => {
  it("reads from the narrowest: department, institution, city, country", () => {
    expect(personAffiliation({ department: "Réanimation médicale", institution: "CHU de Rennes", city: "Rennes", country: "" })).toBe("Réanimation médicale, CHU de Rennes, Rennes");
    expect(personAffiliation({})).toBe("");
  });

  it("gives the specialty and position in each language", () => {
    const p = { specialty: "Intensive care", translations: { fr: { specialty: "Réanimation" }, en: { specialty: "Intensive care" } } };
    expect(personText(p, "specialty", "fr")).toBe("Réanimation");
    expect(personText(p, "position", "fr")).toBe("");
  });

  it("cleans translations: trimmed, empty ones dropped", () => {
    expect(cleanPersonTranslations({ fr: { specialty: " Réa ", position: "" }, en: { position: "  " }, de: { specialty: "x" } })).toEqual({ fr: { specialty: "Réa" } });
    expect(cleanPersonTranslations("x")).toBeUndefined();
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
        department: "Maternité",
        phone: "+33 2 99 00 00 00",
        rpps: "10000000000",
        translations: { fr: { professionOther: "Sage-femme" }, en: { professionOther: "Midwife" } },
      },
      { now: NOW, notes: "Disponible le mardi" },
    );

  it("travels in the directory file with its translations and notes", () => {
    const e = entry();
    const [back] = parseAuthorLibraryFile(exportAuthorLibrary([e], NOW), NOW);
    expect(back).toMatchObject({ title: "Dr", phone: "+33 2 99 00 00 00", rpps: "10000000000", notes: "Disponible le mardi", translations: e.translations });
  });

  it("goes into a protocol without the notes, and stays in step with it", () => {
    const e = entry();
    const author = protocolAuthorFromLibrary(e);
    expect(author).not.toHaveProperty("notes");
    expect(author.translations).toEqual(e.translations);
    expect(isInSyncWithLibrary(author, e)).toBe(true);
    // Another language's text is a change to save.
    const edited = { ...author, translations: { ...author.translations, fr: { professionOther: "Maïeuticienne" } } };
    expect(isInSyncWithLibrary(edited, e)).toBe(false);
    const { entry: merged } = mergeFromProtocolAuthor([e], edited, { now: NOW });
    expect(merged.translations?.fr?.professionOther).toBe("Maïeuticienne");
    expect(merged.notes).toBe("Disponible le mardi");
  });

  it("keeps its notes through an edit of its fields, and changes them when asked", () => {
    const e = entry();
    expect(updateLibraryAuthor(e, { city: "Rennes" }, NOW).notes).toBe("Disponible le mardi");
    expect(updateLibraryAuthor(e, {}, NOW, "")).not.toHaveProperty("notes");
  });

  it("gives a form every field, as typed", () => {
    const f = personFields({ firstName: "Ada ", lastName: "Lovelace" });
    expect(f.firstName).toBe("Ada ");
    expect(f.phone).toBe("");
  });
});
