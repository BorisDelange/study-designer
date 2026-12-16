import type { Page } from "@playwright/test";
import { expect, openApp, test, waitForIsland } from "./fixtures";

/** Every figure here is made up. */

async function newOrganization(page: Page, name: string) {
  await page.getByRole("button", { name: "Nouvelle organisation" }).click();
  const dialog = page.getByRole("dialog", { name: "Nouvelle organisation" });
  await dialog.getByLabel("Nom").fill(name);
  await dialog.getByRole("button", { name: "Créer" }).click();
  await expect(dialog).toBeHidden();
}

test("a budget: set up in a template (sections nested, a rule in percent), filled in a protocol, its totals per section, rule and organisation", async ({ page }) => {
  // Two organisations of the directory.
  await page.goto("/people");
  await waitForIsland(page, "AuthorLibraryApp");
  await page.getByRole("tab", { name: /Organisations/ }).click();
  await newOrganization(page, "CHU fictif");
  await newOrganization(page, "Université fictive");

  // A template with a Budget field on a page of its own.
  await page.goto("/templates");
  await waitForIsland(page, "ProtocolTemplatesApp");
  await page.getByRole("button", { name: "Nouveau template" }).click();
  const create = page.getByRole("dialog", { name: "Nouveau template" });
  await create.getByLabel("Nom").fill("Appel fictif");
  await create.getByRole("button", { name: "Créer" }).click();
  const outline = page.getByRole("navigation", { name: "Structure du template" });
  await outline.getByRole("button", { name: "Ajouter une page ou un groupe" }).click();
  await page.getByRole("menuitem", { name: "Nouvelle page…" }).click();
  const pageDialog = page.getByRole("dialog", { name: "Nouvelle page" });
  await pageDialog.getByLabel("Nom de la page").fill("Financement");
  await pageDialog.getByRole("button", { name: "Créer" }).click();
  await page.getByRole("button", { name: "Ajouter un champ" }).click();
  const add = page.getByRole("dialog", { name: "Ajouter un champ" });
  await add.getByRole("option", { name: /^Budget/ }).click();
  await add.getByRole("button", { name: "Ajouter", exact: true }).click();

  // Its settings: a sub-section under Personnel, a rule of 10 % on Personnel, capped at 12 %, set by the protocol.
  const settings = page.getByRole("complementary", { name: "Réglages" });
  await expect(settings.getByTestId("budget-settings-summary")).toContainText("2 sections · 0 règles");
  await settings.getByRole("button", { name: "Configurer le budget…" }).click();
  const setup = page.getByRole("dialog", { name: "Réglages du budget" });
  await setup.getByRole("button", { name: "Ajouter une sous-section à Personnel" }).click();
  await setup.getByTestId("budget-section-setting").nth(1).getByRole("textbox").fill("Permanents");
  await setup.getByRole("button", { name: "Ajouter une règle" }).click();
  const rule = setup.getByTestId("budget-rule-setting");
  await rule.getByRole("textbox", { name: "Nom de la règle", exact: true }).fill("Frais de gestion");
  await rule.getByLabel(/^Taux de/).fill("10");
  await rule.getByLabel(/^Plafond de/).fill("12");
  await rule.getByRole("button", { name: "Tout le budget" }).click();
  await page.getByRole("option", { name: "Personnel" }).click();
  await page.keyboard.press("Escape");
  await rule.getByText("Taux réglable par le protocole").click();
  await setup.getByRole("button", { name: "Enregistrer" }).click();
  await expect(settings.getByTestId("budget-settings-summary")).toContainText("3 sections · 1 règles");

  // A protocol on it.
  await openApp(page);
  await page.getByRole("button", { name: "Nouveau protocole" }).click();
  const dialog = page.getByRole("dialog", { name: "Nouveau protocole" });
  await dialog.getByLabel("Sigle").fill("BUDG");
  await dialog.getByRole("combobox", { name: "Template" }).click();
  await page.getByRole("option", { name: /^Appel fictif/ }).click();
  await dialog.getByRole("button", { name: "Créer" }).click();
  await page.locator("aside").first().getByRole("button", { name: "Financement" }).click();

  // A half-time engineer for 12 months, in Permanents, for the CHU.
  await page.getByRole("button", { name: "Ajouter une ligne dans Permanents" }).click();
  let line = page.getByRole("dialog", { name: "Nouvelle ligne de budget" });
  await line.getByLabel("Intitulé").fill("Ingénieur");
  await line.getByLabel(/^Montant/).fill("5000");
  await line.getByLabel("Part de temps (ETP)").fill("0,5");
  await line.getByLabel(/^Nombre de périodes/).fill("12");
  await expect(line.getByTestId("budget-line-preview")).toContainText(/30\s000,00\s€/);
  await line.getByRole("button", { name: "Organisations" }).click();
  await page.getByRole("option", { name: "CHU fictif" }).click();
  await page.keyboard.press("Escape");
  await line.getByRole("button", { name: "Créer" }).click();
  await expect(line).toBeHidden();

  // A trip in Operating costs, shared by both organisations, 60 / 40.
  await page.getByRole("button", { name: "Ajouter une ligne dans Fonctionnement" }).click();
  line = page.getByRole("dialog", { name: "Nouvelle ligne de budget" });
  await line.getByLabel("Intitulé").fill("Congrès");
  await line.getByRole("radio", { name: "Autre coût" }).click();
  await line.getByLabel(/^Montant/).fill("1000");
  await line.getByLabel("Par", { exact: true }).click();
  await page.getByRole("option", { name: "forfait (une fois)" }).click();
  await line.getByLabel("Quantité").fill("2");
  await line.getByRole("button", { name: "Organisations" }).click();
  await page.getByRole("option", { name: "CHU fictif" }).click();
  await page.getByRole("option", { name: "Université fictive" }).click();
  await page.keyboard.press("Escape");
  await line.getByText("Saisir les parts").click();
  await line.getByLabel("Part de CHU fictif").fill("60");
  await line.getByLabel("Part de Université fictive").fill("30");
  await expect(line.getByText("Les parts saisies ne font pas 100 %.")).toBeVisible();
  await expect(line.getByRole("button", { name: "Créer" })).toBeDisabled();
  await line.getByLabel("Part de Université fictive").fill("40");
  await line.getByRole("button", { name: "Créer" }).click();
  await expect(line).toBeHidden();

  // Totals: each section (Personnel holds Permanents), the rule on Personnel, the whole, per organisation.
  const sections = page.getByTestId("budget-section");
  await expect(sections.filter({ hasText: "Permanents" }).first().getByTestId("budget-section-total").first()).toHaveText(/30\s000,00\s€/);
  await expect(sections.filter({ hasText: "Fonctionnement" }).getByTestId("budget-section-total")).toHaveText(/2\s000,00\s€/);
  const totals = page.getByTestId("budget-totals");
  await expect(totals.getByTestId("budget-rule")).toContainText(/3\s000,00\s€/);
  await expect(page.getByTestId("budget-total")).toHaveText(/35\s000,00\s€/);
  // The protocol sets its rate, held within the cap.
  await totals.getByLabel("Taux de Frais de gestion").fill("15");
  await totals.getByLabel("Taux de Frais de gestion").press("Enter");
  await expect(totals.getByLabel("Taux de Frais de gestion")).toHaveValue("12");
  await expect(page.getByTestId("budget-total")).toHaveText(/35\s600,00\s€/);
  const byOrg = page.getByTestId("budget-by-organization");
  await expect(byOrg.getByRole("row", { name: /CHU fictif/ })).toContainText(/31\s200,00\s€.*3\s600,00\s€.*34\s800,00\s€/);
  await expect(byOrg.getByRole("row", { name: /Université fictive/ })).toContainText(/800,00\s€/);

  // Kept across a reload.
  await page.reload();
  await expect(page.getByTestId("budget-total")).toHaveText(/35\s600,00\s€/);
});
