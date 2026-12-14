import { readFileSync } from "node:fs";
import type { Page } from "@playwright/test";
import JSZip from "jszip";
import { expect, test, waitForIsland } from "./fixtures";

async function openCosts(page: Page, path = "/cost-references"): Promise<void> {
  await page.goto(path);
  await waitForIsland(page, "CostReferencesApp");
}

const card = (page: Page, name: string) => page.getByRole("button", { name, exact: true });

const section = (page: Page, name: string) => page.getByRole("region", { name, exact: true });

/** Types a number into a cell and commits it, as a user leaving the cell. */
async function typeIn(scope: Page | ReturnType<Page["locator"]>, label: string, value: string) {
  await scope.getByLabel(label, { exact: true }).fill(value);
  await scope.getByLabel(label, { exact: true }).press("Enter");
}

// Every figure in these journeys is made up: Study Designer ships none.
test("cost references: a salary grid made in place, its loaded costs computed, sourced, published, exported and imported back", async ({ page }) => {
  await openCosts(page);
  await expect(page.getByTestId("app-sidebar").getByRole("link", { name: "Coûts de référence" })).toHaveAttribute("aria-current", "page");
  await expect(page.getByText("Aucune table de coûts")).toBeVisible();

  // New: a name and a currency, no kind; the table opens on its rows, empty, offering what it can hold.
  await page.getByRole("button", { name: "Nouvelle table" }).click();
  const dialog = page.getByRole("dialog", { name: "Nouvelle table de coûts" });
  await expect(dialog.getByRole("radio")).toHaveCount(0);
  await dialog.getByLabel("Nom").fill("Grille fictive");
  await dialog.getByRole("button", { name: "Créer" }).click();
  await expect(page).toHaveURL(/\/cost-references\?table=[0-9a-f]+$/);
  await expect(page.getByRole("heading", { name: "Grille fictive", level: 1 })).toBeVisible();
  await page.getByRole("button", { name: /^Grille salariale/ }).click();
  const salary = section(page, "Grille salariale");

  // The point value and a status give each row's gross and loaded cost.
  await typeIn(salary, "Valeur annuelle de l'indice 100", "6000");
  await salary.getByRole("button", { name: "Ajouter un statut" }).click();
  await salary.getByLabel("Statut 1", { exact: true }).fill("Contractuel");
  await typeIn(salary, "Taux du statut 1", "35");
  await page.getByLabel("Profil, ligne 1").fill("Ingénieur");
  await page.getByLabel("Échelon, ligne 1").fill("1");
  await typeIn(page, "Indice, ligne 1", "400");
  await expect(page.getByTestId("computed-gross")).toHaveText(/2\s000,00\s€/);
  await expect(page.getByTestId("loaded-cost")).toHaveText(/2\s700,00\s€/);
  // A new row continues the last one: same profile, next step; without an index, its gross is typed.
  await salary.getByRole("button", { name: "Ajouter une ligne" }).click();
  await expect(page.getByLabel("Profil, ligne 2")).toHaveValue("Ingénieur");
  await expect(page.getByLabel("Échelon, ligne 2")).toHaveValue("2");
  await typeIn(page, "Brut, ligne 2", "2100,50");
  await expect(page.getByTestId("loaded-cost").nth(1)).toHaveText(/2\s835,68\s€/);

  // What it is, edited from its chip in the header, as an open template's: no Information tab.
  await expect(page.getByRole("tab", { name: "Informations" })).toHaveCount(0);
  await expect(page.getByRole("tab", { name: "Versions" })).toHaveCount(0);
  await page.getByRole("banner").getByRole("button", { name: "Actions de la table Grille fictive" }).click();
  await page.getByRole("menuitem", { name: "Modifier" }).click();
  const edit = page.getByRole("dialog", { name: "Modifier la table de coûts" });
  // Its sources, in their tab; the version, set by hand in Metadata, from 0.1.0 to 1.0.0.
  await edit.getByRole("tab", { name: "Sources" }).click();
  await edit.getByRole("button", { name: "Ajouter une source" }).click();
  await edit.getByLabel("Titre de la source 1").fill("Document fictif");
  await edit.getByRole("tab", { name: "Métadonnées" }).click();
  await edit.getByRole("button", { name: /^Majeur/ }).click();
  await expect(edit.getByLabel("Version", { exact: true })).toHaveValue("1.0.0");
  await edit.getByRole("button", { name: "Enregistrer" }).click();
  await expect(edit).toBeHidden();
  await expect(page.locator("main").getByText("v1.0.0")).toBeVisible();
  // A row cites the source.
  await page.getByRole("combobox", { name: "Source" }).first().selectOption({ label: "Document fictif" });

  // Its README and licence, as Linkr's tabs.
  await page.getByRole("tab", { name: "README" }).click();
  await page.getByRole("button", { name: "Modifier" }).click();
  await page.getByRole("textbox", { name: "Readme" }).fill("Grille d'exemple.");
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByText("Grille d'exemple.")).toBeVisible();
  // A file for the README, kept with the table.
  await page.getByRole("button", { name: "Pièces jointes" }).click();
  const filesDialog = page.getByRole("dialog", { name: "Pièces jointes" });
  const picker = page.waitForEvent("filechooser");
  await filesDialog.getByRole("button", { name: /^Déposez des fichiers ici/ }).click();
  await (await picker).setFiles({ name: "grille.png", mimeType: "image/png", buffer: Buffer.from([137, 80, 78, 71]) });
  await expect(filesDialog.getByText("grille.png")).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByRole("tab", { name: "Licence" }).click();
  await page.getByRole("button", { name: "Choisir une licence" }).click();
  await page.getByRole("radio", { name: /CC0/ }).click();
  await page.getByRole("region", { name: "Licence" }).getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByRole("region", { name: "Licence" }).getByRole("button", { name: "Changer", exact: true })).toBeVisible();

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
  expect(files.file("attachments/grille.png")).not.toBeNull();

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

