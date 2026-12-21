import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { Page } from "@playwright/test";
import { expect, gitRepo, openApp, test, waitForIsland } from "./fixtures";

async function openCatalog(page: Page, path = "/catalog"): Promise<void> {
  await page.goto(path);
  await waitForIsland(page, "CatalogApp");
}

const TEMPLATE = (() => {
  const template = {
    id: "shared",
    lineageId: "lin-shared",
    version: "1.0.0",
    name: { fr: "Appel régional", en: "Regional call" },
    description: {},
    groups: [{ id: "study", label: { fr: "Étude", en: "Study" }, hue: "blue" }],
    sections: [
      { kind: "builtin", id: "general-info", group: "study" },
      { kind: "builtin", id: "export", group: "study" },
    ],
  };
  return JSON.stringify({ template, versions: [{ version: "1.0.0", publishedAt: "", template }] });
})();

/**
 * Two catalogs on two forges, answered here so the journey runs offline: Linkr's community one
 * (a template, a data model, and a Linkr project Study Designer does not list) and an
 * organisation's. Counts each catalog's reads.
 */
async function mockCatalogs(page: Page, communityName = "Appel régional"): Promise<{ community: number; org: number }> {
  const reads = { community: 0, org: 0 };
  const entry = (id: string, type: string, name: string, repo: string) => ({ id, type, git: { url: repo, branch: "main" }, name: { fr: name, en: name }, description: { fr: "Pour le test" }, lineageId: `lin-${id}`, version: "1.0.0", author: { name: "InterHop" } });
  await page.route(/^https:\/\/(framagit\.org|gitlab\.example\.org)\/api\/v4\/projects\//, async (route) => {
    const url = decodeURIComponent(route.request().url());
    if (url.includes("linkr-catalog/repository/files/catalog.json")) {
      reads.community++;
      return route.fulfill({ json: { schemaVersion: 1, entries: [
        entry("shared", "protocol-template", communityName, "https://framagit.org/org/shared"),
        entry("demo", "schema-preset", "Modèle démo", "https://framagit.org/org/demo"),
        entry("a-project", "project", "Un projet Linkr", "https://framagit.org/org/project"),
      ] } });
    }
    if (url.includes("research/catalog/repository/files/catalog.json")) {
      reads.org++;
      return route.fulfill({ json: { schemaVersion: 1, entries: [entry("chu", "schema-preset", "Entrepôt du CHU", "https://gitlab.example.org/research/warehouse")] } });
    }
    const repo = gitRepo(url, "org/shared", { "template.json": TEMPLATE });
    if (repo) return route.fulfill(repo);
    return route.fulfill({ status: 404, body: "" });
  });
  return reads;
}

