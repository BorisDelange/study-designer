import { describe, expect, it } from "vitest";
import {
  CatalogError,
  fetchCatalogEntries,
  fetchTemplateFiles,
  isEntryOfType,
  TEMPLATE_ENTRY_TYPE,
  fetchSchemaCatalog,
  fetchSchemaFiles,
  filterCatalog,
  parseGitUrl,
  rawFileUrl,
  type CatalogEntry,
} from "./linkr-catalog";
import { pickLocalized } from "./linkr-preset-io";
import { newLibraryTemplate, readTemplateFiles } from "./protocol-template-library";
import { DEFAULT_TEMPLATE } from "./protocol-template";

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

describe("fetchSchemaCatalog", () => {
  it("keeps the schema entries only, and drops malformed ones", async () => {
    const catalog = {
      schemaVersion: 1,
      entries: [
        SCHEMA,
        { ...SCHEMA, id: "a-project", type: "project" },
        { ...SCHEMA, id: "insecure", git: { url: "http://example.org/x/y", branch: "main" } },
        { type: "schema-preset" },
      ],
    };
    const entries = await fetchSchemaCatalog(fakeFetch({ [catalogUrl]: JSON.stringify(catalog) }));
    expect(entries.map((e) => e.id)).toEqual(["omop-cdm-5-4"]);
  });

  it("refuses a newer catalog format, and says when the network or the file fails", async () => {
    await expect(fetchSchemaCatalog(fakeFetch({ [catalogUrl]: JSON.stringify({ schemaVersion: 2, entries: [] }) })))
      .rejects.toMatchObject({ kind: "unsupported-version" });
    await expect(fetchSchemaCatalog(fakeFetch({ [catalogUrl]: "<html>" }))).rejects.toMatchObject({ kind: "malformed" });
    await expect(fetchSchemaCatalog(fakeFetch({}))).rejects.toMatchObject({ kind: "not-found" });
    await expect(fetchSchemaCatalog(async () => { throw new TypeError("offline"); })).rejects.toBeInstanceOf(CatalogError);
  });
});

describe("fetchSchemaFiles", () => {
  const source = parseGitUrl(SCHEMA.git.url, "main")!;

  it("reads entity.json, mapping.json and, when there is one, schema.ddl", async () => {
    const calls: string[] = [];
    const files = await fetchSchemaFiles(SCHEMA, fakeFetch({
      [rawFileUrl(source, "entity.json")]: "{}",
      [rawFileUrl(source, "mapping.json")]: "{ }",
    }, calls));
    expect(files).toEqual({ "entity.json": "{}", "mapping.json": "{ }" });
    expect(calls).toHaveLength(3);
  });

  it("reads from the entry's subfolder, and fails without a mapping", async () => {
    const entry = { ...SCHEMA, git: { ...SCHEMA.git, subdir: "schemas/omop" } };
    const files = await fetchSchemaFiles(entry, fakeFetch({
      [rawFileUrl(source, "schemas/omop/entity.json")]: "{}",
      [rawFileUrl(source, "schemas/omop/mapping.json")]: "{}",
      [rawFileUrl(source, "schemas/omop/schema.ddl")]: "CREATE TABLE person ();",
    }));
    expect(files["schema.ddl"]).toBe("CREATE TABLE person ();");
    await expect(fetchSchemaFiles(SCHEMA, fakeFetch({ [rawFileUrl(source, "entity.json")]: "{}" })))
      .rejects.toMatchObject({ kind: "not-found" });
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
  it("lists a catalog's protocol templates and installs one with its Word files", async () => {
    const entry: CatalogEntry = {
      id: "chu-rennes",
      type: TEMPLATE_ENTRY_TYPE,
      git: { url: "https://framagit.org/org/templates", branch: "main", subdir: "chu" },
      name: { fr: "CHU" },
      description: {},
      lineageId: "lin-chu",
    };
    const library = newLibraryTemplate(DEFAULT_TEMPLATE, { fr: "CHU" });
    library.template.exports = [...(library.template.exports ?? []), { id: "w1", format: "docx", name: { fr: "CPP" } }];
    const raw = (file: string) => `https://framagit.org/api/v4/projects/org%2Ftemplates/repository/files/${encodeURIComponent(`chu/${file}`)}/raw?ref=main`;
    const fetchFn = async (url: string) => {
      if (url === catalogUrl) return new Response(JSON.stringify({ schemaVersion: 1, entries: [entry, SCHEMA, { id: "x", type: TEMPLATE_ENTRY_TYPE, git: { url: "http://insecure" } }] }));
      if (url === raw("template.json")) return new Response(JSON.stringify({ template: library.template, versions: [] }));
      if (url === raw("exports/w1.docx")) return new Response(new Uint8Array([7, 8]));
      return new Response("", { status: 404 });
    };
    const all = await fetchCatalogEntries(parseGitUrl("https://framagit.org/interhop/linkr/linkr-catalog")!, fetchFn);
    expect(all.filter((e) => isEntryOfType(e, TEMPLATE_ENTRY_TYPE)).map((e) => (e as CatalogEntry).id)).toEqual(["chu-rennes"]);

    const files = await fetchTemplateFiles(entry, fetchFn);
    expect(Object.keys(files).sort()).toEqual(["exports/w1.docx", "template.json"]);
    const read = await readTemplateFiles(files);
    expect(read?.entry.template.lineageId).toBe(library.template.lineageId);
    expect(new Uint8Array(read!.files.get("w1")!)).toEqual(new Uint8Array([7, 8]));
  });
});
