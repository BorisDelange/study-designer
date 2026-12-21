import { readFileSync } from "node:fs";
import type { Page } from "@playwright/test";
import JSZip from "jszip";
import { expect, test, waitForIsland } from "./fixtures";

async function openCosts(page: Page, path = "/cost-references"): Promise<void> {
  await page.goto(path);
  await waitForIsland(page, "CostReferencesApp");
}

const card = (page: Page, name: string) => page.getByRole("button", { name, exact: true });

/** Adds a row from the table's footer, in its dialog. */
async function addRow(page: Page, row: { label: string; nature?: "Personnel" | "Autre coût"; amount: string; per?: string; unit?: string }) {
  await page.getByRole("button", { name: "Ajouter une ligne" }).click();
  const dialog = page.getByRole("dialog", { name: "Nouvelle ligne" });
  await dialog.getByLabel("Intitulé").fill(row.label);
  if (row.nature) await dialog.getByRole("radio", { name: row.nature }).click();
  await dialog.getByLabel(/^Montant/).fill(row.amount);
  if (row.per) {
    await dialog.getByLabel("Par").click();
    await page.getByRole("option", { name: row.per, exact: true }).click();
  }
  if (row.unit) await dialog.getByLabel("Unité").fill(row.unit);
  await dialog.getByRole("button", { name: "Créer" }).click();
  await expect(dialog).toBeHidden();
}

// Every figure in these journeys is made up, as the demo grid Study Designer installs is.
test("cost references: a table of rows made in place, sourced, versioned, exported and imported back", async ({ page }) => {
  await openCosts(page);
  await expect(page.getByTestId("app-sidebar").getByRole("link", { name: "Coûts de référence" })).toHaveAttribute("aria-current", "page");
  // The demo grid, installed by default.
  await expect(card(page, "Grille de coûts de démonstration")).toBeVisible();

  // New: a name and a currency; the table opens on its rows, empty.
  await page.getByRole("button", { name: "Nouvelle table" }).click();
  const dialog = page.getByRole("dialog", { name: "Nouvelle table de coûts" });
  await dialog.getByLabel("Nom").fill("Grille fictive");
  await dialog.getByRole("button", { name: "Créer" }).click();
  await expect(page).toHaveURL(/\/cost-references\?table=[0-9a-f]+$/);
  await expect(page.getByRole("heading", { name: "Grille fictive", level: 1 })).toBeVisible();
  await expect(page.getByText("Aucune ligne pour l'instant.")).toBeVisible();
  // No index, no employer's contributions, no rate: one shape of row.
  await expect(page.getByText("Valeur annuelle de l'indice 100")).toHaveCount(0);

  // A job a month (the default), then another cost per a unit named.
  await addRow(page, { label: "Ingénieur de recherche", amount: "5 668" });
  await addRow(page, { label: "Stockage", nature: "Autre coût", amount: "25,50", per: "unité", unit: "To" });
  const rows = page.getByRole("row");
  await expect(rows.filter({ hasText: "Ingénieur de recherche" })).toContainText(/Personnel.*5\s668,00\s€.*mois/);
  await expect(rows.filter({ hasText: "Stockage" })).toContainText(/Autre coût.*25,50\s€.*To/);
  // A click on a row edits it; an amount that is not one is refused.
  await rows.filter({ hasText: "Stockage" }).click();
  const edit = page.getByRole("dialog", { name: "Modifier la ligne" });
  await edit.getByLabel(/^Montant/).fill("abc");
  await expect(edit.getByText("Ce n'est pas un montant.")).toBeVisible();
  await expect(edit.getByRole("button", { name: "Enregistrer" })).toBeDisabled();
  await edit.getByLabel(/^Montant/).fill("30");
  await edit.getByRole("button", { name: "Enregistrer" }).click();
  await expect(rows.filter({ hasText: "Stockage" })).toContainText(/30,00\s€/);
  // The nature column filters from its dropdown.
  await page.getByRole("button", { name: "Filtrer Nature" }).click();
  await page.getByRole("option", { name: "Autre coût" }).click();
  await page.keyboard.press("Escape");
  await expect(rows.filter({ hasText: "Ingénieur de recherche" })).toHaveCount(0);
  await page.getByRole("button", { name: "Filtrer Nature" }).click();
  await page.getByRole("option", { name: "Autre coût" }).click();
  await page.keyboard.press("Escape");
  await expect(rows.filter({ hasText: "Ingénieur de recherche" })).toHaveCount(1);

  // What it is, edited from its chip in the header, as an open template's: no Information tab.
  await expect(page.getByRole("tab", { name: "Informations" })).toHaveCount(0);
  await expect(page.getByRole("tab", { name: "Versions" })).toHaveCount(0);
  await page.getByRole("banner").getByRole("button", { name: "Actions de la table Grille fictive" }).click();
  await page.getByRole("menuitem", { name: "Modifier" }).click();
  const meta = page.getByRole("dialog", { name: "Modifier la table de coûts" });
  // Its sources, in their tab; the version, set by hand in Metadata, from 0.1.0 to 1.0.0.
  await meta.getByRole("tab", { name: "Sources" }).click();
  await meta.getByRole("button", { name: "Ajouter une source" }).click();
  await meta.getByLabel("Titre de la source 1").fill("Document fictif");
  await meta.getByRole("tab", { name: "Métadonnées" }).click();
  await meta.getByRole("button", { name: /^Majeur/ }).click();
  await expect(meta.getByLabel("Version", { exact: true })).toHaveValue("1.0.0");
  await meta.getByRole("button", { name: "Enregistrer" }).click();
  await expect(meta).toBeHidden();
  await expect(page.locator("main").getByText("v1.0.0")).toBeVisible();
  // A row cites the source, shown in its column.
  await rows.filter({ hasText: "Ingénieur de recherche" }).click();
  const cite = page.getByRole("dialog", { name: "Modifier la ligne" });
  await cite.getByLabel("Source").click();
  await page.getByRole("option", { name: "Document fictif" }).click();
  await cite.getByRole("button", { name: "Enregistrer" }).click();
  await expect(rows.filter({ hasText: "Ingénieur de recherche" })).toContainText("Document fictif");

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
  await page.getByRole("tab", { name: "Coûts" }).click();
  await expect(rows.filter({ hasText: "Ingénieur de recherche" })).toContainText(/5\s668,00\s€/);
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
  // Left: this table and the demo grid.
  await expect(page.getByTestId("cost-table-card")).toHaveCount(2);
  await expect(card(page, "Grille fictive (copie)")).toHaveCount(0);
});

