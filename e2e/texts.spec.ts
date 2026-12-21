import { test, expect, openApp, waitForIsland } from "./fixtures";

test("a protocol's texts in each language: written in the page's, the other's shown and named until written", async ({ page }) => {
  await openApp(page);
  const nav = page.locator("aside").first();

  // IMPACT's context, of before, stands for both languages; rewritten in French, the English stays.
  await page.getByRole("button", { name: "IMPACT", exact: true }).click();
  await nav.getByRole("button", { name: "Contexte et justification" }).click();
  const fr = page.getByRole("textbox", { name: "Contexte et justification" });
  const original = await fr.inputValue();
  await fr.fill("Le contexte, en français.");
  await page.getByRole("button", { name: "Passer en anglais" }).click();
  await waitForIsland(page, "StudyDesignerApp");
  const en = page.getByRole("textbox", { name: "Context & Rationale" });
  await expect(en).toHaveValue(original);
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
