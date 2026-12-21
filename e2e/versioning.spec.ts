import { readFileSync } from "node:fs";
import type { Page } from "@playwright/test";
import JSZip from "jszip";
import { expect, openApp, test, waitForIsland, withEmptyLibraries } from "./fixtures";

async function openVersioning(page: Page, path = "/versioning"): Promise<void> {
  await page.goto(path);
  await waitForIsland(page, "VersioningApp");
}

async function newLibraryAuthor(page: Page, first: string, last: string) {
  await page.goto("/people");
  await waitForIsland(page, "AuthorLibraryApp");
  await page.getByRole("button", { name: "Nouvelle personne" }).click();
  const dialog = page.getByRole("dialog", { name: "Nouvelle personne" });
  await dialog.getByLabel("Prénom").fill(first);
  await dialog.getByLabel("Nom", { exact: true }).fill(last);
  await dialog.getByRole("button", { name: "Créer" }).click();
  await expect(dialog).toHaveCount(0);
}

/** Clicks what triggers a download and returns the downloaded file's name and bytes. */
async function download(page: Page, trigger: () => Promise<void>): Promise<{ name: string; bytes: Buffer }> {
  const pending = page.waitForEvent("download");
  await trigger();
  const file = await pending;
  return { name: file.suggestedFilename(), bytes: readFileSync((await file.path())!) };
}

async function importFile(page: Page, file: { name: string; mimeType: string; buffer: Buffer }) {
  await page.getByRole("tab", { name: "Import" }).click();
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: /Déposez un fichier ici/ }).click();
  await (await chooser).setFiles(file);
}

