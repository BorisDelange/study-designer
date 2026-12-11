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
  await expect(page.getByRole("heading", { name: "Mes templates" })).toBeVisible();
  await expect(page.getByText("Aucun template", { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Nouveau template" }).click();
  await expect(card(page, "Template de départ")).toBeVisible();
  const starter = await download(page, () => cardMenu(page, "Template de départ", "Télécharger"));
  expect(starter.name).toBe("template-de-depart.docx");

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
  const edit = page.getByRole("dialog", { name: "Modifier le template" });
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
  const conflict = page.getByRole("alertdialog", { name: "Ce template est déjà présent" });
  await expect(conflict).toBeVisible();
  await conflict.getByRole("button", { name: "Garder les deux" }).click();
  await expect(conflict).toBeVisible();
  await conflict.getByRole("button", { name: "Remplacer" }).click();
  await expect(conflict).toHaveCount(0);

  await expect(page.getByTestId("template-card")).toHaveCount(4);
  await expect(card(page, "Essai multicentrique")).toContainText("Pour les essais");
  await expect(page.getByRole("button", { name: /\(copie\)$/ })).toHaveCount(1);
});

test("export page: export from a stored template; templates are added on the templates page", async ({ page }) => {
  // No template yet: the dialog sends to the templates page.
  await openApp(page);
  await page.getByRole("button", { name: "IMPACT", exact: true }).click();
  await page.getByRole("button", { name: "Sauvegarde et export" }).first().click();
  await expect(page.getByRole("heading", { name: "Rapport du protocole" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Autres exports" })).toBeVisible();
  // Every export card has the same height, and the Linkr format badge sits at the right.
  const heights = await page.getByTestId("export-card").evaluateAll((cards) => cards.map((c) => c.getBoundingClientRect().height));
  expect(heights).toHaveLength(7);
  expect(new Set(heights).size).toBe(1);
  const linkrCard = page.getByTestId("export-card").filter({ hasText: "Linkr" });
  const cardBox = (await linkrCard.boundingBox())!;
  const badgeBox = (await linkrCard.getByText(/Format Linkr/).boundingBox())!;
  expect(cardBox.x + cardBox.width - (badgeBox.x + badgeBox.width)).toBeLessThanOrEqual(17);
  await page.getByRole("button", { name: /^Word depuis un template/ }).click();
  const dialog = page.getByRole("dialog", { name: "Export depuis un template" });
  await expect(dialog.getByRole("button", { name: "Exporter" })).toBeDisabled();
  await dialog.getByRole("link", { name: "Ouvrir Mes templates" }).click();
  await waitForIsland(page, "TemplateLibraryApp");

  // The templates page lists the placeholders, one click copies one.
  const guide = page.getByTestId("placeholder-guide");
  await expect(guide.getByRole("button", { name: /^Copier \[\[/ })).toHaveCount(24);
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await guide.getByRole("button", { name: "Copier [[acronym]]" }).click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe("[[acronym]]");

  await page.getByRole("button", { name: "Nouveau template" }).click();
  await expect(card(page, "Template de départ")).toBeVisible();

  await openApp(page);
  await page.getByRole("button", { name: "IMPACT", exact: true }).click();
  await page.getByRole("button", { name: "Sauvegarde et export" }).first().click();
  await page.getByRole("button", { name: /^Word depuis un template/ }).click();
  await expect(dialog.getByRole("radio", { name: "Template de départ" })).toHaveAttribute("aria-checked", "true");
  // Only the stored templates: no file to pick here.
  await expect(dialog.getByRole("radio")).toHaveCount(1);
  const filled = await download(page, () => dialog.getByRole("button", { name: "Exporter" }).click());
  expect(filled.name).toBe("impact.docx");
  const body = await (await JSZip.loadAsync(filled.bytes)).file("word/document.xml")!.async("string");
  expect(body).toContain("IMPACT");
  expect(body).not.toContain("[[acronym]]");
  await expect(dialog).toHaveCount(0);

  await page.getByRole("button", { name: /^Word depuis un template/ }).click();
  await expect(dialog.getByText("Dernier utilisé")).toBeVisible();
  await expect(dialog.getByRole("link", { name: "Gérer mes templates" })).toBeVisible();
});
