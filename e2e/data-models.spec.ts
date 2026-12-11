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

/** Linkr's catalog, on framagit: answered here so the journey runs offline. Counts the catalog's reads. */
async function mockCatalog(page: Page, entryName = "Modèle démo"): Promise<{ catalogReads: number }> {
  const calls = { catalogReads: 0 };
  const repo = "https://framagit.org/interhop/linkr/linkr-public-content/database-schemas/demo-schema";
  await page.route("https://framagit.org/api/v4/projects/**", async (route) => {
    const url = decodeURIComponent(route.request().url());
    if (url.includes("linkr-catalog/repository/files/catalog.json")) calls.catalogReads++;
    const body = url.includes("linkr-catalog/repository/files/catalog.json")
      ? { schemaVersion: 1, entries: [
          { id: "demo-schema", type: "schema-preset", git: { url: repo, branch: "main" }, name: { en: "Demo model", fr: entryName }, description: { fr: "Pour le test" }, lineageId: "lin-demo", version: "0.1.0" },
          { id: "a-project", type: "project", git: { url: repo, branch: "main" }, name: { en: "A project" }, description: {} },
        ] }
      : url.includes("demo-schema/repository/files/entity.json")
        ? { entityId: "demo-schema", type: "schema-preset", name: { en: "Demo model", fr: "Modèle démo" }, lineageId: "lin-demo", version: "0.1.0", appVersion: "2.4.7", minAppVersion: "2.4.3" }
        : url.includes("demo-schema/repository/files/mapping.json")
          ? { formatVersion: 2, patient: { from: { table: "person", alias: "p" }, fields: { patient_id: "p.person_id" } } }
          : null;
    await (body ? route.fulfill({ json: body }) : route.fulfill({ status: 404, body: "" }));
  });
  return calls;
}

/** The back link of a model's page (the sidebar has a link of the same name). */
const backLink = (page: Page) => page.locator("main").getByRole("link", { name: "Modèles de données", exact: true });

/** A Linkr schema preset export, as Linkr writes it: made and edited in Linkr. */
async function linkrPresetZip(version: string, patientSchema: string): Promise<{ name: string; mimeType: string; buffer: Buffer }> {
  const zip = new JSZip();
  zip.file("entity.json", JSON.stringify({
    entityId: "entrepot-chu", type: "schema-preset", name: { fr: "Entrepôt du CHU", en: "Hospital warehouse" },
    description: { fr: "L'entrepôt de réanimation" }, lineageId: "lin-chu", version, createdBy: "Ada Lovelace",
    createdAt: "2026-01-02T00:00:00Z", appVersion: "2.4.7", minAppVersion: "2.4.3",
  }));
  zip.file("mapping.json", JSON.stringify({
    formatVersion: 2,
    patient: {
      from: { schema: patientSchema, table: "person", alias: "p" },
      fields: { patient_id: "p.person_id", birth_date: "p.birth_datetime", gender_source_value: "p.gender_source_value" },
      genderValues: { male: "M", female: "F" },
    },
    visit: { from: { table: "visit_occurrence", alias: "v" }, fields: { visit_id: "v.visit_occurrence_id", patient_id: "v.person_id", start_datetime: "v.visit_start_datetime" } },
    concepts: [{ key: "concept", from: { table: "concept", alias: "d" }, fields: { concept_id: "d.concept_id", concept_name: "d.concept_name" } }],
    events: [{ label: "Measurement", from: { table: "measurement", alias: "e" }, fields: { patient_id: "e.person_id", concept_id: "e.measurement_concept_id", start_datetime: "e.measurement_datetime" } }],
    // A part Study Designer does not show: kept, and exported back as it came.
    note: { from: { table: "note", alias: "n" }, fields: { note_id: "n.note_id" } },
  }));
  zip.file("schema.ddl", "CREATE TABLE person (person_id bigint);\nCREATE TABLE measurement (measurement_id bigint);\n");
  return { name: "entrepot-chu.zip", mimeType: "application/zip", buffer: await zip.generateAsync({ type: "nodebuffer" }) };
}

