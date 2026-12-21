import { readFileSync } from "node:fs";
import type { Locator, Page } from "@playwright/test";
import { expect, openApp, test, waitForIsland } from "./fixtures";

/** Every figure here is made up. */

async function newOrganization(page: Page, name: string) {
  await page.getByRole("button", { name: "Nouvelle organisation" }).click();
  const dialog = page.getByRole("dialog", { name: "Nouvelle organisation" });
  await dialog.getByLabel("Nom").fill(name);
  await dialog.getByRole("button", { name: "Créer" }).click();
  await expect(dialog).toBeHidden();
}

test("a budget: set up in a template (sections nested, a rule in percent), filled in a protocol (its own sections, lines moved, a fee on the whole), its totals per section, rule and organisation", async ({ page }) => {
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
  await add.getByRole("button", { name: /^Budget/ }).click();
  await add.getByRole("button", { name: "Ajouter", exact: true }).click();

  // Its settings: no section to start with; Personnel (with Permanents under it) and Operating costs, a rule of 10 % on Personnel, capped at 12 %, set by the protocol.
  const settings = page.getByRole("complementary", { name: "Réglages" });
  await expect(settings.getByTestId("budget-settings-summary")).toContainText("0 sections · 0 règles");
  await settings.getByRole("button", { name: "Configurer le budget…" }).click();
  const setup = page.getByRole("dialog", { name: "Réglages du budget" });
  const sectionRows = setup.getByTestId("budget-section-setting");
  await setup.getByRole("button", { name: "Ajouter une section" }).click();
  await sectionRows.nth(0).getByRole("textbox").fill("Personnel");
  await setup.getByRole("button", { name: "Ajouter une section" }).click();
  await sectionRows.nth(1).getByRole("textbox").fill("Fonctionnement");
  await setup.getByRole("button", { name: "Ajouter une sous-section à Personnel" }).click();
  await sectionRows.nth(1).getByRole("textbox").fill("Permanents");
  await setup.getByRole("button", { name: "Ajouter une règle" }).click();
  const rule = setup.getByTestId("budget-rule-setting");
  await rule.getByRole("textbox", { name: "Nom de la règle", exact: true }).fill("Frais de gestion");
  await rule.getByLabel(/^Taux de/).fill("10");
  await rule.getByLabel(/^Plafond de/).fill("12");
  await rule.getByRole("combobox", { name: "S'applique à" }).click();
  await page.getByRole("option", { name: "Des sections" }).click();
  await rule.getByRole("button", { name: "Sections" }).click();
  await page.getByRole("option", { name: "Personnel", exact: true }).click();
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
  // The section it was added from, picked already.
  await expect(line.getByRole("combobox", { name: "Section" })).toHaveText(/Permanents/);
  await line.getByLabel("Intitulé").fill("Ingénieur");
  await line.getByRole("tab", { name: "Coût" }).click();
  await line.getByLabel(/^Montant/).fill("5000");
  await line.getByLabel("Part de temps (ETP)").fill("0,5");
  await line.getByLabel("Durée (mois)").fill("12");
  await expect(line.getByTestId("budget-line-preview")).toContainText(/30\s000,00\s€/);
  await line.getByRole("tab", { name: "Général" }).click();
  await line.getByRole("button", { name: "Organisations" }).click();
  await page.getByRole("option", { name: "CHU fictif" }).click();
  await page.keyboard.press("Escape");
  await line.getByRole("button", { name: "Créer" }).click();
  await expect(line).toBeHidden();

  // A trip in Operating costs, shared by both organisations, 60 / 40.
  await page.getByRole("button", { name: "Ajouter une ligne dans Fonctionnement" }).click();
  line = page.getByRole("dialog", { name: "Nouvelle ligne de budget" });
  await line.getByLabel("Intitulé").fill("Congrès");
  await line.getByRole("tab", { name: "Coût" }).click();
  await line.getByRole("radio", { name: "Autre coût" }).click();
  await line.getByLabel(/^Montant/).fill("1000");
  await line.getByLabel("Par", { exact: true }).click();
  await page.getByRole("option", { name: "forfait (une fois)" }).click();
  await line.getByLabel("Quantité").fill("2");
  await line.getByRole("tab", { name: "Général" }).click();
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

  // A percentage of the protocol's own on the whole: 2 % of each organisation's total so far.
  await totals.getByRole("button", { name: "Ajouter un pourcentage" }).click();
  const fee = page.getByRole("dialog", { name: "Nouveau pourcentage" });
  await fee.getByLabel("Nom de la règle").fill("Frais de dossier");
  await fee.getByLabel("Taux").fill("2");
  await expect(fee.getByRole("combobox", { name: "S'applique à" })).toHaveText("Total, pourcentages au-dessus compris");
  await fee.getByRole("button", { name: "Créer" }).click();
  await expect(totals.getByTestId("budget-rule").nth(1)).toContainText(/Frais de dossier.*712,00\s€/);
  await expect(page.getByTestId("budget-total")).toHaveText(/36\s312,00\s€/);
  await expect(byOrg.getByRole("row", { name: /CHU fictif/ })).toContainText(/35\s496,00\s€/);

  // The protocol's own sections: one added, renamed, moved above Operating costs, deleted.
  await page.getByRole("button", { name: "Ajouter une section" }).click();
  const named = page.getByRole("dialog", { name: "Nouvelle section" });
  await named.getByLabel("Nom de la section").fill("Missions");
  await named.getByRole("button", { name: "Créer" }).click();
  await page.getByRole("button", { name: "Actions de la section Missions" }).click();
  await page.getByRole("menuitem", { name: "Renommer" }).click();
  const rename = page.getByRole("dialog", { name: "Renommer la section" });
  await rename.getByLabel("Nom de la section").fill("Déplacements");
  await rename.getByRole("button", { name: "Enregistrer" }).click();
  const titles = page.getByTestId("budget-section").locator("h3");
  await expect(titles).toHaveText(["Personnel", "Permanents", "Fonctionnement", "Déplacements"]);
  await drag(page, page.getByRole("button", { name: "Déplacer la section Déplacements" }), page.getByRole("button", { name: "Déplacer la section Fonctionnement" }));
  await expect(titles).toHaveText(["Personnel", "Permanents", "Déplacements", "Fonctionnement"]);
  await page.getByRole("button", { name: "Actions de la section Déplacements" }).click();
  await page.getByRole("menuitem", { name: "Supprimer" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Supprimer" }).click();
  await expect(titles).toHaveText(["Personnel", "Permanents", "Fonctionnement"]);

  // A second line in Operating costs, moved above the first by its handle.
  await page.getByRole("button", { name: "Ajouter une ligne dans Fonctionnement" }).click();
  line = page.getByRole("dialog", { name: "Nouvelle ligne de budget" });
  await line.getByLabel("Intitulé").fill("Ordinateur");
  await line.getByRole("tab", { name: "Coût" }).click();
  await line.getByRole("radio", { name: "Autre coût" }).click();
  await line.getByLabel(/^Montant/).fill("1500");
  await line.getByLabel("Par", { exact: true }).click();
  await page.getByRole("option", { name: "forfait (une fois)" }).click();
  await line.getByRole("button", { name: "Créer" }).click();
  const operating = sections.filter({ has: page.getByRole("heading", { name: "Fonctionnement" }) }).locator("tr.budget-line");
  await expect(operating.first()).toContainText("Congrès");
  await drag(page, page.getByRole("button", { name: "Déplacer la ligne Ordinateur" }), page.getByRole("button", { name: "Déplacer la ligne Congrès" }));
  await expect(operating.first()).toContainText("Ordinateur");

  // Kept across a reload.
  await page.reload();
  await expect(page.getByTestId("budget-total")).toHaveText(/37\s842,00\s€/);
  await expect(operating.first()).toContainText("Ordinateur");
  await expect(titles).toHaveText(["Personnel", "Permanents", "Fonctionnement"]);

  await page.locator("aside").first().getByRole("button", { name: "Sauvegarde et export" }).click();
  // In the documents: the Markdown and the HTML report write its tables, their totals in bold.
  const md = await download(page, () => page.getByRole("button", { name: "Markdown", exact: true }).click());
  expect(md).toContain("**Personnel › Permanents**");
  expect(md).toMatch(/\| \*\*Total\*\* \|  \| \*\*37\s842,00\s€\*\* \|/);
  expect(md).toMatch(/Frais de dossier \(Sur : le total, pourcentages au-dessus compris\) \| 2\s% \| 742,00\s€/);
  await page.getByRole("button", { name: "Rapport (HTML)" }).click();
  const html = await download(page, () => page.getByRole("dialog", { name: "Exporter le rapport HTML" }).getByRole("button", { name: "Exporter" }).click());
  // The sanitized page writes the no-break space before the currency as an entity.
  expect(html).toMatch(/<tr class="total"><td>Total<\/td><td class="num"><\/td><td class="num">37\s842,00(?:\s|&nbsp;)€<\/td><\/tr>/);
});

/** Clicks what triggers a download and returns the file's text. */
async function download(page: Page, trigger: () => Promise<void>): Promise<string> {
  const pending = page.waitForEvent("download");
  await trigger();
  return readFileSync((await (await pending).path())!, "utf8");
}

/** A handle dragged with the mouse onto another's place. */
async function drag(page: Page, handle: Locator, target: Locator) {
  await handle.hover();
  const from = (await handle.boundingBox())!;
  const to = (await target.boundingBox())!;
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2 - 8, { steps: 4 });
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 12 });
  await page.mouse.up();
}

