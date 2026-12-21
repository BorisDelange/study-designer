import { test, expect, openApp, waitForIsland } from "./fixtures";

test("a protocol's texts in each language: written in the page's, the other's shown and named until written", async ({ page }) => {
  await openApp(page);
  const nav = page.locator("aside").first();

  // IMPACT is written in both: its context in French here, in English on the English site,
  // each edited apart.
  await page.getByRole("button", { name: "IMPACT", exact: true }).click();
  await nav.getByRole("button", { name: "Contexte et justification" }).click();
  const fr = page.getByRole("textbox", { name: "Contexte et justification" });
  await expect(fr).toHaveValue(/^La mortalité hospitalière reste un enjeu majeur/);
  await fr.fill("Le contexte, en français.");
  await page.getByRole("button", { name: "Passer en anglais" }).click();
  await waitForIsland(page, "StudyDesignerApp");
  const en = page.getByRole("textbox", { name: "Context & Rationale" });
  await expect(en).toHaveValue(/^In-hospital mortality remains a major challenge/);
  await en.fill("The context, in English.");
  await page.getByRole("button", { name: "Switch to French" }).click();
  await waitForIsland(page, "StudyDesignerApp");
  await expect(page.getByRole("textbox", { name: "Contexte et justification" })).toHaveValue("Le contexte, en français.");

  // A protocol made in French: in English, its French title and description, the page naming them.
  await page.getByRole("button", { name: "Retour aux protocoles" }).first().click();
  await page.getByRole("button", { name: "Nouveau protocole" }).click();
  const dialog = page.getByRole("dialog", { name: "Nouveau protocole" });
  await dialog.getByLabel("Sigle").fill("SEDA");
  await dialog.getByLabel("Titre complet de l'étude").fill("Sédation en réanimation");
  await dialog.getByRole("button", { name: "Créer" }).click();
  await nav.getByRole("button", { name: "Informations générales" }).click();
  await page.getByRole("button", { name: "Passer en anglais" }).click();
  await waitForIsland(page, "StudyDesignerApp");
  await expect(page.getByText(/Not written in English yet, shown in French: /)).toBeVisible();
  const title = page.getByRole("textbox", { name: "Full study title" });
  await expect(title).toHaveValue("Sédation en réanimation");
  // Written in English, it is no longer named; the French one is kept.
  await title.fill("Sedation in intensive care");
  await expect(page.getByText(/Not written in English yet/)).toHaveCount(0);
  await page.getByRole("button", { name: "Switch to French" }).click();
  await waitForIsland(page, "StudyDesignerApp");
  await expect(page.getByRole("textbox", { name: "Titre complet de l'étude" })).toHaveValue("Sédation en réanimation");
});

test("a template's default written in both languages: a protocol made in French reads it in English too", async ({ page }) => {
  await page.goto("/templates");
  await waitForIsland(page, "ProtocolTemplatesApp");
  await page.getByRole("button", { name: "Nouveau template" }).click();
  const create = page.getByRole("dialog", { name: "Nouveau template" });
  await create.getByLabel("Nom").fill("Bilingue");
  await create.getByRole("button", { name: "Créer" }).click();
  const outline = page.getByRole("navigation", { name: "Structure du template" });
  await outline.getByRole("button", { name: "Ajouter une page ou un groupe" }).click();
  await page.getByRole("menuitem", { name: "Nouvelle page…" }).click();
  const pageDialog = page.getByRole("dialog", { name: "Nouvelle page" });
  await pageDialog.getByLabel("Nom de la page").fill("Accueil");
  await pageDialog.getByRole("button", { name: "Créer" }).click();
  await page.getByRole("button", { name: "Ajouter un champ" }).click();
  const add = page.getByRole("dialog", { name: "Ajouter un champ" });
  await add.getByRole("button", { name: /^Texte court/ }).click();
  await add.getByLabel("Libellé", { exact: true }).fill("Salutation");
  await add.getByLabel("Valeur par défaut").fill("Bonjour");
  await add.getByRole("button", { name: "Ajouter", exact: true }).click();
  await expect(add).toBeHidden();

  // Its default written in English, on the English page of the same template.
  await page.goto(`/en/templates${new URL(page.url()).search}`);
  await waitForIsland(page, "ProtocolTemplatesApp");
  await page.getByRole("textbox", { name: "Salutation" }).click();
  const settings = page.getByRole("complementary", { name: "Settings" });
  await expect(settings.getByLabel("Default value")).toHaveAttribute("placeholder", "Bonjour");
  await settings.getByLabel("Default value").fill("Hello");

  // A protocol made in French on that template: the default in French here, in English there.
  await openApp(page);
  await page.getByRole("button", { name: "Nouveau protocole" }).click();
  const dialog = page.getByRole("dialog", { name: "Nouveau protocole" });
  await dialog.getByLabel("Sigle").fill("BILINGUE");
  await dialog.getByRole("combobox", { name: "Template" }).click();
  await page.getByRole("option", { name: "Bilingue · v1.0.0" }).click();
  await dialog.getByRole("button", { name: "Créer" }).click();
  await page.locator("aside").first().getByRole("button", { name: "Accueil" }).click();
  const edit = page.getByRole("banner").getByRole("button", { name: "Modifier", exact: true });
  if (await edit.isVisible()) await edit.click();
  await expect(page.getByRole("textbox", { name: "Salutation" })).toHaveValue("Bonjour");
  await page.getByRole("button", { name: "Passer en anglais" }).click();
  await waitForIsland(page, "StudyDesignerApp");
  const englishEdit = page.getByRole("banner").getByRole("button", { name: "Edit", exact: true });
  if (await englishEdit.isVisible()) await englishEdit.click();
  await expect(page.getByRole("textbox", { name: "Salutation" })).toHaveValue("Hello");
  await expect(page.getByText(/Not written in English yet/)).toHaveCount(0);
});
