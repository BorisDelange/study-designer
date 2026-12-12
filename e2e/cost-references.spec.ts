import { readFileSync } from "node:fs";
import type { Page } from "@playwright/test";
import JSZip from "jszip";
import { expect, test, waitForIsland } from "./fixtures";

async function openCosts(page: Page, path = "/cost-references"): Promise<void> {
  await page.goto(path);
  await waitForIsland(page, "CostReferencesApp");
}

const card = (page: Page, name: string) => page.getByRole("button", { name, exact: true });

/** Types a number into a cell and commits it, as a user leaving the cell. */
async function typeIn(page: Page, label: string, value: string) {
  await page.getByLabel(label, { exact: true }).fill(value);
  await page.getByLabel(label, { exact: true }).press("Enter");
}

// Every figure in these journeys is made up: Study Designer ships none.
test("cost references: a salary grid made in place, its loaded costs computed, sourced, published, exported and imported back", async ({ page }) => {
  await openCosts(page);
  await expect(page.getByTestId("app-sidebar").getByRole("link", { name: "Coûts de référence" })).toHaveAttribute("aria-current", "page");
  await expect(page.getByText("Aucune table de coûts")).toBeVisible();

  // New: a kind, a name, a currency; the table opens on its rows.
  await page.getByRole("button", { name: "Nouvelle table" }).click();
  const dialog = page.getByRole("dialog", { name: "Nouvelle table de coûts" });
  await expect(dialog.getByRole("radio", { name: /Grille salariale/ })).toHaveAttribute("aria-checked", "true");
  await dialog.getByLabel("Nom").fill("Grille fictive");
  await dialog.getByRole("button", { name: "Créer" }).click();
  await expect(page).toHaveURL(/\/cost-references\?table=[0-9a-f]+$/);
  await expect(page.getByRole("heading", { name: "Grille fictive", level: 1 })).toBeVisible();

  // The point value and a status give each row's gross and loaded cost.
  await typeIn(page, "Valeur annuelle de l'indice 100", "6000");
  await page.getByRole("button", { name: "Ajouter un statut" }).click();
  await page.getByLabel("Statut 1").fill("Contractuel");
  await typeIn(page, "Taux 1", "35");
  await page.getByRole("button", { name: "Ajouter une ligne" }).click();
  await page.getByLabel("Profil, ligne 1").fill("Ingénieur");
  await page.getByLabel("Échelon, ligne 1").fill("1");
  await typeIn(page, "Indice, ligne 1", "400");
  await expect(page.getByTestId("computed-gross")).toHaveText(/2\s000,00\s€/);
  await expect(page.getByTestId("loaded-cost")).toHaveText(/2\s700,00\s€/);
  // A new row continues the last one: same profile, next step; without an index, its gross is typed.
  await page.getByRole("button", { name: "Ajouter une ligne" }).click();
  await expect(page.getByLabel("Profil, ligne 2")).toHaveValue("Ingénieur");
  await expect(page.getByLabel("Échelon, ligne 2")).toHaveValue("2");
  await typeIn(page, "Brut, ligne 2", "2100,50");
  await expect(page.getByTestId("loaded-cost").nth(1)).toHaveText(/2\s835,68\s€/);

  // Its sources, cited by a row.
  await page.getByRole("tab", { name: "Informations" }).click();
  await page.getByRole("button", { name: "Ajouter une source" }).click();
  await page.getByLabel("Titre de la source 1").fill("Document fictif");
  await page.getByRole("tab", { name: "Lignes" }).click();
  await page.getByRole("combobox", { name: "Source" }).first().selectOption({ label: "Document fictif" });

  // Published as 1.0.0; a later change shows as unpublished.
  await page.getByRole("tab", { name: "Versions" }).click();
  await page.getByRole("button", { name: "Publier la version 1.0.0" }).click();
  await expect(page.getByText("Le brouillon est identique à la dernière version publiée.")).toBeVisible();
  await expect(page.getByRole("region", { name: "Versions publiées" })).toContainText("v1.0.0");

  // Kept across a reload; on the list, a card.
  await page.reload();
  await waitForIsland(page, "CostReferencesApp");
  await page.getByRole("tab", { name: "Lignes" }).click();
  await expect(page.getByTestId("loaded-cost").first()).toHaveText(/2\s700,00\s€/);
  await page.locator("main").getByRole("link", { name: "Coûts de référence" }).click();
  await expect(card(page, "Grille fictive")).toContainText("2 lignes");
  await expect(card(page, "Grille fictive")).toContainText("v1.0.0");

  // Exported as Linkr's entity tree, imported back: recognized by its lineage.
  await card(page, "Grille fictive").getByRole("button", { name: "Actions" }).click();
  const pending = page.waitForEvent("download");
  await page.getByRole("menuitem", { name: "Exporter" }).click();
  const zip = await pending;
  expect(zip.suggestedFilename()).toBe("study-designer-cost-reference-grille-fictive.zip");
  const bytes = readFileSync((await zip.path())!);
  const files = await JSZip.loadAsync(bytes);
  expect(JSON.parse(await files.file("entity.json")!.async("string"))).toMatchObject({ type: "cost-reference", version: "1.0.0" });

  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Importer" }).click();
  await page.getByRole("button", { name: /^Déposez un fichier ici/ }).click();
  await (await chooser).setFiles({ name: zip.suggestedFilename(), mimeType: "application/zip", buffer: bytes });
  await page.getByRole("alertdialog", { name: "Cette table est déjà présente" }).getByRole("button", { name: "Garder les deux" }).click();
  await expect(card(page, "Grille fictive (copie)")).toBeVisible();

  // Deleted after asking.
  await card(page, "Grille fictive (copie)").getByRole("button", { name: "Actions" }).click();
  await page.getByRole("menuitem", { name: "Supprimer" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Supprimer" }).click();
  await expect(page.getByTestId("cost-table-card")).toHaveCount(1);
});

test("cost references: unit costs and rates, each with its own columns", async ({ page }) => {
  await openCosts(page);
  for (const [kind, name] of [["Coûts unitaires", "Plateformes fictives"], ["Taux", "Frais fictifs"]] as const) {
    await page.goto("/cost-references");
    await waitForIsland(page, "CostReferencesApp");
    await page.getByRole("button", { name: "Nouvelle table" }).click();
    const dialog = page.getByRole("dialog", { name: "Nouvelle table de coûts" });
    await dialog.getByRole("radio", { name: new RegExp(`^${kind}`) }).click();
    await dialog.getByLabel("Nom").fill(name);
    await dialog.getByRole("button", { name: "Créer" }).click();
    await page.getByRole("button", { name: "Ajouter une ligne" }).click();
  }
  // Rates: a rule, its percentage, what it applies to.
  await page.getByLabel("Règle, ligne 1").fill("Frais de gestion");
  await typeIn(page, "Taux 1", "10");
  await expect(page.getByLabel("Taux 1")).toHaveValue("10");
  await page.locator("main").getByRole("link", { name: "Coûts de référence" }).click();
  await card(page, "Plateformes fictives").click();
  await page.getByLabel("Poste, ligne 1").fill("Mois de plateforme");
  await typeIn(page, "Coût unitaire, ligne 1", "1 200");
  await expect(page.getByLabel("Coût unitaire, ligne 1")).toHaveValue("1200,00");
  // A row with content is deleted after asking.
  await page.getByRole("button", { name: "Supprimer la ligne 1" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Supprimer" }).click();
  await expect(page.getByLabel("Poste, ligne 1")).toHaveCount(0);
});