async function importFile(page: Page, file: { name: string; mimeType: string; buffer: Buffer }) {
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Importer" }).first().click();
  await (await chooser).setFiles(file);
}

test("data models: read-only, imported from Linkr, opened on their own page as in Linkr, exported back, installed from the catalog, deleted", async ({ page }) => {
  await mockCatalog(page);
  await openDataModels(page);
  await expect(page.getByRole("heading", { name: "Modèles de données", level: 1 })).toBeVisible();
  await expect(page.getByTestId("app-sidebar").getByRole("link", { name: "Modèles de données" })).toHaveAttribute("aria-current", "page");
  // No model ships with the app, and none is made here: the page points to Linkr, its catalog and import.
  await expect(page.getByText("Aucun modèle de données enregistré")).toBeVisible();
  await expect(page.getByTestId("data-model-card")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Nouveau modèle de données" })).toHaveCount(0);
  await expect(page.getByRole("note")).toContainText("se créent et se modifient dans Linkr");
  const docs = page.getByRole("link", { name: "Documentation de Linkr" });
  await expect(docs).toHaveAttribute("href", "https://linkr.interhop.org/docs/warehouse/schemas/");
  await expect(docs).toHaveAttribute("target", "_blank");
  await expect(page.getByRole("button", { name: "Importer" })).toHaveCount(2);
  await page.getByRole("button", { name: "Parcourir le catalogue Linkr" }).click();
  await expect(page.getByRole("tab", { name: /Catalogue Linkr/ })).toHaveAttribute("aria-selected", "true");
  await page.getByRole("tab", { name: /Modèles de données/ }).click();

  // Imported from a Linkr export.
  await importFile(page, await linkrPresetZip("1.0.0", "cdm"));
  await expect(page.getByRole("status")).toContainText("« Entrepôt du CHU » a été ajouté à vos modèles de données");
  await expect(card(page, "Entrepôt du CHU")).toBeVisible();

  // Opened on a page of its own, not a dialog: its mapping, relation by relation, as Linkr
  // shows it; no overview or DDL tab; nothing to edit.
  await card(page, "Entrepôt du CHU").click();
  await expect(page).toHaveURL(/\/data-models\?model=[0-9a-f-]+$/);
  const title = page.getByRole("heading", { name: "Entrepôt du CHU", level: 1 });
  await expect(title).toBeVisible();
  await expect(title.locator("[tabindex='-1']")).toBeFocused();
  await expect(page).toHaveTitle(/^Entrepôt du CHU · /);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByRole("tab", { name: "Aperçu" })).toHaveCount(0);
  await expect(page.getByRole("tab", { name: "DDL" })).toHaveCount(0);
  await expect(page.getByTestId("data-model-card")).toHaveCount(0);
  const notes = page.locator("main").getByRole("note");
  await expect(notes.first()).toContainText("se créent et se modifient dans Linkr");
  await expect(notes.nth(1)).toContainText("ne s'affichent pas dans Study Designer");
  await expect(page.locator("main").getByRole("link", { name: "Documentation de Linkr" })).toHaveAttribute("target", "_blank");
  await expect(page.getByRole("button", { name: "Modifier" })).toHaveCount(0);
  await expect(page.locator("main").getByRole("textbox")).toHaveCount(0);

  const patient = page.getByRole("group", { name: "Table patient" });
  await expect(patient).toContainText("cdm.person");
  await expect(patient).toContainText("birth_date");
  await expect(patient).toContainText("birth_datetime");
  await expect(page.getByRole("group", { name: "Measurement" })).toContainText("measurement_concept_id");
  await page.getByRole("tab", { name: "Événements" }).click();
  await expect(page.getByRole("group", { name: "Table patient" })).toBeHidden();
  await expect(page.getByRole("group", { name: "Measurement" })).toBeVisible();

  // Exported back for Linkr from the page's header: what Study Designer does not show comes back unchanged.
  const pending = page.waitForEvent("download");
  await page.getByRole("button", { name: "Exporter pour Linkr" }).click();
  const zip = await pending;
  expect(zip.suggestedFilename()).toBe("entrepot-chu.zip");
  const files = await JSZip.loadAsync(readFileSync((await zip.path())!));
  expect(JSON.parse(await files.file("mapping.json")!.async("string")).note.from.table).toBe("note");
  expect(await files.file("schema.ddl")!.async("string")).toContain("CREATE TABLE person");

  // The browser's Back returns to the list, the keyboard on the model's card; Forward reopens it.
  const modelUrl = page.url();
  await page.goBack();
  await expect(page).toHaveURL(/\/data-models$/);
  await expect(card(page, "Entrepôt du CHU")).toBeFocused();
  await page.goForward();
  await expect(title).toBeVisible();
  // The back link too.
  await backLink(page).click();
  await expect(page).toHaveURL(/\/data-models$/);
  await expect(card(page, "Entrepôt du CHU")).toBeFocused();
  // From the keyboard, and from its address after a reload.
  await page.keyboard.press("Enter");
  await expect(title).toBeVisible();
  await openDataModels(page, new URL(modelUrl).pathname + new URL(modelUrl).search);
  await expect(title).toBeVisible();
  await backLink(page).click();

  // The card's menu: open, export, delete; no edit or duplicate.
  await card(page, "Entrepôt du CHU").getByRole("button", { name: "Actions" }).click();
  await expect(page.getByRole("menuitem")).toHaveText(["Ouvrir", "Exporter pour Linkr", "Supprimer"]);
  await page.keyboard.press("Escape");

  // The same export again: recognized by its lineage.
  await importFile(page, await linkrPresetZip("1.0.0", "cdm"));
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

  // Deleted after asking, from a card's menu or from the model's page, which then returns to the list.
  await page.getByRole("tab", { name: /Modèles de données/ }).click();
  await expect(page.getByTestId("data-model-card")).toHaveCount(3);
  await cardMenu(page, "Entrepôt du CHU (copie)", "Supprimer");
  await page.getByRole("alertdialog", { name: "Supprimer le modèle de données" }).getByRole("button", { name: "Annuler" }).click();
  await cardMenu(page, "Entrepôt du CHU (copie)", "Ouvrir");
  await expect(page.getByRole("heading", { name: "Entrepôt du CHU (copie)", level: 1 })).toBeVisible();
  await page.locator("main").getByRole("button", { name: "Supprimer" }).click();
  await page.getByRole("alertdialog", { name: "Supprimer le modèle de données" }).getByRole("button", { name: "Supprimer" }).click();
  await expect(page).toHaveURL(/\/data-models$/);
  await expect(card(page, "Entrepôt du CHU (copie)")).toHaveCount(0);
  await expect(page.getByTestId("data-model-card")).toHaveCount(2);

  // Kept across a reload.
  await openDataModels(page);
  await expect(card(page, "Entrepôt du CHU")).toBeVisible();
  await expect(card(page, "Modèle démo")).toBeVisible();
});

