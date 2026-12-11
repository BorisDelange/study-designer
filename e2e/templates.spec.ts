import { readFileSync } from "node:fs";
import type { Page } from "@playwright/test";
import JSZip from "jszip";
import { expect, openApp, test, waitForIsland } from "./fixtures";

const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

async function openTemplates(page: Page, path = "/templates"): Promise<void> {
  await page.goto(path);
  await waitForIsland(page, "TemplateLibraryApp");
}

/** Clicks what triggers a download and returns the downloaded file's name and bytes. */
async function download(page: Page, trigger: () => Promise<void>): Promise<{ name: string; bytes: Buffer }> {
  const pending = page.waitForEvent("download");
  await trigger();
  const file = await pending;
  return { name: file.suggestedFilename(), bytes: readFileSync((await file.path())!) };
}

async function chooseFiles(page: Page, trigger: () => Promise<void>, files: { name: string; mimeType: string; buffer: Buffer }[]) {
  const chooser = page.waitForEvent("filechooser");
  await trigger();
  await (await chooser).setFiles(files);
}

const card = (page: Page, name: string) => page.getByRole("button", { name, exact: true });

async function cardMenu(page: Page, name: string, item: string) {
  await card(page, name).getByRole("button", { name: "Actions" }).click();
  await page.getByRole("menuitem", { name: item }).click();
}

test("templates: create, import several, edit, export all and restore on another computer", async ({ page }) => {
  await openTemplates(page);
  await expect(page.getByRole("heading", { name: "Mes modèles" })).toBeVisible();
  await expect(page.getByText("Aucun modèle", { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Nouveau modèle" }).click();
  await expect(card(page, "Modèle de départ")).toBeVisible();
  const starter = await download(page, () => cardMenu(page, "Modèle de départ", "Télécharger"));
  expect(starter.name).toBe("modele-de-depart.docx");

  // Several files at once; one that is not a Word document is reported, the others imported.
  await chooseFiles(page, () => page.getByRole("button", { name: "Importer" }).click(), [
    { name: "CDC Rennes.docx", mimeType: DOCX, buffer: starter.bytes },
    { name: "Essai.docx", mimeType: DOCX, buffer: starter.bytes },
    { name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("x") },
  ]);
  const report = page.getByRole("dialog", { name: "Certains fichiers n'ont pas été importés" });
  await expect(report.getByText("notes.txt")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(report).toHaveCount(0);
  await expect(page.getByTestId("template-card")).toHaveCount(3);

  // Edit: the dialog lists the placeholders the document uses.
  await card(page, "Essai").click();
  const edit = page.getByRole("dialog", { name: "Modifier le modèle" });
  await expect(edit.getByText("Balises utilisées (24)")).toBeVisible();
  await edit.getByLabel("Nom").fill("Essai multicentrique");
  await edit.getByLabel("Description").fill("Pour les essais");
  await edit.getByRole("button", { name: "Enregistrer" }).click();
  await expect(card(page, "Essai multicentrique")).toBeVisible();

  // Kept in this browser.
  await openTemplates(page);
  await expect(page.getByTestId("template-card")).toHaveCount(3);

  const library = await download(page, () => page.getByRole("button", { name: "Tout exporter" }).click());
  expect(library.name).toMatch(/^study-designer-templates-\d{4}-\d{2}-\d{2}\.zip$/);

  await cardMenu(page, "Essai multicentrique", "Supprimer");
  await page.getByRole("alertdialog").getByRole("button", { name: "Supprimer" }).click();
  await expect(page.getByTestId("template-card")).toHaveCount(2);

  // Importing the library brings the deleted template back, description included, and asks
  // about the two still here, one at a time.
  await chooseFiles(page, () => page.getByRole("button", { name: "Importer" }).click(), [
    { name: library.name, mimeType: "application/zip", buffer: library.bytes },
  ]);
  const conflict = page.getByRole("alertdialog", { name: "Ce modèle est déjà présent" });
  await expect(conflict).toBeVisible();
  await conflict.getByRole("button", { name: "Garder les deux" }).click();
  await expect(conflict).toBeVisible();
  await conflict.getByRole("button", { name: "Remplacer" }).click();
  await expect(conflict).toHaveCount(0);

  await expect(page.getByTestId("template-card")).toHaveCount(4);
  await expect(card(page, "Essai multicentrique")).toContainText("Pour les essais");
  await expect(page.getByRole("button", { name: /\(copie\)$/ })).toHaveCount(1);
});

test("export page: export from a stored template, or from a one-off file kept in the library", async ({ page }) => {
  await openTemplates(page);
  await page.getByRole("button", { name: "Nouveau modèle" }).click();
  await expect(card(page, "Modèle de départ")).toBeVisible();
  const starter = await download(page, () => cardMenu(page, "Modèle de départ", "Télécharger"));

  await openApp(page);
  await page.getByRole("button", { name: "IMPACT", exact: true }).click();
  await page.getByRole("button", { name: "Sauvegarde et export" }).first().click();
  await page.getByRole("button", { name: /^Modèle Word/ }).click();

  const dialog = page.getByRole("dialog", { name: "Export depuis un modèle" });
  await expect(dialog.getByRole("radio", { name: "Modèle de départ" })).toHaveAttribute("aria-checked", "true");
  const filled = await download(page, () => dialog.getByRole("button", { name: "Exporter" }).click());
  expect(filled.name).toBe("impact.docx");
  const body = await (await JSZip.loadAsync(filled.bytes)).file("word/document.xml")!.async("string");
  expect(body).toContain("IMPACT");
  expect(body).not.toContain("[[acronym]]");
  await expect(dialog).toHaveCount(0);

  // A one-off file, saved to the library on the way.
  await page.getByRole("button", { name: /^Modèle Word/ }).click();
  await expect(dialog.getByText("Dernier utilisé")).toBeVisible();
  await dialog.getByRole("radio", { name: "Autre fichier" }).click();
  await chooseFiles(page, () => dialog.getByRole("button", { name: /Cliquez ou glissez/ }).click(), [
    { name: "Ponctuel.docx", mimeType: DOCX, buffer: starter.bytes },
  ]);
  await expect(dialog.getByText("Balises utilisées (24)")).toBeVisible();
  await dialog.getByLabel("Enregistrer dans mes modèles").check();
  await download(page, () => dialog.getByRole("button", { name: "Exporter" }).click());

  await openTemplates(page);
  await expect(card(page, "Ponctuel")).toBeVisible();
});