test("cost references: rows moved by their handle (resting while sorted), picked and deleted at once, after asking", async ({ page }) => {
  await openCosts(page);
  await page.getByRole("button", { name: "Nouvelle table" }).click();
  const dialog = page.getByRole("dialog", { name: "Nouvelle table de coûts" });
  await dialog.getByLabel("Nom").fill("Appel fictif");
  await dialog.getByRole("button", { name: "Créer" }).click();
  await addRow(page, { label: "Chef de projet", amount: "5541" });
  await addRow(page, { label: "Licence", nature: "Autre coût", amount: "1200", per: "an" });
  await addRow(page, { label: "Déplacement", nature: "Autre coût", amount: "300", per: "forfait (une fois)" });

  // The last row moved to the top by its handle; the handles rest while a sort is on.
  const rows = page.locator("[data-slot=data-table] tbody tr");
  const handle = page.getByRole("button", { name: "Déplacer la ligne Déplacement" });
  await handle.hover();
  const from = (await handle.boundingBox())!;
  const to = (await page.getByRole("button", { name: "Déplacer la ligne Chef de projet" }).boundingBox())!;
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(from.x + from.width / 2, from.y - 4, { steps: 4 });
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 12 });
  await page.mouse.up();
  await expect(rows.first()).toContainText("Déplacement");
  await page.reload();
  await expect(rows.first()).toContainText("Déplacement");
  await page.getByRole("button", { name: /^Montant/ }).click();
  await expect(handle).toHaveAttribute("aria-disabled", "true");
  await expect(handle).toHaveAttribute("title", "Retirez le tri et les filtres pour déplacer les lignes");

  // A row deleted from its button, after asking.
  await page.getByRole("button", { name: "Supprimer Déplacement" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Supprimer" }).click();
  await expect(page.getByRole("row").filter({ hasText: "Déplacement" })).toHaveCount(0);

  // Several picked, deleted together.
  await page.getByRole("button", { name: "Sélectionner", exact: true }).click();
  await page.getByRole("checkbox", { name: "Sélectionner Chef de projet" }).click();
  await page.getByRole("checkbox", { name: "Sélectionner Licence" }).click();
  await page.getByRole("button", { name: "Supprimer (2)" }).click();
  await page.getByRole("alertdialog", { name: "Supprimer 2 lignes" }).getByRole("button", { name: "Supprimer" }).click();
  await expect(page.getByText("Aucune ligne pour l'instant.")).toBeVisible();

  // On the list: its rows counted.
  await page.locator("main").getByRole("link", { name: "Coûts de référence" }).click();
  await expect(card(page, "Appel fictif")).toContainText("0 lignes");
});