test("cost references: one table holds a salary grid, unit costs and rates, each in its section", async ({ page }) => {
  await openCosts(page);
  await page.getByRole("button", { name: "Nouvelle table" }).click();
  const dialog = page.getByRole("dialog", { name: "Nouvelle table de coûts" });
  await dialog.getByLabel("Nom").fill("Appel fictif");
  await dialog.getByRole("button", { name: "Créer" }).click();

  // Each kind added from the empty table, then from the buttons below the sections.
  await page.getByRole("button", { name: /^Coûts unitaires/ }).click();
  const units = section(page, "Coûts unitaires");
  await units.getByLabel("Poste, ligne 1").fill("Mois de plateforme");
  await typeIn(units, "Coût unitaire, ligne 1", "1 200");
  await expect(units.getByLabel("Coût unitaire, ligne 1")).toHaveValue("1200,00");
  await units.getByText("Coûts unitaires TTC").click();
  await expect(units.getByRole("columnheader", { name: "Coût unitaire (TTC)" })).toBeVisible();

  await page.getByRole("button", { name: "Taux", exact: true }).click();
  const rates = section(page, "Taux");
  await rates.getByLabel("Règle, ligne 1").fill("Frais de gestion");
  await typeIn(rates, "Taux, ligne 1", "10");
  await expect(rates.getByLabel("Taux, ligne 1")).toHaveValue("10");

  await page.getByRole("button", { name: "Grille salariale", exact: true }).click();
  await section(page, "Grille salariale").getByLabel("Profil, ligne 1").fill("Ingénieur");
  await expect(page.getByRole("button", { name: "Grille salariale", exact: true })).toHaveCount(0);

  // A row with content is deleted after asking; its section stays while on the page.
  await units.getByRole("button", { name: "Supprimer la ligne 1" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Supprimer" }).click();
  await expect(units.getByLabel("Poste, ligne 1")).toHaveCount(0);
  await expect(units).toBeVisible();

  // On the list: every row counted, the kinds it holds named.
  await page.locator("main").getByRole("link", { name: "Coûts de référence" }).click();
  const c = card(page, "Appel fictif");
  await expect(c).toContainText("2 lignes");
  await expect(c).toContainText("Grille salariale");
  await expect(c).toContainText("Taux");
  await expect(c).not.toContainText("Coûts unitaires");
});