test("the catalog page: in the sidebar before Versioning, nothing fetched until asked, filtered by type, a template installed", async ({ page }) => {
  const reads = await mockCatalogs(page);
  await openCatalog(page);
  const nav = page.getByTestId("app-sidebar").getByRole("navigation").first();
  const links = await nav.getByRole("link").allTextContents();
  expect(links.indexOf("Catalogue")).toBe(links.indexOf("Versioning et export") - 1);
  await expect(page.getByTestId("app-sidebar").getByRole("link", { name: "Catalogue" })).toHaveAttribute("aria-current", "page");

  await expect(page.getByText("Catalogue non chargé")).toBeVisible();
  await expect(page.getByText("Le charger contacte framagit.org")).toBeVisible();
  expect(reads.community).toBe(0);
  await page.getByRole("button", { name: "Charger le catalogue" }).click();
  await expect(page.getByText("Appel régional", { exact: true })).toBeVisible();
  await expect(page.getByText("Modèle démo", { exact: true })).toBeVisible();
  await expect(page.getByText("Un projet Linkr")).toHaveCount(0);

  // Filtered by type in the list toolbar's popover, as Linkr's.
  await page.getByRole("button", { name: "Filtres" }).click();
  await page.getByRole("menuitemcheckbox", { name: "Modèles de données" }).click();
  await expect(page.getByText("Appel régional", { exact: true })).toHaveCount(0);
  await page.getByRole("menuitemcheckbox", { name: "Modèles de données" }).click();
  await page.keyboard.press("Escape");
  await expect(page.getByText("Appel régional", { exact: true })).toBeVisible();

  // A card: its type, version, author and licence; Install, then Installed.
  const call = page.getByRole("button", { name: "Appel régional", exact: true });
  await expect(call).toContainText("Template de protocole");
  await call.getByRole("button", { name: "Installer" }).click();
  await expect(call.getByRole("button", { name: "Installé" })).toBeVisible();
  await page.goto("/templates");
  await waitForIsland(page, "ProtocolTemplatesApp");
  await expect(page.getByRole("button", { name: "Appel régional", exact: true })).toBeVisible();

  // Opened on a type from its address (the protocol's data model section links there).
  await openCatalog(page, "/catalog?type=schema-preset");
  await expect(page.getByText("Modèle démo", { exact: true })).toBeVisible();
  await expect(page.getByText("Appel régional", { exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Filtres" }).click();
  await expect(page.getByRole("menuitemcheckbox", { name: "Modèles de données" })).toHaveAttribute("aria-checked", "true");
});

test("the catalog page: a catalog is kept in this browser with the date of its last load; Refresh fetches it again", async ({ page }) => {
  const reads = await mockCatalogs(page);
  await openCatalog(page);
  await page.getByRole("button", { name: "Charger le catalogue" }).click();
  await expect(page.getByTestId("catalog-fetched-at")).toHaveText(/^Mis à jour le \d{1,2} \S+ \d{4} à \d{2}:\d{2}$/);
  expect(reads.community).toBe(1);

  // After a reload: shown at once, not fetched again.
  await openCatalog(page);
  await expect(page.getByText("Appel régional", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Charger le catalogue" })).toHaveCount(0);
  expect(reads.community).toBe(1);

  await page.evaluate(() => {
    const stored = JSON.parse(localStorage.getItem("linkr-sd-catalog-cache:community")!);
    localStorage.setItem("linkr-sd-catalog-cache:community", JSON.stringify({ ...stored, fetchedAt: "2026-01-02T10:00:00Z" }));
  });
  await openCatalog(page);
  await expect(page.getByTestId("catalog-fetched-at")).toContainText("2 janvier 2026");
  await page.unrouteAll();
  const later = await mockCatalogs(page, "Appel régional, nouvelle version");
  await page.getByRole("button", { name: "Actualiser" }).click();
  await expect(page.getByText("Appel régional, nouvelle version", { exact: true })).toBeVisible();
  await expect(page.getByTestId("catalog-fetched-at")).not.toContainText("2 janvier 2026");
  expect(later.community).toBe(1);

  // A refresh that fails keeps the catalog shown and says so.
  await page.unrouteAll();
  await page.route("https://framagit.org/api/v4/projects/**", (route) => route.abort());
  await page.getByRole("button", { name: "Actualiser" }).click();
  await expect(page.getByRole("alert")).toContainText("n'a pas pu être actualisé");
  await expect(page.getByText("Appel régional, nouvelle version", { exact: true })).toBeVisible();

  // A stored catalog that cannot be read is ignored: the page offers to load it.
  await page.evaluate(() => localStorage.setItem("linkr-sd-catalog-cache:community", "{not json"));
  await openCatalog(page);
  await expect(page.getByRole("button", { name: "Charger le catalogue" })).toBeVisible();
});

test("the catalog page: another catalog added (loaded at once), picked, removed after asking; the community one put back", async ({ page }) => {
  const reads = await mockCatalogs(page);
  await openCatalog(page);
  await page.getByRole("button", { name: "Gérer les catalogues" }).click();
  const dialog = page.getByRole("dialog", { name: "Catalogues" });
  await expect(dialog).toContainText("https://framagit.org/interhop/linkr/linkr-catalog");
  await dialog.getByRole("button", { name: "Ajouter un catalogue" }).click();
  const form = page.getByRole("dialog", { name: "Ajouter un catalogue" });
  await form.getByLabel("Adresse du dépôt").fill("https://framagit.org/interhop/linkr/linkr-catalog.git");
  await form.getByRole("button", { name: "Ajouter", exact: true }).click();
  await expect(form).toContainText("Donnez un nom au catalogue.");
  await form.getByLabel("Nom").fill("Catalogue du CHU");
  await form.getByRole("button", { name: "Ajouter", exact: true }).click();
  await expect(form).toContainText("Ce dépôt est déjà dans la liste.");
  await form.getByLabel("Adresse du dépôt").fill("gitlab.example.org/research/catalog");
  await form.getByRole("button", { name: "Ajouter", exact: true }).click();
  await expect(form).toContainText("Ce n'est pas l'adresse https d'un dépôt");
  await form.getByLabel("Adresse du dépôt").fill("https://gitlab.example.org/research/catalog");
  await form.getByRole("button", { name: "Ajouter", exact: true }).click();
  await page.keyboard.press("Escape");

  // The new catalog is the one shown, loaded at once.
  await expect(page.getByRole("combobox", { name: "Catalogue affiché" })).toHaveText("Catalogue du CHU");
  await expect(page.getByText("Entrepôt du CHU", { exact: true })).toBeVisible();
  expect(reads).toEqual({ community: 0, org: 1 });
  await page.getByRole("combobox", { name: "Catalogue affiché" }).click();
  await page.getByRole("option", { name: "Catalogue communautaire" }).click();
  await expect(page.getByText("Catalogue non chargé")).toBeVisible();

  // Kept across a reload; removed after asking, the community one too, then put back.
  await openCatalog(page);
  await page.getByRole("button", { name: "Gérer les catalogues" }).click();
  for (const name of ["Catalogue du CHU", "Catalogue communautaire"]) {
    await dialog.getByRole("button", { name: `Retirer ${name}` }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Supprimer" }).click();
  }
  await expect(dialog).toContainText("Aucun catalogue");
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(page.locator("main").getByText("Aucun catalogue")).toBeVisible();
  await page.getByRole("button", { name: "Rétablir le catalogue communautaire" }).click();
  await expect(page.getByRole("combobox", { name: "Catalogue affiché" })).toHaveText("Catalogue communautaire");
});

test("importing a protocol from its git repository: its backup's files, read from a public repository", async ({ page }) => {
  const legacy = readFileSync(fileURLToPath(new URL("../src/lib/study-designer/testing/legacy-study-file.json", import.meta.url)), "utf8");
  await page.route("https://framagit.org/api/v4/projects/**", async (route) => {
    const url = decodeURIComponent(route.request().url());
    const repo = gitRepo(url, "org/legacy-study", { "protocol.json": legacy, "README.md": "A study" });
    if (repo) return route.fulfill(repo);
    return route.fulfill({ status: 404, body: "" });
  });
  await openApp(page);
  await page.getByRole("button", { name: "Importer" }).click();
  const dialog = page.getByRole("dialog", { name: "Importer un protocole" });
  // A protocol has no catalog type in Linkr: a file or a repository.
  await expect(dialog.getByRole("tab")).toHaveText(["Fichier ZIP", "Depuis Git"]);
  await dialog.getByRole("tab", { name: "Depuis Git" }).click();
  await dialog.getByLabel("Adresse du dépôt").fill("https://framagit.org/org/legacy-study/-/tree/main");
  await dialog.getByRole("button", { name: "Importer depuis Git" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole("button", { name: "LEGACY-TEST", exact: true })).toBeVisible();
});

test("the catalog page: an entry with malformed fields still shows, and one read from another site asks first", async ({ page }) => {
  await page.route(/^https:\/\/(framagit\.org|gitlab\.example\.org)\/api\/v4\/projects\//, async (route) => {
    const url = decodeURIComponent(route.request().url());
    if (url.includes("linkr-catalog/repository/files/catalog.json")) {
      return route.fulfill({ json: { schemaVersion: 1, entries: [
        { id: "odd", type: "protocol-template", lineageId: "lin-shared", git: { url: "https://gitlab.example.org/org/shared", branch: null }, name: { fr: "Appel ailleurs" }, description: 3, author: { name: 42, orcid: {} }, organization: { website: null }, badges: ["tag", 7], version: { major: 1 } },
      ] } });
    }
    const repo = gitRepo(url, "org/shared", { "template.json": TEMPLATE });
    if (repo) return route.fulfill(repo);
    return route.fulfill({ status: 404, body: "" });
  });
  await openCatalog(page);
  await page.getByRole("button", { name: "Charger le catalogue" }).click();
  const card = page.getByRole("button", { name: "Appel ailleurs", exact: true });
  await expect(card).toBeVisible();
  await expect(card).toContainText("tag");

  await card.getByRole("button", { name: "Installer" }).click();
  const ask = page.getByRole("alertdialog", { name: "Installer depuis un autre site ?" });
  await expect(ask).toContainText("gitlab.example.org");
  await expect(ask).toContainText("framagit.org");
  await ask.getByRole("button", { name: "Annuler" }).click();
  await expect(card.getByRole("button", { name: "Installer" })).toBeVisible();

  await card.getByRole("button", { name: "Installer" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Installer" }).click();
  await expect(card.getByRole("button", { name: "Installé" })).toBeVisible();
});