test("data models: a model edited before they became read-only still opens and exports", async ({ page }) => {
  await openDataModels(page);
  // As an older Study Designer stored a model made and edited here: no Linkr files.
  await page.evaluate(() => {
    const mapping = {
      presetId: "m-old", presetLabel: "Ancien modèle",
      patientTable: { table: "patients", idColumn: "subject_id", birthDateColumn: "", birthYearColumn: "anchor_year", genderColumn: "gender", deathDateColumn: "dod" },
      visitTable: { table: "admissions", idColumn: "hadm_id", patientIdColumn: "subject_id", startDateColumn: "admittime", endDateColumn: "dischtime", careSiteColumn: "" },
      eventTables: { Labevents: { table: "labevents", conceptIdColumn: "itemid", valueColumn: "valuenum", valueStringColumn: "", dateColumn: "charttime", patientIdColumn: "subject_id", visitIdColumn: "hadm_id" } },
      conceptTables: [],
      genderValues: { male: "M", female: "F", unknown: "" },
    };
    localStorage.setItem("linkr-sd-data-models", JSON.stringify({ version: 1, models: [{ id: "m-old", label: "Ancien modèle", mapping, entityId: "ancien-modele", lineageId: "lin-old", version: "0.1.0", updatedAt: "2026-03-01T00:00:00Z" }] }));
  });
  await openDataModels(page);
  await card(page, "Ancien modèle").click();
  await expect(page).toHaveURL(/\/data-models\?model=m-old$/);
  await expect(page.getByRole("heading", { name: "Ancien modèle", level: 1 })).toBeVisible();
  await expect(page.getByRole("group", { name: "Labevents" })).toContainText("valuenum");
  await expect(page.getByRole("region", { name: "Concepts" })).toContainText("Aucune.");

  const pending = page.waitForEvent("download");
  await page.getByRole("button", { name: "Exporter pour Linkr" }).click();
  const files = await JSZip.loadAsync(readFileSync((await (await pending).path())!));
  expect(JSON.parse(await files.file("mapping.json")!.async("string")).patient.from.table).toBe("patients");
});

