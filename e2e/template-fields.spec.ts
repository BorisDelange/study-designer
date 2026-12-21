import { expect, openApp, test } from "./fixtures";
import { FIELDS_TEMPLATE_JSON } from "../src/lib/study-designer/testing/fields-template";

/** A protocol whose template adds a page of its own, "Dossier de financement", made of fields. */
const BACKUP = JSON.stringify({
  version: 2,
  projects: [
    {
      id: "0f1e2d3c-4b5a-4968-8776-655443322110",
      name: "FUND",
      generalInfo: { acronym: "FUND", title: "Protocole sur template" },
      template: FIELDS_TEMPLATE_JSON,
    },
  ],
});

test("a template's own page: its fields edited in tabs, read back, kept on reload", async ({ page }) => {
  await openApp(page);
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Importer" }).click();
  await page.getByRole("button", { name: /^Déposez un fichier ici/ }).click();
  await (await chooser).setFiles({ name: "fund.json", mimeType: "application/json", buffer: Buffer.from(BACKUP) });
  await page.getByRole("button", { name: "FUND", exact: true }).click();

  // The page sits in the sidebar where the template puts it, after the objectives.
  const nav = page.locator("aside").first();
  const items = nav.getByRole("button");
  await expect(items.filter({ hasText: "Objectifs" }).or(items.filter({ hasText: "Dossier de financement" }))).toHaveText(["Objectifs", "Dossier de financement"]);
  // Its amber dot (something left to fill) is said to screen readers, as the button's description.
  await expect(nav.getByRole("button", { name: "Dossier de financement" })).toHaveAccessibleDescription("1 à revoir");
  await nav.getByRole("button", { name: "Dossier de financement" }).click();
  await expect(page).toHaveURL(/\/protocols\/0f1e2d3c\/funding/);
  await expect(page.getByRole("heading", { name: "Dossier de financement", level: 2 })).toBeVisible();

  const edit = page.getByRole("banner").getByRole("button", { name: "Modifier", exact: true });
  if (await edit.isVisible()) await edit.click();

  // The call's required field: the page says what is left, the sidebar marks it.
  await expect(page.getByRole("status").filter({ hasText: "0 / 1 champs obligatoires remplis" })).toBeVisible();

  // Project tab: one field of each type.
  await expect(page.getByRole("tab", { name: "Projet" })).toHaveAttribute("aria-selected", "true");
  const summary = page.getByRole("textbox", { name: "Résumé" });
  await summary.fill("un deux trois quatre cinq six");
  await expect(page.getByText("6 / 5 mots")).toHaveClass(/text-destructive/);
  await summary.fill("Un résumé court.");
  await page.getByLabel("Titre court").fill("ESSAI");
  await expect(page.getByText("5 / 20 caractères")).toBeVisible();
  await page.getByLabel("Durée").fill("0");
  await expect(page.getByText("Au moins 1.")).toBeVisible();
  await page.getByLabel("Durée").fill("24");
  await expect(page.getByText("Au moins 1.")).toHaveCount(0);
  await page.getByLabel("Début").fill("2027-01-15");
  // Choices come in a drop-down list by default; several, in a menu of boxes that stays open.
  await page.getByRole("combobox", { name: "Appel" }).selectOption({ label: "National" });
  await page.getByRole("button", { name: "Partenaires" }).click();
  await page.getByRole("menuitemcheckbox", { name: "Université" }).click();
  await page.getByRole("menuitemcheckbox", { name: "Hôpital" }).click();
  await expect(page.getByRole("menuitemcheckbox", { name: "Hôpital" })).toHaveAttribute("aria-checked", "true");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "Partenaires" })).toContainText("Hôpital, Université");
  await page.getByRole("group", { name: "Multicentrique" }).getByRole("button", { name: "Oui" }).click();
  // People: typed here, with a role the template offers.
  await page.getByRole("button", { name: "Ajouter une personne" }).click();
  await page.getByRole("textbox", { name: "Nom 1" }).fill("Ada Lovelace");
  await page.getByRole("combobox", { name: "Rôle 1" }).selectOption({ label: "Investigateur principal" });

  // Budget tab: a table, rows added and removed.
  await page.getByRole("tab", { name: "Budget" }).click();
  await expect(page).toHaveURL(/tab=budget/);
  await page.getByRole("button", { name: "Ajouter une ligne" }).click();
  await page.getByRole("button", { name: "Ajouter une ligne" }).click();
  await page.getByRole("textbox", { name: "Poste 1" }).fill("Ingénieur");
  await page.getByRole("spinbutton", { name: "Montant (€) 1" }).fill("45000");
  await page.getByRole("button", { name: "Retirer la ligne 2" }).click();
  await expect(page.getByRole("textbox", { name: "Poste 2" })).toHaveCount(0);

  // An expected file: it joins the protocol's attachments.
  const filePicker = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Ajouter des fichiers" }).click();
  await (await filePicker).setFiles({ name: "devis.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4") });
  await expect(page.getByRole("link", { name: "devis.pdf" })).toBeVisible();

  await expect(page.getByRole("status").filter({ hasText: "1 / 1 champs obligatoires remplis" })).toBeVisible();

  // Read mode, after a reload: the values as written.
  await page.reload();
  await page.getByRole("banner").getByRole("button", { name: "Lecture", exact: true }).click();
  await expect(page.getByRole("cell", { name: "Ingénieur" })).toBeVisible();
  // What is left to fill is for writing: not shown in read mode.
  await expect(page.getByRole("status").filter({ hasText: "champs obligatoires remplis" })).toHaveCount(0);
  await expect(page.getByRole("cell", { name: "45 000" })).toBeVisible();
  await page.getByRole("tab", { name: "Projet" }).click();
  await expect(page.locator('[data-field="duration"]')).toContainText("24");
  await expect(page.locator('[data-field="start"]')).toContainText("15 janvier 2027");
  await expect(page.locator('[data-field="partners"]')).toContainText("Hôpital, Université");
  await expect(page.locator('[data-field="multicentre"]')).toContainText("Oui");
  await expect(page.locator('[data-field="team"]')).toContainText("Ada Lovelace — Investigateur principal");
  await expect(page.locator('[data-field="summary"]')).toContainText("Un résumé court.");

  // The attachments page says where the file is given.
  await page.locator("aside").first().getByRole("button", { name: "Pièces jointes" }).click();
  await expect(page.getByRole("listitem").filter({ hasText: "devis.pdf" })).toContainText("Dossier de financement");
});