test("versioning: export an archive with a section left out, restore it in another browser", async ({ page, browser }) => {
  await withEmptyLibraries(page);
  await newLibraryAuthor(page, "Ada", "Lovelace");
  await page.goto("/templates");
  await waitForIsland(page, "ProtocolTemplatesApp");
  await page.getByRole("button", { name: "Nouveau template" }).click();
  const create = page.getByRole("dialog", { name: "Nouveau template" });
  await create.getByLabel("Nom").fill("Appel régional");
  await create.getByRole("button", { name: "Créer" }).click();
  await expect(page.getByRole("heading", { name: "Appel régional", level: 2 })).toBeVisible();
  await page.getByRole("button", { name: "Retour aux templates" }).first().click();

  // The sidebar leads to the page, after Templates.
  await page.getByRole("link", { name: "Versioning et export" }).click();
  await waitForIsland(page, "VersioningApp");
  await expect(page.getByRole("heading", { name: "Versioning et export" })).toBeVisible();
  await expect(page.getByText("Tout reste dans ce navigateur")).toBeVisible();
  await expect(page.getByText(/Les vocabulaires et les dictionnaires de données ne sont pas dans l'archive/)).toBeVisible();

  // Every section that has something is ticked; an empty one cannot be.
  // The protocols installed by default: IMPACT and the call's example.
  const protocols = page.getByRole("checkbox", { name: "Protocoles (2)" });
  await expect(protocols).toBeChecked();
  await expect(page.getByRole("checkbox", { name: "Personnes (1)" })).toBeChecked();
  await expect(page.getByRole("checkbox", { name: "Templates de protocole (1)" })).toBeChecked();
  await expect(page.getByRole("checkbox", { name: /Modèles de données/ })).toBeDisabled();
  await expect(page.getByRole("checkbox", { name: "Ada Lovelace" })).toBeChecked();

  // "None" and "All" at a section's right untick and tick its elements; a section left out
  // hides them, and its chevron shows them again.
  await page.getByRole("button", { name: "Aucun — Personnes" }).click();
  await expect(page.getByRole("checkbox", { name: "Ada Lovelace" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Aucun — Personnes" })).toBeDisabled();
  const unfold = page.getByRole("button", { name: "Afficher les éléments — Personnes" });
  await expect(unfold).toHaveAttribute("aria-expanded", "false");
  await unfold.click();
  await expect(page.getByRole("checkbox", { name: "Ada Lovelace" })).not.toBeChecked();
  await page.getByRole("button", { name: "Masquer les éléments — Personnes" }).click();
  await expect(page.getByRole("checkbox", { name: "Ada Lovelace" })).toHaveCount(0);
  await page.getByRole("checkbox", { name: "Personnes (1)" }).click();
  await expect(page.getByRole("checkbox", { name: "Ada Lovelace" })).toBeChecked();
  // Unticking a section's only element keeps it in view.
  await page.getByRole("checkbox", { name: "Ada Lovelace" }).click();
  await expect(page.getByRole("checkbox", { name: "Ada Lovelace" })).not.toBeChecked();
  await page.getByRole("button", { name: "Tout — Personnes" }).click();
  await expect(page.getByRole("checkbox", { name: "Ada Lovelace" })).toBeChecked();
  await protocols.click();
  await expect(protocols).not.toBeChecked();
  await expect(page.getByRole("checkbox", { name: "IMPACT" })).toHaveCount(0);
  const archive = await download(page, () => page.getByRole("button", { name: "Télécharger l'archive" }).click());
  expect(archive.name).toMatch(/^study-designer-archive-\d{4}-\d{2}-\d{2}\.zip$/);

  const zip = await JSZip.loadAsync(archive.bytes);
  const manifest = JSON.parse(await zip.file("manifest.json")!.async("string"));
  expect(manifest).toMatchObject({ format: "study-designer-archive", version: 4 });
  expect(manifest.contents.protocols).toEqual([]);
  expect(manifest.contents.authors.map((e: { name: string }) => e.name)).toEqual(["Ada Lovelace"]);
  expect(manifest.contents.templates.map((e: { name: string }) => e.name)).toEqual(["Appel régional"]);
  const files = Object.keys(zip.files).filter((f) => !zip.files[f].dir);
  expect(files.some((f) => f.startsWith("protocols/"))).toBe(false);
  expect(files).toEqual(expect.arrayContaining(["authors/ada-lovelace.json", "templates/appel-regional/entity.json", "templates/appel-regional/template.json"]));

  // Another browser: nothing of this is there yet.
  const context = await browser.newContext();
  const other = await context.newPage();
  await openVersioning(other);
  await expect(other.getByRole("checkbox", { name: /^Personnes/ })).toBeDisabled();
  await importFile(other, { name: archive.name, mimeType: "application/zip", buffer: archive.bytes });
  await expect(other.getByText("Archive de Study Designer")).toBeVisible();
  await expect(other.getByRole("checkbox", { name: "Personnes (1)" })).toBeChecked();
  await expect(other.getByRole("checkbox", { name: "Templates de protocole (1)" })).toBeChecked();
  await expect(other.getByTestId("archive-section-protocols")).toHaveCount(0);
  await other.getByRole("button", { name: "Importer la sélection (2)" }).click();
  await expect(other.getByTestId("import-summary")).toContainText("Importé : 1 personne, 1 template.");

  await other.getByRole("tab", { name: "Export" }).click();
  await expect(other.getByRole("checkbox", { name: "Personnes (1)" })).toBeChecked();

  await other.goto("/people");
  await waitForIsland(other, "AuthorLibraryApp");
  await expect(other.getByRole("button", { name: "Ada Lovelace", exact: true })).toBeVisible();
  await other.goto("/templates");
  await waitForIsland(other, "ProtocolTemplatesApp");
  await expect(other.getByRole("button", { name: "Appel régional", exact: true })).toBeVisible();
  await context.close();
});

test("versioning: elements already here are listed with the file, each needing a choice before the import", async ({ page }) => {
  await withEmptyLibraries(page);
  await openApp(page);
  await expect(page.getByRole("button", { name: "IMPACT", exact: true })).toBeVisible();
  await page.waitForFunction(() => localStorage.getItem("linkr-study-designer") !== null);
  await newLibraryAuthor(page, "Ada", "Lovelace");

  await openVersioning(page);
  // IMPACT alone of the protocols installed by default.
  await page.getByRole("checkbox", { name: "READMIT" }).click();
  const archive = await download(page, () => page.getByRole("button", { name: "Télécharger l'archive" }).click());

  // A file the page does not read is refused.
  await importFile(page, { name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("hello") });
  await expect(page.getByRole("dialog", { name: "Import impossible" })).toBeVisible();
  await page.keyboard.press("Escape");

  await importFile(page, { name: archive.name, mimeType: "application/zip", buffer: archive.bytes });
  await expect(page.getByRole("checkbox", { name: /^IMPACT déjà présent$/ })).toBeChecked();
  await expect(page.getByRole("checkbox", { name: /^Ada Lovelace déjà présent$/ })).toBeChecked();

  // Under the file's name: each element already here, waiting for a choice.
  const conflicts = page.getByTestId("import-conflicts");
  await expect(conflicts).toContainText("2 éléments déjà présents");
  const importButton = page.getByRole("button", { name: "Importer la sélection (2)" });
  await expect(importButton).toBeDisabled();
  await expect(page.getByText("2 choix à faire avant d'importer")).toBeVisible();
  await conflicts.getByRole("radiogroup", { name: "IMPACT" }).getByRole("radio", { name: "Garder les deux" }).click();
  await expect(page.getByText("1 choix à faire avant d'importer")).toBeVisible();
  await expect(importButton).toBeDisabled();
  // Unticked, an element needs no choice; ticked again, it does.
  await page.getByRole("checkbox", { name: /^Ada Lovelace déjà présent$/ }).click();
  await expect(conflicts).toContainText("1 élément déjà présent");
  await expect(page.getByRole("button", { name: "Importer la sélection (1)" })).toBeEnabled();
  await page.getByRole("checkbox", { name: /^Ada Lovelace déjà présent$/ }).click();
  await expect(importButton).toBeDisabled();
  // "For all" sets every one; one is then changed on its own.
  await conflicts.getByRole("button", { name: "Pour tous : Garder les deux" }).click();
  await expect(importButton).toBeEnabled();
  const ada = conflicts.getByRole("radiogroup", { name: "Ada Lovelace" });
  await ada.getByRole("radio", { name: "Ne pas importer" }).click();
  await expect(ada.getByRole("radio", { name: "Ne pas importer" })).toHaveAttribute("aria-checked", "true");
  await importButton.click();

  const summary = page.getByTestId("import-summary");
  await expect(summary).toContainText("Importé : 1 protocole.");
  await expect(summary).toContainText("1 élément déjà présent a été laissé tel quel.");

  // A protocol backup from the dashboard is read too.
  await importFile(page, { name: "impact.json", mimeType: "application/json", buffer: Buffer.from(await JSZip.loadAsync(archive.bytes).then((z) => z.file("protocols/impact/protocol.json")!.async("string"))) });
  await expect(page.getByText("Sauvegarde de protocoles")).toBeVisible();
  await page.getByRole("button", { name: "Choisir un autre fichier" }).click();

  await openApp(page);
  await expect(page.getByTestId("protocol-card")).toHaveCount(3);
  await expect(page.getByRole("button", { name: "IMPACT (copie)", exact: true })).toBeVisible();
});

test("versioning: after a reset, the example protocol of an archive is recognized, not added twice", async ({ page }) => {
  await withEmptyLibraries(page);
  await openApp(page);
  await expect(page.getByRole("button", { name: "IMPACT", exact: true })).toBeVisible();
  await page.waitForFunction(() => localStorage.getItem("linkr-study-designer") !== null);
  await openVersioning(page);
  const archive = await download(page, () => page.getByRole("button", { name: "Télécharger l'archive" }).click());

  // Protocols reset: a new example takes the place of the one archived.
  await page.goto("/settings?tab=reset");
  await waitForIsland(page, "SettingsApp");
  await page.getByRole("button", { name: "Aucun" }).click();
  await page.getByRole("checkbox", { name: "Protocoles" }).click();
  await page.getByRole("button", { name: "Réinitialiser" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Réinitialiser" }).click();
  await expect(page.getByRole("status")).toBeVisible();
  await openApp(page);
  await expect(page.getByTestId("protocol-card")).toHaveCount(2);

  await openVersioning(page);
  await importFile(page, { name: archive.name, mimeType: "application/zip", buffer: archive.bytes });
  await expect(page.getByRole("checkbox", { name: /^IMPACT déjà présent$/ })).toBeChecked();
  await expect(page.getByRole("checkbox", { name: /^READMIT déjà présent$/ })).toBeChecked();
  await page.getByTestId("import-conflicts").getByRole("button", { name: "Pour tous : Remplacer" }).click();
  await page.getByRole("button", { name: "Importer la sélection (2)" }).click();
  await expect(page.getByTestId("import-summary")).toContainText("Importé : 2 protocoles.");

  await openApp(page);
  await expect(page.getByTestId("protocol-card")).toHaveCount(2);
});

test("versioning: badge categories travel in the archive, and come back after a reset", async ({ page }) => {
  await page.goto("/settings");
  await waitForIsland(page, "SettingsApp");
  await page.getByLabel("Nom (français)").last().fill("Spécialité");
  await page.getByLabel("Nom (anglais)").last().fill("Specialty");
  await page.getByRole("button", { name: "Ajouter", exact: true }).click();
  await expect(page.getByRole("listitem", { name: "Spécialité" })).toBeVisible();

  await openVersioning(page);
  await expect(page.getByRole("checkbox", { name: "Catégories de badges (1)" })).toBeChecked();
  await expect(page.getByRole("checkbox", { name: "Spécialité · Specialty" })).toBeChecked();
  const archive = await download(page, () => page.getByRole("button", { name: "Télécharger l'archive" }).click());
  const zip = await JSZip.loadAsync(archive.bytes);
  expect(zip.file("settings/badge-categories.json")).not.toBeNull();

  // Preferences reset: the categories go with them.
  await page.goto("/settings?tab=reset");
  await waitForIsland(page, "SettingsApp");
  await page.getByRole("button", { name: "Aucun" }).click();
  await page.getByRole("checkbox", { name: "Préférences" }).click();
  await page.getByRole("button", { name: "Réinitialiser" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Réinitialiser" }).click();
  await expect(page.getByRole("status")).toBeVisible();
  await page.getByRole("tab", { name: "Badges" }).click();
  await expect(page.getByText("Aucune catégorie pour l'instant")).toBeVisible();

  await openVersioning(page);
  await importFile(page, { name: archive.name, mimeType: "application/zip", buffer: archive.bytes });
  await expect(page.getByRole("checkbox", { name: "Spécialité · Specialty" })).toBeChecked();
  // The content installed by default is already here: left as it is.
  await page.getByTestId("import-conflicts").getByRole("button", { name: "Pour tous : Ne pas importer" }).click();
  await page.getByRole("button", { name: /^Importer la sélection/ }).click();
  await expect(page.getByTestId("import-summary")).toContainText("1 catégorie de badges");

  await page.goto("/settings");
  await waitForIsland(page, "SettingsApp");
  await expect(page.getByRole("listitem", { name: "Spécialité" })).toBeVisible();
});

test("versioning: the English page", async ({ page }) => {
  await openVersioning(page, "/en/versioning?tab=import");
  await expect(page.getByRole("heading", { name: "Versioning & export" })).toBeVisible();
  await expect(page.getByRole("tab", { name: "Import" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByText("Everything stays in this browser")).toBeVisible();
});