test("a budget: a section's cap set in the template, warned in the protocol; its lines updated from their cost table edited since; a line's cost counted on hover", async ({ page }) => {
  // A cost table, its row a month.
  await page.goto("/cost-references");
  await waitForIsland(page, "CostReferencesApp");
  await page.getByRole("button", { name: "Nouvelle table" }).click();
  const newTable = page.getByRole("dialog", { name: "Nouvelle table de coûts" });
  await newTable.getByLabel("Nom").fill("Grille fictive");
  await newTable.getByRole("button", { name: "Créer" }).click();
  await page.getByRole("button", { name: "Ajouter une ligne" }).click();
  const newRow = page.getByRole("dialog", { name: "Nouvelle ligne" });
  await newRow.getByLabel("Intitulé").fill("Ingénieur de recherche");
  await newRow.getByLabel(/^Montant/).fill("5000");
  await newRow.getByRole("button", { name: "Créer" }).click();
  await expect(newRow).toBeHidden();

  // A template with a Budget field: one section, capped at 50 000 €.
  await page.goto("/templates");
  await waitForIsland(page, "ProtocolTemplatesApp");
  await page.getByRole("button", { name: "Nouveau template" }).click();
  const create = page.getByRole("dialog", { name: "Nouveau template" });
  await create.getByLabel("Nom").fill("Appel plafonné");
  await create.getByRole("button", { name: "Créer" }).click();
  await page.getByRole("navigation", { name: "Structure du template" }).getByRole("button", { name: "Ajouter une page ou un groupe" }).click();
  await page.getByRole("menuitem", { name: "Nouvelle page…" }).click();
  const pageDialog = page.getByRole("dialog", { name: "Nouvelle page" });
  await pageDialog.getByLabel("Nom de la page").fill("Financement");
  await pageDialog.getByRole("button", { name: "Créer" }).click();
  await page.getByRole("button", { name: "Ajouter un champ" }).click();
  const add = page.getByRole("dialog", { name: "Ajouter un champ" });
  await add.getByRole("button", { name: /^Budget/ }).click();
  await add.getByRole("button", { name: "Ajouter", exact: true }).click();
  await page.getByRole("complementary", { name: "Réglages" }).getByRole("button", { name: "Configurer le budget…" }).click();
  const setup = page.getByRole("dialog", { name: "Réglages du budget" });
  await setup.getByRole("button", { name: "Ajouter une section" }).click();
  await setup.getByTestId("budget-section-setting").getByRole("textbox").fill("Personnel");
  await setup.getByRole("button", { name: "Plafond de Personnel" }).click();
  // The amount has the focus; a share typed then emptied caps nothing more.
  await expect(page.getByLabel(/^Montant maximal/)).toBeFocused();
  await page.getByLabel(/^Montant maximal/).fill("50000");
  await page.getByLabel("Part maximale").fill("80");
  await expect(setup.getByRole("button", { name: "Plafond de Personnel" })).toHaveText(/≤\s80\s%\sdu total/);
  await page.getByLabel("Part maximale").fill("");
  await page.keyboard.press("Escape");
  await expect(setup.getByRole("button", { name: "Plafond de Personnel" })).toHaveText(/^≤\s50\s000,00\s€$/);
  await setup.getByRole("button", { name: "Enregistrer" }).click();

  // A protocol on it: a full-time engineer for a year, from the cost table, over the cap.
  await openApp(page);
  await page.getByRole("button", { name: "Nouveau protocole" }).click();
  const dialog = page.getByRole("dialog", { name: "Nouveau protocole" });
  await dialog.getByLabel("Sigle").fill("PLAF");
  await dialog.getByRole("combobox", { name: "Template" }).click();
  await page.getByRole("option", { name: /^Appel plafonné/ }).click();
  await dialog.getByRole("button", { name: "Créer" }).click();
  await page.locator("aside").first().getByRole("button", { name: "Financement" }).click();
  const cap = page.getByTestId("budget-cap");
  await expect(cap).toHaveText(/≤\s50\s000,00\s€/);
  await expect(cap).not.toHaveAttribute("data-over");
  await page.getByRole("button", { name: "Ajouter une ligne dans Personnel" }).click();
  const line = page.getByRole("dialog", { name: "Nouvelle ligne de budget" });
  await line.getByRole("tab", { name: "Coût" }).click();
  // Two tables here (the demo grid installed by default, and this one): picked.
  await line.getByRole("combobox", { name: "Table" }).click();
  await page.getByRole("option", { name: /^Grille fictive/ }).click();
  await expect(line.getByRole("combobox", { name: "Table" })).toHaveText("Grille fictive");
  await line.getByRole("button", { name: "Ligne", exact: true }).click();
  await page.getByRole("option", { name: /Ingénieur de recherche/ }).click();
  await expect(line.getByTestId("budget-line-preview")).toContainText(/60\s000,00\s€/);
  await line.getByRole("button", { name: "Créer" }).click();
  await expect(cap).toHaveAttribute("data-over", "true");
  await expect(page.getByTestId("budget-cap-warnings")).toContainText(/Personnel : 60\s000,00\s€, au-delà de 50\s000,00\s€/);
  await expect(page.getByTestId("budget-updates")).toHaveCount(0);

  // The table edited, its version the same: the engineer at 5 250 € a month.
  await page.goto("/cost-references");
  await waitForIsland(page, "CostReferencesApp");
  await page.getByRole("button", { name: "Grille fictive", exact: true }).click();
  await page.getByRole("row").filter({ hasText: "Ingénieur de recherche" }).click();
  const edit = page.getByRole("dialog", { name: "Modifier la ligne" });
  await edit.getByLabel(/^Montant/).fill("5250");
  await edit.getByRole("button", { name: "Enregistrer" }).click();

  // Back in the protocol: the update offered, shown side by side, applied.
  await openApp(page);
  await page.getByRole("button", { name: "PLAF", exact: true }).click();
  await page.locator("aside").first().getByRole("button", { name: "Financement" }).click();
  await expect(page.getByTestId("budget-updates")).toContainText("Une ligne vient d'une ligne des coûts de référence qui a changé depuis qu'elle a été copiée.");
  await page.getByRole("button", { name: "Voir les mises à jour…" }).click();
  const review = page.getByRole("dialog", { name: "Mettre à jour depuis les coûts de référence" });
  const row = review.getByTestId("budget-updates-table").getByRole("row").filter({ hasText: "Ingénieur de recherche" });
  await expect(row).toContainText("0.1.0 · table modifiée");
  await expect(row).toContainText(/60\s000,00\s€.*63\s000,00\s€.*\(\+3\s000,00\s€\)/);
  await review.getByRole("button", { name: "Mettre à jour (1)" }).click();
  await expect(review).toBeHidden();
  await expect(page.getByTestId("budget-section-total")).toHaveText(/63\s000,00\s€/);
  await expect(page.getByTestId("budget-updates")).toHaveCount(0);

  // A line's cost, counted step by step on hover.
  await page.getByTestId("budget-line-cost").hover();
  await expect(page.getByTestId("budget-line-formula").first()).toHaveText(/5\s250,00\s€ \/ mois.*× 1 ETP.*× 12 mois.*63\s000,00\s€/);
});

