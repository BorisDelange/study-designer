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
  await expect(page.getByText("Aucun modèle de données enregistré")).toBeVisible();

  // The built-in models are there, read-only.
  await card(page, "OMOP CDM v5.4").click();
  const view = page.getByRole("dialog", { name: "OMOP CDM v5.4" });
  await expect(view.getByText("Modèle intégré, en lecture seule")).toBeVisible();
  await expect(view.getByRole("textbox")).toHaveCount(0);
  await view.getByRole("button", { name: "Fermer" }).first().click();

  // A new model, from OMOP 5.4, its patient table in another schema.
  await page.getByRole("button", { name: "Nouveau modèle de données" }).click();
  const create = page.getByRole("dialog", { name: "Nouveau modèle de données" });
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
  await expect(page.getByTestId("data-model-card")).toHaveCount(3 + 4);
  await cardMenu(page, "Entrepôt du CHU (copie)", "Supprimer");
  await page.getByRole("alertdialog", { name: "Supprimer le modèle de données" }).getByRole("button", { name: "Supprimer" }).click();
  await expect(card(page, "Entrepôt du CHU (copie)")).toHaveCount(0);
  await expect(page.getByTestId("data-model-card")).toHaveCount(2 + 4);

  // Kept across a reload.
  await openDataModels(page);
  await expect(card(page, "Entrepôt du CHU")).toBeVisible();
  await expect(card(page, "Modèle démo")).toBeVisible();
});

test("data models: a protocol picks one, shows its tables, its SQL follows, and takes a later change", async ({ page }) => {
  await openDataModels(page);
  await cardMenu(page, "OMOP CDM v5.4", "Dupliquer");
  await card(page, "OMOP CDM v5.4 (copie)").click();
  const edit = page.getByRole("dialog", { name: "Modifier le modèle de données" });
  await edit.getByLabel("Nom du modèle de données").fill("Entrepôt du CHU");
  await edit.getByLabel("Nom de la table").first().fill("cdm.person");
  await edit.getByRole("button", { name: "Enregistrer" }).click();
  await expect(card(page, "Entrepôt du CHU")).toBeVisible();

  await openApp(page);
  await page.getByRole("button", { name: "IMPACT", exact: true }).click();
  await page.getByRole("button", { name: "Avancé" }).click();
  await page.locator("aside").getByRole("button", { name: "Modèle de données" }).click();
  await expect(page.getByRole("heading", { name: "Modèle de données", level: 2 })).toBeVisible();
  await expect(page.getByRole("link", { name: "Gérer les modèles de données" })).toHaveAttribute("href", "/data-models");

  const select = page.getByRole("combobox", { name: "Modèle de données utilisé" });
  await expect(select).toHaveText("OMOP CDM v5.4");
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
  await edit.getByLabel("Nom de la table").first().fill("warehouse.person");
  await edit.getByRole("button", { name: "Enregistrer" }).click();

  await openApp(page);
  await page.getByRole("button", { name: "IMPACT", exact: true }).click();
  await page.locator("aside").getByRole("button", { name: "Modèle de données" }).click();
  await expect(page.getByRole("status")).toContainText("« Entrepôt du CHU » a changé");
  await expect(page.getByTestId("data-model-summary")).toContainText("cdm.person");
  await page.getByRole("button", { name: "Mettre à jour" }).click();
  await expect(page.getByTestId("data-model-summary")).toContainText("warehouse.person");
  await expect(page.getByRole("status")).toHaveCount(0);
});

test("data models: the English page", async ({ page }) => {
  await openDataModels(page, "/en/data-models");
  await expect(page.getByRole("heading", { name: "Data models", level: 1 })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Built-in models" })).toBeVisible();
  await expect(card(page, "MIMIC-IV")).toBeVisible();
});
