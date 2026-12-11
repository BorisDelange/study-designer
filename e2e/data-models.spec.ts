import { readFileSync } from "node:fs";
import type { Page } from "@playwright/test";
import JSZip from "jszip";
import { expect, openApp, test, waitForIsland } from "./fixtures";

async function openDataModels(page: Page, path = "/data-models"): Promise<void> {
  await page.goto(path);
  await waitForIsland(page, "DataModelsApp");
}

const card = (page: Page, name: string) => page.getByRole("button", { name, exact: true });

async function cardMenu(page: Page, name: string, item: string) {
  await card(page, name).getByRole("button", { name: "Actions" }).click();
  await page.getByRole("menuitem", { name: item }).click();
}

/** Linkr's catalog, on framagit: answered here so the journey runs offline. */
async function mockCatalog(page: Page) {
  const repo = "https://framagit.org/interhop/linkr/linkr-public-content/database-schemas/demo-schema";
  await page.route("https://framagit.org/api/v4/projects/**", async (route) => {
    const url = decodeURIComponent(route.request().url());
    const body = url.includes("linkr-catalog/repository/files/catalog.json")
      ? { schemaVersion: 1, entries: [
          { id: "demo-schema", type: "schema-preset", git: { url: repo, branch: "main" }, name: { en: "Demo model", fr: "Modèle démo" }, description: { fr: "Pour le test" }, lineageId: "lin-demo", version: "0.1.0" },
          { id: "a-project", type: "project", git: { url: repo, branch: "main" }, name: { en: "A project" }, description: {} },
        ] }
      : url.includes("demo-schema/repository/files/entity.json")
        ? { entityId: "demo-schema", type: "schema-preset", name: { en: "Demo model", fr: "Modèle démo" }, lineageId: "lin-demo", version: "0.1.0", appVersion: "2.4.7", minAppVersion: "2.4.3" }
        : url.includes("demo-schema/repository/files/mapping.json")
          ? { formatVersion: 2, patient: { from: { table: "person", alias: "p" }, fields: { patient_id: "p.person_id" } } }
          : null;
    await (body ? route.fulfill({ json: body }) : route.fulfill({ status: 404, body: "" }));
  });
}

