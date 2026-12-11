import { describe, expect, it } from "vitest";
import { createReferenceFromPartial, formatReferenceCitation, parseBibtex, parseRis } from "./reference-utils";

const BIBTEX = `@article{hripcsak2015,
  author = {Hripcsak, George and Duke, Jon D},
  title = {Observational Health Data Sciences and Informatics (OHDSI)},
  journal = {Stud Health Technol Inform},
  year = {2015},
  volume = {216},
  pages = {574--578},
  doi = {10.3233/978-1-61499-564-7-574}
}`;

const RIS = `TY  - JOUR
AU  - Hripcsak, George
AU  - Duke, Jon D
TI  - Observational Health Data Sciences and Informatics (OHDSI)
JO  - Stud Health Technol Inform
PY  - 2015/01/01
VL  - 216
SP  - 574
EP  - 578
ER  -
`;

const EXPECTED = {
  type: "article",
  authors: "Hripcsak, George, Duke, Jon D",
  title: "Observational Health Data Sciences and Informatics (OHDSI)",
  journal: "Stud Health Technol Inform",
  year: "2015",
  volume: "216",
  pages: "574–578",
};

describe("reference parsers", () => {
  it("reads a BibTeX entry", () => {
    const [ref] = parseBibtex(BIBTEX);
    expect(ref).toMatchObject({ ...EXPECTED, doi: "10.3233/978-1-61499-564-7-574" });
  });

  it("reads a RIS entry", () => {
    const entries = parseRis(RIS);
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject(EXPECTED);
  });
});

describe("formatReferenceCitation", () => {
  const ref = createReferenceFromPartial({ ...EXPECTED, type: "article", issue: "2", doi: "10.1/x" }, 0);

  it("formats Vancouver", () => {
    expect(formatReferenceCitation(ref, "vancouver")).toBe(
      "Hripcsak, George, Duke, Jon D. Observational Health Data Sciences and Informatics (OHDSI). Stud Health Technol Inform. 2015;216(2):574–578. doi:10.1/x.",
    );
  });

  it("formats APA", () => {
    expect(formatReferenceCitation(ref, "apa")).toBe(
      "Hripcsak, George, Duke, Jon D (2015). Observational Health Data Sciences and Informatics (OHDSI). Stud Health Technol Inform, 216(2), 574–578. https://doi.org/10.1/x",
    );
  });

  it("formats AMA, IEEE, Chicago, MLA and Nature", () => {
    expect(formatReferenceCitation(ref, "ama")).toBe(
      "Hripcsak, George, Duke, Jon D. Observational Health Data Sciences and Informatics (OHDSI). Stud Health Technol Inform. 2015;216(2):574–578. doi:10.1/x",
    );
    expect(formatReferenceCitation(ref, "ieee")).toBe(
      'Hripcsak, George, Duke, Jon D, "Observational Health Data Sciences and Informatics (OHDSI)," Stud Health Technol Inform, vol. 216, no. 2, pp. 574–578, 2015, doi: 10.1/x.',
    );
    expect(formatReferenceCitation(ref, "chicago")).toBe(
      'Hripcsak, George, Duke, Jon D. 2015. "Observational Health Data Sciences and Informatics (OHDSI)." Stud Health Technol Inform 216 (2): 574–578. https://doi.org/10.1/x.',
    );
    expect(formatReferenceCitation(ref, "mla")).toBe(
      'Hripcsak, George, Duke, Jon D. "Observational Health Data Sciences and Informatics (OHDSI)." Stud Health Technol Inform, vol. 216, no. 2, 2015, pp. 574–578. https://doi.org/10.1/x.',
    );
    expect(formatReferenceCitation(ref, "nature")).toBe(
      "Hripcsak, George, Duke, Jon D. Observational Health Data Sciences and Informatics (OHDSI). Stud Health Technol Inform 216, 574–578 (2015).",
    );
  });

  it("falls back to the raw text of a pasted citation", () => {
    const pasted = createReferenceFromPartial({ text: "Doe J. A paper. 2020." }, 1);
    expect(formatReferenceCitation(pasted)).toBe("Doe J. A paper. 2020.");
  });
});