test("data models: an address naming a model this browser does not hold says so, with the way back", async ({ page }) => {
  await openDataModels(page, "/data-models?model=deadbeef");
  await expect(page.getByRole("heading", { name: "Ce modèle de données n'est pas dans ce navigateur", level: 1 })).toBeVisible();
  await expect(page.getByRole("button", { name: "Exporter pour Linkr" })).toHaveCount(0);
  await backLink(page).click();
  await expect(page.getByRole("heading", { name: "Modèles de données", level: 1 })).toBeVisible();
});

test("data models: the Linkr catalog is kept in this browser, with the date of its last refresh", async ({ page }) => {
  const calls = await mockCatalog(page);
  await openDataModels(page, "/data-models?tab=catalog");
  await expect(page.getByText("il reste ensuite dans ce navigateur")).toBeVisible();
  expect(calls.catalogReads).toBe(0);
  await page.getByRole("button", { name: "Charger le catalogue" }).click();
  await expect(page.getByText("Modèle démo", { exact: true })).toBeVisible();
  await expect(page.getByTestId("catalog-fetched-at")).toHaveText(/^Dernière actualisation : \d{1,2} \S+ \d{4} à \d{2}:\d{2}$/);
  expect(calls.catalogReads).toBe(1);

  // After a reload: shown at once, not fetched again.
  await openDataModels(page, "/data-models?tab=catalog");
  await expect(page.getByText("Modèle démo", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Charger le catalogue" })).toHaveCount(0);
  expect(calls.catalogReads).toBe(1);

  // Refresh fetches it again, and dates it.
  await page.evaluate(() => {
    const stored = JSON.parse(localStorage.getItem("linkr-sd-linkr-catalog")!);
    localStorage.setItem("linkr-sd-linkr-catalog", JSON.stringify({ ...stored, fetchedAt: "2026-01-02T10:00:00Z" }));
  });
  await openDataModels(page, "/data-models?tab=catalog");
  await expect(page.getByTestId("catalog-fetched-at")).toContainText("2 janvier 2026");
  await page.unrouteAll();
  const later = await mockCatalog(page, "Modèle démo, nouvelle version");
  await page.getByRole("button", { name: "Actualiser" }).click();
  await expect(page.getByText("Modèle démo, nouvelle version", { exact: true })).toBeVisible();
  await expect(page.getByTestId("catalog-fetched-at")).not.toContainText("2 janvier 2026");
  expect(later.catalogReads).toBe(1);

  // A refresh that fails keeps the catalog shown and says so.
  await page.unrouteAll();
  await page.route("https://framagit.org/api/v4/projects/**", (route) => route.abort());
  await page.getByRole("button", { name: "Actualiser" }).click();
  await expect(page.getByRole("alert")).toContainText("n'a pas pu être actualisé");
  await expect(page.getByText("Modèle démo, nouvelle version", { exact: true })).toBeVisible();

  // A stored catalog that cannot be read is ignored: the tab offers to load it.
  await page.evaluate(() => localStorage.setItem("linkr-sd-linkr-catalog", "{not json"));
  await openDataModels(page, "/data-models?tab=catalog");
  await expect(page.getByRole("button", { name: "Charger le catalogue" })).toBeVisible();
});

async function openDataModelSection(page: Page) {
  await openApp(page);
  await page.getByRole("button", { name: "IMPACT", exact: true }).click();
  await page.getByRole("button", { name: "Avancé" }).click();
  await page.locator("aside").getByRole("button", { name: "Modèle de données" }).click();
  await expect(page.getByRole("heading", { name: "Modèle de données", level: 2 })).toBeVisible();
}

test("data models: a protocol picks one, shows its tables, its SQL follows, and takes a later version", async ({ page }) => {
  // A new protocol reads the default OMOP CDM v5.4, and says where other models come from.
  await openDataModelSection(page);
  const select = page.getByRole("combobox", { name: "Modèle de données utilisé" });
  await expect(select).toHaveText("OMOP CDM v5.4 (défaut)");
  await expect(page.getByRole("status")).toContainText("modèle de données par défaut");
  await expect(page.getByRole("link", { name: "Parcourir le catalogue Linkr" })).toHaveAttribute("href", "/data-models?tab=catalog");
  await expect(page.getByRole("link", { name: "Gérer les modèles de données" })).toHaveAttribute("href", "/data-models");
  // Every column, always shown, as Linkr shows a mapping.
  await expect(page.getByRole("button", { name: "Voir toutes les colonnes" })).toHaveCount(0);
  await expect(page.getByRole("group", { name: "Table visite" })).toContainText("visit_start_date");

  await openDataModels(page);
  await importFile(page, await linkrPresetZip("1.0.0", "cdm"));
  await expect(card(page, "Entrepôt du CHU")).toBeVisible();

  await openDataModelSection(page);
  await select.click();
  await page.getByRole("option", { name: "Entrepôt du CHU" }).click();
  await expect(select).toHaveText("Entrepôt du CHU");
  await expect(page.getByTestId("data-model-mapping")).toContainText("cdm.person");

  // The SQL reads the chosen model's tables.
  await page.locator("aside").getByRole("button", { name: "Scripts" }).click();
  const pending = page.waitForEvent("download");
  await page.getByRole("button", { name: "Tout télécharger (.zip)" }).click();
  const scripts = await JSZip.loadAsync(readFileSync((await (await pending).path())!));
  const sql = await Promise.all(Object.values(scripts.files).filter((f) => !f.dir).map((f) => f.async("string")));
  expect(sql.join("\n")).toContain("cdm.person");

  // A later version, edited in Linkr, replaces it: the protocol says so and takes it on request.
  await openDataModels(page);
  await importFile(page, await linkrPresetZip("1.1.0", "warehouse"));
  await page.getByRole("alertdialog", { name: "Ce modèle de données est déjà présent" }).getByRole("button", { name: "Remplacer" }).click();
  await expect(page.getByRole("status")).toContainText("« Entrepôt du CHU » a été ajouté");

  await openDataModelSection(page);
  await expect(page.getByRole("status")).toContainText("« Entrepôt du CHU » a changé");
  await expect(page.getByTestId("data-model-mapping")).toContainText("cdm.person");
  await page.getByRole("button", { name: "Mettre à jour" }).click();
  await expect(page.getByTestId("data-model-mapping")).toContainText("warehouse.person");
  await expect(page.getByRole("status")).toHaveCount(0);

  // The default is not offered once left: other models come from the catalog or an import.
  await select.click();
  await expect(page.getByRole("option", { name: "OMOP CDM v5.4 (défaut)" })).toHaveCount(0);
  await page.keyboard.press("Escape");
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
  await expect(page.getByTestId("data-model-mapping")).toContainText("visit_occurrence");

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
  await expect(page.getByRole("note")).toContainText("Data models are created and edited in Linkr.");
  await expect(page.getByRole("link", { name: "Linkr documentation" })).toHaveAttribute("href", "https://linkr.interhop.org/en/docs/warehouse/schemas/");
});