test("data models: create, rename, export for Linkr, import back, install from the catalog, delete", async ({ page }) => {
  await mockCatalog(page);
  await openDataModels(page);
  await expect(page.getByRole("heading", { name: "Modèles de données", level: 1 })).toBeVisible();
  await expect(page.getByTestId("app-sidebar").getByRole("link", { name: "Modèles de données" })).toHaveAttribute("aria-current", "page");
  // No model ships with the app: the empty page points to Linkr's catalog and to import.
  await expect(page.getByText("Aucun modèle de données enregistré")).toBeVisible();
  await expect(page.getByTestId("data-model-card")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Importer" })).toHaveCount(2);
  await page.getByRole("button", { name: "Parcourir le catalogue Linkr" }).click();
  await expect(page.getByRole("tab", { name: /Catalogue Linkr/ })).toHaveAttribute("aria-selected", "true");
  await page.getByRole("tab", { name: /Modèles de données/ }).click();

  // A new model, from the default OMOP 5.4, its patient table in another schema.
  await page.getByRole("button", { name: "Nouveau modèle de données" }).click();
  const create = page.getByRole("dialog", { name: "Nouveau modèle de données" });
  await expect(create.getByRole("combobox", { name: "Partir de" })).toHaveText("OMOP CDM v5.4 (défaut)");
  await create.getByLabel("Nom du modèle de données").fill("Entrepôt CHU");
  await create.getByLabel("Nom de la table").first().fill("cdm.person");
  await create.getByRole("button", { name: "Créer" }).click();
  await expect(card(page, "Entrepôt CHU")).toBeVisible();

  // Renamed in its edit dialog; Save waits for a change.
  await card(page, "Entrepôt CHU").click();
  const edit = page.getByRole("dialog", { name: "Modifier le modèle de données" });
  await expect(edit.getByRole("button", { name: "Enregistrer" })).toBeDisabled();
  await edit.getByLabel("Nom du modèle de données").fill("Entrepôt du CHU");
  await edit.getByRole("button", { name: "Enregistrer" }).click();
  await expect(card(page, "Entrepôt du CHU")).toBeVisible();

  // Exported for Linkr, then imported back: recognized by its lineage.
  const pending = page.waitForEvent("download");
  await cardMenu(page, "Entrepôt du CHU", "Exporter pour Linkr");
  const zip = await pending;
  expect(zip.suggestedFilename()).toBe("entrepot-chu.zip");
  const files = await JSZip.loadAsync(readFileSync((await zip.path())!));
  // Linkr writes a schema-qualified table as its schema and table.
  expect(JSON.parse(await files.file("mapping.json")!.async("string")).patient.from).toMatchObject({ schema: "cdm", table: "person" });

  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Importer" }).click();
  await (await chooser).setFiles((await zip.path())!);
  await page.getByRole("alertdialog", { name: "Ce modèle de données est déjà présent" }).getByRole("button", { name: "Garder les deux" }).click();
  await expect(card(page, "Entrepôt du CHU (copie)")).toBeVisible();

  // Nothing is fetched before the user asks.
  await page.getByRole("tab", { name: /Catalogue Linkr/ }).click();
  await page.getByRole("button", { name: "Charger le catalogue" }).click();
  await expect(page.getByText("Modèle démo", { exact: true })).toBeVisible();
  await expect(page.getByText("A project")).toHaveCount(0);
  await page.getByRole("button", { name: "Installer" }).click();
  await expect(page.getByRole("status")).toContainText("« Modèle démo » a été ajouté à vos modèles de données");
  await expect(page.getByText("Installé", { exact: true })).toBeVisible();

  // Deleted after asking.
  await page.getByRole("tab", { name: /Modèles de données/ }).click();
  await expect(page.getByTestId("data-model-card")).toHaveCount(3);
  await cardMenu(page, "Entrepôt du CHU (copie)", "Supprimer");
  await page.getByRole("alertdialog", { name: "Supprimer le modèle de données" }).getByRole("button", { name: "Supprimer" }).click();
  await expect(card(page, "Entrepôt du CHU (copie)")).toHaveCount(0);
  await expect(page.getByTestId("data-model-card")).toHaveCount(2);

  // Kept across a reload.
  await openDataModels(page);
  await expect(card(page, "Entrepôt du CHU")).toBeVisible();
  await expect(card(page, "Modèle démo")).toBeVisible();
});

async function openDataModelSection(page: Page) {
  await openApp(page);
  await page.getByRole("button", { name: "IMPACT", exact: true }).click();
  await page.getByRole("button", { name: "Avancé" }).click();
  await page.locator("aside").getByRole("button", { name: "Modèle de données" }).click();
  await expect(page.getByRole("heading", { name: "Modèle de données", level: 2 })).toBeVisible();
}

test("data models: a protocol picks one, shows its tables, its SQL follows, and takes a later change", async ({ page }) => {
  // A new protocol reads the default OMOP CDM v5.4, and says where other models come from.
  await openDataModelSection(page);
  const select = page.getByRole("combobox", { name: "Modèle de données utilisé" });
  await expect(select).toHaveText("OMOP CDM v5.4 (défaut)");
  await expect(page.getByRole("status")).toContainText("modèle de données par défaut");
  await expect(page.getByRole("link", { name: "Parcourir le catalogue Linkr" })).toHaveAttribute("href", "/data-models?tab=catalog");
  await expect(page.getByRole("link", { name: "Gérer les modèles de données" })).toHaveAttribute("href", "/data-models");
  await expect(page.getByTestId("data-model-summary")).toContainText("person");

  await openDataModels(page);
  await page.getByRole("button", { name: "Nouveau modèle de données" }).click();
  const create = page.getByRole("dialog", { name: "Nouveau modèle de données" });
  await create.getByLabel("Nom du modèle de données").fill("Entrepôt du CHU");
  await create.getByLabel("Nom de la table").first().fill("cdm.person");
  await create.getByRole("button", { name: "Créer" }).click();
  await expect(card(page, "Entrepôt du CHU")).toBeVisible();

  await openDataModelSection(page);
  await select.click();
  await page.getByRole("option", { name: "Entrepôt du CHU" }).click();
  await expect(select).toHaveText("Entrepôt du CHU");
  await expect(page.getByTestId("data-model-summary")).toContainText("cdm.person");

  // The SQL reads the chosen model's tables.
  await page.locator("aside").getByRole("button", { name: "Scripts" }).click();
  const pending = page.waitForEvent("download");
  await page.getByRole("button", { name: "Tout télécharger (.zip)" }).click();
  const scripts = await JSZip.loadAsync(readFileSync((await (await pending).path())!));
  const sql = await Promise.all(Object.values(scripts.files).filter((f) => !f.dir).map((f) => f.async("string")));
  expect(sql.join("\n")).toContain("cdm.person");

  // The model changes on its page: the protocol says so and takes the change on request.
  await openDataModels(page);
  await card(page, "Entrepôt du CHU").click();
  const edit = page.getByRole("dialog", { name: "Modifier le modèle de données" });
  await edit.getByLabel("Nom de la table").first().fill("warehouse.person");
  await edit.getByRole("button", { name: "Enregistrer" }).click();

  await openDataModelSection(page);
  await expect(page.getByRole("status")).toContainText("« Entrepôt du CHU » a changé");
  await expect(page.getByTestId("data-model-summary")).toContainText("cdm.person");
  await page.getByRole("button", { name: "Mettre à jour" }).click();
  await expect(page.getByTestId("data-model-summary")).toContainText("warehouse.person");
  await expect(page.getByRole("status")).toHaveCount(0);

  // The default stays offered: the protocol goes back to it.
  await select.click();
  await page.getByRole("option", { name: "OMOP CDM v5.4 (défaut)" }).click();
  await expect(select).toHaveText("OMOP CDM v5.4 (défaut)");
  await expect(page.getByTestId("data-model-summary")).not.toContainText("warehouse.person");
});

test("data models: a protocol on a model Study Designer no longer ships keeps its mapping and can save it", async ({ page }) => {
  await openApp(page);
  await page.waitForFunction(() => localStorage.getItem("linkr-study-designer") !== null);
  // As saved when OMOP CDM v5.3 was a built-in model; written from another page, which
  // does not hold the protocols' state.
  await openDataModels(page);
  await page.evaluate(() => {
    const state = JSON.parse(localStorage.getItem("linkr-study-designer")!);
    for (const p of state.projects) p.schema = { ...p.schema, presetId: "omop-5.3", presetLabel: "OMOP CDM v5.3" };
    localStorage.setItem("linkr-study-designer", JSON.stringify(state));
  });

  await openDataModelSection(page);
  const select = page.getByRole("combobox", { name: "Modèle de données utilisé" });
  await expect(select).toHaveText("OMOP CDM v5.3");
  await expect(page.getByRole("status")).toContainText("n'est pas dans ce navigateur");
  await expect(page.getByTestId("data-model-summary")).toContainText("visit_occurrence");

  await page.getByRole("button", { name: "Enregistrer dans mes modèles de données" }).click();
  const dialog = page.getByRole("dialog", { name: "Enregistrer dans mes modèles de données" });
  await expect(dialog.getByLabel("Nom du modèle de données")).toHaveValue("OMOP CDM v5.3");
  await dialog.getByRole("button", { name: "Enregistrer" }).click();
  await expect(select).toHaveText("OMOP CDM v5.3");
  await expect(page.getByRole("status")).toHaveCount(0);

  await openDataModels(page);
  await expect(card(page, "OMOP CDM v5.3")).toBeVisible();
});

test("data models: the English page", async ({ page }) => {
  await openDataModels(page, "/en/data-models");
  await expect(page.getByRole("heading", { name: "Data models", level: 1 })).toBeVisible();
  await expect(page.getByText("Your warehouse's tables, to generate the protocols' SQL.")).toBeVisible();
  await expect(page.getByText("No saved data models")).toBeVisible();
  await expect(page.getByRole("button", { name: "Browse the Linkr catalog" })).toBeVisible();
});
