import { describe, expect, it } from "vitest";
import { APP_PAGES, isFullHeightPage, pageLabelKey, pageOfPath, pagePath, pageTitle } from "./app-pages";
import { getStudyDesignerLabels } from "./i18n";

describe("the page an address names", () => {
  it("reads the protocols' page from the root and a protocol's address", () => {
    expect(pageOfPath("/", "")).toEqual({ locale: "fr", page: "protocols" });
    expect(pageOfPath("/en", "")).toEqual({ locale: "en", page: "protocols" });
    expect(pageOfPath("/en/", "")).toEqual({ locale: "en", page: "protocols" });
    expect(pageOfPath("/protocols/1a2b3c4d/objectives", "")).toEqual({ locale: "fr", page: "protocols" });
    expect(pageOfPath("/en/protocols/1a2b3c4d", "")).toEqual({ locale: "en", page: "protocols" });
  });

  it("reads a page with or without its trailing slash, in each language", () => {
    expect(pageOfPath("/templates", "")).toEqual({ locale: "fr", page: "templates" });
    expect(pageOfPath("/templates/", "")).toEqual({ locale: "fr", page: "templates" });
    expect(pageOfPath("/en/cost-references/", "")).toEqual({ locale: "en", page: "cost-references" });
  });

  it("names no page for an unknown address, an old one, or one under a page", () => {
    expect(pageOfPath("/authors", "").page).toBeNull();
    expect(pageOfPath("/templates/x", "").page).toBeNull();
    expect(pageOfPath("/favicon.svg", "").page).toBeNull();
    expect(pageOfPath("/english", "")).toEqual({ locale: "fr", page: null });
  });

  it("takes the site's base off", () => {
    expect(pageOfPath("/docker-42/en/people", "/docker-42")).toEqual({ locale: "en", page: "people" });
    expect(pageOfPath("/docker-42", "/docker-42")).toEqual({ locale: "fr", page: "protocols" });
  });

  it("gives each page its address, which names it back", () => {
    for (const page of APP_PAGES) {
      for (const locale of ["fr", "en"] as const) {
        expect(pageOfPath(pagePath(page, locale, "/b"), "/b")).toEqual({ locale, page });
      }
    }
    expect(pagePath("protocols", "en", "")).toBe("/en/");
    expect(pagePath("vocabularies", "fr", "")).toBe("/vocabularies");
  });

  it("names each page with a label of both languages, and fills the window for two", () => {
    for (const locale of ["fr", "en"] as const) {
      const labels = getStudyDesignerLabels(locale);
      for (const page of APP_PAGES) expect(labels[pageLabelKey(page)], `${locale} ${page}`).toBeTruthy();
      expect(pageTitle(null, labels)).toContain(labels["sd.notFound.title"]);
    }
    expect(pageTitle("protocols", getStudyDesignerLabels("fr"))).toBe("Study Designer");
    expect(pageTitle("templates", getStudyDesignerLabels("en"))).toBe("Templates · Study Designer");
    expect(APP_PAGES.filter(isFullHeightPage)).toEqual(["protocols", "templates"]);
  });
});