test("a budget line from a cost table: only tables in the budget's currency offered, the row's duration taken, a share that is not a percentage refused", async ({ page }) => {
  // Two cost tables, one a year in euros, one in dollars; two organisations. Every figure is made up.
  await page.goto("/settings");
  await page.evaluate(() => {
    const now = "2026-12-21T10:00:00.000Z";
    const table = (id: string, name: string, currency: string, rows: unknown[]) => ({ table: { id, lineageId: `l-${id}`, version: "1.0.0", name: { fr: name }, currency, sources: [], rows, createdAt: now, updatedAt: now } });
    localStorage.setItem(
      "linkr-sd-cost-references",
      JSON.stringify({
        version: 1,
        tables: [
          table("year", "Grille annuelle", "EUR", [{ id: "eng", label: { fr: "Ingénieur annuel" }, nature: "personnel", amount: 6000000, per: "year" }]),
          table("usd", "Grille en dollars", "USD", [{ id: "eng", label: { fr: "Engineer" }, nature: "personnel", amount: 500000, per: "month" }]),
        ],
      }),
    );
    const org = (id: string, name: string) => ({ id, lineageId: id, name: { fr: name }, createdAt: now, updatedAt: now });
    localStorage.setItem("linkr-sd-organizations", JSON.stringify({ version: 1, organizations: [org("chu", "CHU fictif"), org("univ", "Université fictive")] }));
  });

  // A protocol on the demo call, its Budget page.
  await openApp(page);
  await page.getByRole("button", { name: "Nouveau protocole" }).click();
  const dialog = page.getByRole("dialog", { name: "Nouveau protocole" });
  await dialog.getByLabel("Sigle").fill("ANNU");
  await dialog.getByRole("combobox", { name: "Template" }).click();
  await page.getByRole("option", { name: /^Appel Santé numérique 2027/ }).click();
  await dialog.getByRole("button", { name: "Créer" }).click();
  await page.locator("aside").first().getByRole("button", { name: "Budget", exact: true }).click();

  await page.getByRole("button", { name: "Ajouter une ligne dans Personnel" }).click();
  const line = page.getByRole("dialog", { name: "Nouvelle ligne de budget" });
  await line.getByRole("tab", { name: "Coût" }).click();
  // The table in dollars is listed, not offered; the one in euros is, its row a year.
  await line.getByRole("combobox", { name: "Table" }).click();
  await expect(page.getByRole("option", { name: /Grille en dollars.*USD : le budget est en EUR/ })).toHaveAttribute("aria-disabled", "true");
  await page.getByRole("option", { name: /^Grille annuelle/ }).click();
  await line.getByRole("button", { name: "Ligne", exact: true }).click();
  await page.getByRole("option", { name: /Ingénieur annuel/ }).click();
  // The row's duration, one year, rather than the twelve a new line starts with.
  await expect(line.getByLabel("Durée (années)")).toHaveValue("1");
  await expect(line.getByTestId("budget-line-preview")).toContainText(/60\s000,00\s€/);

  // Shared by both organisations: a share that is not a percentage stays shown, refused.
  await line.getByRole("tab", { name: "Général" }).click();
  await line.getByRole("button", { name: "Organisations" }).click();
  await page.getByRole("option", { name: "CHU fictif" }).click();
  await page.getByRole("option", { name: "Université fictive" }).click();
  await page.keyboard.press("Escape");
  await line.getByText("Saisir les parts").click();
  await line.getByLabel("Part de CHU fictif").fill("50");
  await line.getByLabel("Part de Université fictive").fill("5O");
  await expect(line.getByLabel("Part de Université fictive")).toHaveAttribute("aria-invalid", "true");
  await expect(line.getByText("Une part saisie n'est pas un pourcentage.")).toBeVisible();
  await expect(line.getByRole("button", { name: "Créer" })).toBeDisabled();
  await line.getByLabel("Part de Université fictive").fill("50");
  await line.getByRole("button", { name: "Créer" }).click();
  await expect(line).toBeHidden();
  await expect(page.getByTestId("budget-section").filter({ hasText: "Personnel" }).getByTestId("budget-section-total")).toHaveText(/60\s000,00\s€/);
  await expect(page.getByTestId("budget-by-organization").getByRole("row", { name: /CHU fictif/ })).toContainText(/30\s000,00\s€/);
});
