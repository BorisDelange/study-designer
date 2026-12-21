import { describe, expect, it } from "vitest";
import {
  CatalogError,
  catalogEntriesOf,
  fetchCatalogEntries,
  normalizeCatalogEntry,
  TEMPLATE_ENTRY_TYPE,
  filterCatalog,
  parseGitUrl,
  rawFileUrl,
  type CatalogEntry,
} from "./linkr-catalog";
import { pickLocalized } from "./linkr-preset-io";

const SCHEMA: CatalogEntry = {
  id: "omop-cdm-5-4",
  type: "schema-preset",
  git: { url: "https://framagit.org/interhop/linkr/linkr-public-content/database-schemas/omop-cdm-5.4", branch: "main" },
  name: { en: "OMOP CDM 5.4", fr: "OMOP CDM 5.4" },
  description: { en: "OMOP Common Data Model 5.4", fr: "Modèle de données commun OMOP 5.4" },
  author: { name: "A. Author" },
  lineageId: "lin-omop",
};

/** A fetch answering from a table of URL → body; anything else is a 404. */
function fakeFetch(bodies: Record<string, string>, calls: string[] = []) {
  return async (url: string) => {
    calls.push(url);
    return url in bodies ? new Response(bodies[url], { status: 200 }) : new Response("", { status: 404 });
  };
}

const catalogUrl = "https://framagit.org/api/v4/projects/interhop%2Flinkr%2Flinkr-catalog/repository/files/catalog.json/raw?ref=main";

describe("parseGitUrl / rawFileUrl", () => {
  it("builds GitLab API raw-file URLs, which allow cross-origin reads", () => {
    const source = parseGitUrl(SCHEMA.git.url, "main")!;
    expect(source).toEqual({ host: "framagit.org", project: "interhop/linkr/linkr-public-content/database-schemas/omop-cdm-5.4", branch: "main" });
    expect(rawFileUrl(source, "entity.json")).toBe(
      "https://framagit.org/api/v4/projects/interhop%2Flinkr%2Flinkr-public-content%2Fdatabase-schemas%2Fomop-cdm-5.4/repository/files/entity.json/raw?ref=main",
    );
  });

  it("tolerates a page or clone URL, and refuses anything but https", () => {
    expect(parseGitUrl("https://gitlab.com/a/b/-/tree/dev", "dev")).toEqual({ host: "gitlab.com", project: "a/b", branch: "dev" });
    expect(parseGitUrl("https://gitlab.com/a/b.git")?.project).toBe("a/b");
    expect(parseGitUrl("http://gitlab.com/a/b")).toBeNull();
    expect(parseGitUrl("https://gitlab.com/solo")).toBeNull();
  });
});

describe("fetchCatalogEntries", () => {
  const COMMUNITY = parseGitUrl("https://framagit.org/interhop/linkr/linkr-catalog")!;

  it("gives the entries as written; the caller keeps the types it reads", async () => {
    const catalog = {
      schemaVersion: 1,
      entries: [
        SCHEMA,
        { ...SCHEMA, id: "a-project", type: "project" },
        { ...SCHEMA, id: "insecure", git: { url: "http://example.org/x/y", branch: "main" } },
        { type: "schema-preset" },
      ],
    };
    const entries = await fetchCatalogEntries(COMMUNITY, fakeFetch({ [catalogUrl]: JSON.stringify(catalog) }));
    expect(catalogEntriesOf(entries, ["schema-preset"]).map((e) => e.id)).toEqual(["omop-cdm-5-4"]);
  });

  it("refuses a newer catalog format, and says when the network or the file fails", async () => {
    await expect(fetchCatalogEntries(COMMUNITY, fakeFetch({ [catalogUrl]: JSON.stringify({ schemaVersion: 2, entries: [] }) })))
      .rejects.toMatchObject({ kind: "unsupported-version" });
    await expect(fetchCatalogEntries(COMMUNITY, fakeFetch({ [catalogUrl]: "<html>" }))).rejects.toMatchObject({ kind: "malformed" });
    await expect(fetchCatalogEntries(COMMUNITY, fakeFetch({}))).rejects.toMatchObject({ kind: "not-found" });
    await expect(fetchCatalogEntries(COMMUNITY, async () => { throw new TypeError("offline"); })).rejects.toBeInstanceOf(CatalogError);
  });
});

describe("filterCatalog", () => {
  it("matches every word against name, description and author", () => {
    const text = (v: Parameters<typeof pickLocalized>[0]) => pickLocalized(v, "fr");
    expect(filterCatalog([SCHEMA], "omop commun", text)).toHaveLength(1);
    expect(filterCatalog([SCHEMA], "author", text)).toHaveLength(1);
    expect(filterCatalog([SCHEMA], "mimic", text)).toHaveLength(0);
    expect(filterCatalog([SCHEMA], "  ", text)).toHaveLength(1);
  });
});

describe("protocol templates in a catalog", () => {
  it("lists a catalog's protocol templates", async () => {
    const entry: CatalogEntry = {
      id: "chu-rennes",
      type: TEMPLATE_ENTRY_TYPE,
      git: { url: "https://framagit.org/org/templates", branch: "main", subdir: "chu" },
      name: { fr: "CHU" },
      description: {},
      lineageId: "lin-chu",
    };
    const fetchFn = async (url: string) =>
      url === catalogUrl
        ? new Response(JSON.stringify({ schemaVersion: 1, entries: [entry, SCHEMA, { id: "x", type: TEMPLATE_ENTRY_TYPE, git: { url: "http://insecure" } }] }))
        : new Response("", { status: 404 });
    const all = await fetchCatalogEntries(parseGitUrl("https://framagit.org/interhop/linkr/linkr-catalog")!, fetchFn);
    expect(catalogEntriesOf(all, [TEMPLATE_ENTRY_TYPE])).toEqual([entry]);
  });
});

describe("normalizeCatalogEntry", () => {
  it("gives an entry the shape the Catalog page renders, whatever its fields hold", () => {
    const raw = {
      ...SCHEMA,
      git: { url: SCHEMA.git.url, branch: null, subdir: 3 },
      name: { en: "OMOP", fr: 5 },
      description: ["not", "text"],
      author: { name: 42, orcid: { id: 1 }, email: "a@b.org", affiliation: { en: "Inserm" } },
      organization: { name: { fr: "CHU" }, website: null },
      badges: ["omop", 3, null],
      version: 1.2,
      status: "gone",
      license: "CC-BY-4.0",
    };
    expect(normalizeCatalogEntry(raw)).toEqual({
      id: SCHEMA.id,
      type: SCHEMA.type,
      git: { url: SCHEMA.git.url, branch: "" },
      name: { en: "OMOP" },
      description: "",
      author: { email: "a@b.org", affiliation: { en: "Inserm" } },
      organization: { name: { fr: "CHU" } },
      badges: ["omop"],
      license: "CC-BY-4.0",
      lineageId: SCHEMA.lineageId,
    });
    // A well-formed entry is kept as it is.
    expect(normalizeCatalogEntry(SCHEMA)).toEqual(SCHEMA);
  });

  it("drops what is no entry it can list: no id, no type, no https repository", () => {
    for (const e of [null, "x", { ...SCHEMA, id: 3 }, { ...SCHEMA, type: undefined }, { ...SCHEMA, git: "https://x/y" }, { ...SCHEMA, git: { url: "http://x/y" } }]) {
      expect(normalizeCatalogEntry(e)).toBeNull();
    }
  });
});
