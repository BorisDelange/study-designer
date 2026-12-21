import { readFileSync } from "node:fs";
import JSZip from "jszip";
import { expect, openApp, test } from "./fixtures";

/** A 1×1 PNG, so the browser really draws the image. */
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");

test("attachments: added to the protocol, shown in a text, carried by its backup", async ({ page }) => {
  await openApp(page);
  await page.getByRole("button", { name: "IMPACT", exact: true }).click();
  const nav = page.locator("aside").first();

  // The Attachments section: a file chosen joins the list, and gets a description.
  await nav.getByRole("button", { name: "Pièces jointes" }).click();
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: /Déposez des fichiers/ }).click();
  await (await chooser).setFiles({ name: "Flow chart.png", mimeType: "image/png", buffer: PNG });
  const list = page.getByRole("list", { name: "Pièces jointes" });
  await expect(list.getByRole("link", { name: "Flow-chart.png" })).toBeVisible();
  await page.getByLabel("Description de Flow-chart.png").fill("Diagramme de flux");

  // The Markdown editor's paperclip puts it in a text, where the preview shows it.
  await nav.getByRole("button", { name: "Contexte et justification" }).click();
  const editor = page.getByRole("textbox", { name: "Contexte et justification" });
  await editor.fill("Voir la figure.");
  await editor.press("End");
  await page.getByRole("button", { name: "Insérer une pièce jointe", exact: true }).click();
  await page.getByRole("dialog", { name: "Insérer une pièce jointe" }).getByRole("button", { name: "Insérer Flow-chart.png" }).click();
  await expect(editor).toHaveValue("Voir la figure.\n![Flow chart](attachments/Flow-chart.png)");
  await page.getByRole("button", { name: "Aperçu", exact: true }).click();
  const image = page.getByRole("img", { name: "Flow chart" });
  await expect(image).toHaveAttribute("src", /^blob:/);
  await expect.poll(() => image.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(1);

  // The section says where the file is used.
  await nav.getByRole("button", { name: "Pièces jointes" }).click();
  await expect(list.getByRole("button", { name: "Contexte et justification" })).toBeVisible();

  // The backup is a ZIP: the protocol and its attachments.
  await page.getByRole("button", { name: /Sauvegarde et export/ }).first().click();
  const [backup] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Télécharger une sauvegarde" }).click()]);
  expect(backup.suggestedFilename()).toBe("study-designer-impact.zip");
  const zip = await JSZip.loadAsync(readFileSync(await backup.path()));
  expect(Object.keys(zip.files).filter((f) => !zip.files[f].dir).sort()).toEqual(["README.fr.md", "README.md", "attachments/Flow-chart.png", "protocol.json"]);

  // Deleted, then imported back: the protocol comes back with its file.
  await page.getByRole("button", { name: "Retour aux protocoles" }).first().click();
  await page.getByRole("button", { name: "IMPACT", exact: true }).getByRole("button", { name: "Actions" }).click();
  await page.getByRole("menuitem", { name: "Supprimer" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Supprimer" }).click();
  await expect(page.getByRole("button", { name: "IMPACT", exact: true })).toHaveCount(0);

  const importChooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Importer" }).click();
  await page.getByRole("button", { name: /^Déposez un fichier ici/ }).click();
  await (await importChooser).setFiles(await backup.path());
  await page.getByRole("button", { name: "IMPACT", exact: true }).click();
  await nav.getByRole("button", { name: "Pièces jointes" }).click();
  await expect(list.getByRole("link", { name: "Flow-chart.png" })).toBeVisible();
  await expect(list.locator("img")).toHaveAttribute("src", /^blob:/);
});
