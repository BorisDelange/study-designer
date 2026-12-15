import { expect, openApp, test } from "./fixtures";

test("scripts: the SQL is highlighted by the site's own Monaco, with no request outside the site", async ({ page }) => {
  const outside: string[] = [];
  await page.route((url) => !["localhost", "127.0.0.1"].includes(url.hostname), (route) => {
    outside.push(route.request().url());
    return route.abort();
  });
  await page.setViewportSize({ width: 1440, height: 900 });
  await openApp(page);
  await page.getByRole("button", { name: "IMPACT", exact: true }).click();
  await page.getByRole("button", { name: "Avancé", exact: true }).click();
  await page.getByTestId("app-sidebar").getByRole("button", { name: "Scripts" }).click();
  await expect(page).toHaveURL(/\/protocols\/[^/]+\/scripts$/);

  // Monaco tokenises the SQL (coloured spans) and draws its line numbers with its stylesheet.
  await expect(page.locator(".monaco-editor .view-line span[class*='mtk']").first()).toBeVisible();
  await expect(page.locator(".monaco-editor .line-numbers").first()).toBeVisible();
  expect(await page.locator(".monaco-editor .view-line span.mtk1 ~ span:not(.mtk1)").count()).toBeGreaterThan(0);
  expect(outside).toEqual([]);
});

test("scripts: create, rename, edit and delete files, then regenerate them after confirming", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openApp(page);
  await page.getByRole("button", { name: "IMPACT", exact: true }).click();
  await page.getByRole("button", { name: "Avancé", exact: true }).click();
  await page.getByTestId("app-sidebar").getByRole("button", { name: "Scripts" }).click();
  const files = page.getByTestId("script-file");
  await expect(files).toHaveText(["0_cohort.sql", "1_filtered_views.sql", "2_wide_format.sql"]);
  await expect(page.getByRole("button", { name: "Régénérer les scripts" })).toBeDisabled();

  // A new file is named in place; a name taken by another file is refused.
  await page.getByRole("button", { name: "Nouveau script" }).click();
  const rename = page.getByRole("textbox", { name: "Renommer" });
  await rename.fill("0_COHORT");
  await expect(page.getByText("Un autre fichier porte déjà ce nom.")).toBeVisible();
  await rename.fill("checks");
  await rename.press("Enter");
  await expect(files).toHaveText(["0_cohort.sql", "1_filtered_views.sql", "2_wide_format.sql", "checks.sql"]);

  // Typed SQL is a draft until saved, from the toolbar above the tabs.
  const save = page.getByTestId("scripts-toolbar").getByRole("button", { name: /^Enregistrer/ });
  await expect(save).toBeDisabled();
  await page.locator(".monaco-editor .view-lines").click();
  await page.keyboard.type("SELECT 42;");
  await expect(page.locator(".monaco-editor .view-lines")).toContainText("SELECT 42;");
  await expect(page.getByTestId("scripts-toolbar")).toContainText("Modifications non enregistrées");
  await save.click();
  await expect(save).toBeDisabled();

  // Editing a generated file, saved with Cmd/Ctrl+S, marks it: it no longer follows the protocol.
  await files.filter({ hasText: "0_cohort.sql" }).getByRole("button").first().click();
  await page.locator(".monaco-editor .view-lines").click();
  await page.keyboard.press("ControlOrMeta+End");
  await page.keyboard.type("\n-- edited");
  await expect(page.getByText("Modifié : ce script ne suit plus le protocole")).toHaveCount(0);
  // Monaco reads the platform from the user agent, Windows's in this profile: Ctrl, not Cmd.
  await page.keyboard.press("Control+s");
  await expect(page.getByText("Modifié : ce script ne suit plus le protocole").first()).toBeVisible();

  // Closing a tab with unsaved edits asks; not saving drops them.
  await page.locator(".monaco-editor .view-lines").click();
  await page.keyboard.press("ControlOrMeta+End");
  await page.keyboard.type("\n-- draft");
  await page.getByRole("button", { name: "Fermer 0_cohort.sql" }).click();
  const unsaved = page.getByRole("alertdialog");
  await expect(unsaved).toContainText("0_cohort.sql a des modifications non enregistrées");
  await unsaved.getByRole("button", { name: "Ne pas enregistrer" }).click();
  await files.filter({ hasText: "0_cohort.sql" }).getByRole("button").first().click();
  await expect(page.locator(".monaco-editor .view-lines")).toContainText("-- edited");
  await expect(page.locator(".monaco-editor .view-lines")).not.toContainText("-- draft");

  // A file's menu opens on a right click (no "…" button): rename a generated file, delete another after confirming.
  await expect(page.getByRole("button", { name: /^Actions sur/ })).toHaveCount(0);
  await files.filter({ hasText: "2_wide_format.sql" }).click({ button: "right" });
  await page.getByRole("menuitem", { name: "Renommer" }).click();
  // The name is boxed in place, the row keeping its height.
  const rowHeight = (await files.first().boundingBox())!.height;
  expect((await page.getByRole("textbox", { name: "Renommer" }).locator("xpath=ancestor::li").boundingBox())!.height).toBeCloseTo(rowHeight, 0);
  await page.getByRole("textbox", { name: "Renommer" }).fill("wide");
  await page.getByRole("textbox", { name: "Renommer" }).press("Enter");
  await files.filter({ hasText: "1_filtered_views.sql" }).click({ button: "right" });
  await page.getByRole("menuitem", { name: "Supprimer" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Supprimer" }).click();
  await expect(files).toHaveText(["0_cohort.sql", "wide.sql", "checks.sql"]);

  // The changes survive a reload.
  await page.reload();
  await expect(files).toHaveText(["0_cohort.sql", "wide.sql", "checks.sql"]);

  // Download all: one icon, a ZIP of the files as they are.
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Tout télécharger (.zip)" }).click(),
  ]);
  expect(download.suggestedFilename()).toBe("IMPACT_sql_scripts.zip");

  // Regenerate asks first, then brings back the three generated files.
  await page.getByRole("button", { name: "Régénérer les scripts" }).click();
  const confirm = page.getByRole("alertdialog");
  await expect(confirm).toContainText("scripts ajoutés supprimés");
  await confirm.getByRole("button", { name: "Régénérer" }).click();
  await expect(files).toHaveText(["0_cohort.sql", "1_filtered_views.sql", "2_wide_format.sql"]);
  await expect(page.getByText("Modifié : ce script ne suit plus le protocole")).toHaveCount(0);
});
