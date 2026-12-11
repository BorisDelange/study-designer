import { describe, expect, it } from "vitest";
import {
  EMPTY_PROFILE,
  authoredBy,
  isValidOrcid,
  normalizeOrcid,
  parseProfile,
  profileDisplayName,
  profileInitials,
  toAuthorDetails,
} from "./user-profile";

const ada = { ...EMPTY_PROFILE, firstName: "Ada", lastName: "Lovelace", affiliation: "CHU", orcid: "0000-0002-1825-0097" };

describe("parseProfile", () => {
  it("keeps the known string fields and drops the rest", () => {
    expect(parseProfile(JSON.stringify({ firstName: "Ada", lastName: 3, extra: "x" }))).toEqual({ ...EMPTY_PROFILE, firstName: "Ada" });
  });
  it("gives an empty profile for nothing or garbage", () => {
    expect(parseProfile(null)).toEqual(EMPTY_PROFILE);
    expect(parseProfile("{not json")).toEqual(EMPTY_PROFILE);
  });
});

describe("names", () => {
  it("joins first and last name", () => {
    expect(profileDisplayName(ada)).toBe("Ada Lovelace");
    expect(profileDisplayName({ firstName: " ", lastName: "Lovelace" })).toBe("Lovelace");
  });
  it("makes initials from both names, else from one", () => {
    expect(profileInitials(ada)).toBe("AL");
    expect(profileInitials({ firstName: "ada" })).toBe("AD");
    expect(profileInitials({})).toBe("");
  });
});

describe("authoring", () => {
  it("stamps the name and the filled-in details only", () => {
    expect(authoredBy(ada)).toEqual({
      createdBy: "Ada Lovelace",
      createdByDetails: { firstName: "Ada", lastName: "Lovelace", affiliation: "CHU", orcid: "0000-0002-1825-0097" },
    });
    expect(toAuthorDetails(EMPTY_PROFILE)).toEqual({});
  });
  it("stamps nothing without a name", () => {
    expect(authoredBy({ ...EMPTY_PROFILE, email: "a@b.c" })).toEqual({});
  });
});

describe("ORCID", () => {
  it("normalizes a URL or a bare number", () => {
    expect(normalizeOrcid("https://orcid.org/0000-0002-1825-0097")).toBe("0000-0002-1825-0097");
    expect(normalizeOrcid("000000021825009x")).toBe("0000-0002-1825-009X");
  });
  it("validates the shape", () => {
    expect(isValidOrcid("0000-0002-1825-0097")).toBe(true);
    expect(isValidOrcid("1234")).toBe(false);
  });
});
