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

  // Typed SQL is kept.
  await page.locator(".monaco-editor .view-lines").click();
  await page.keyboard.type("SELECT 42;");
  await expect(page.locator(".monaco-editor .view-lines")).toContainText("SELECT 42;");

  // Editing a generated file marks it: it no longer follows the protocol.
  await files.filter({ hasText: "0_cohort.sql" }).getByRole("button").first().click();
  await page.locator(".monaco-editor .view-lines").click();
  await page.keyboard.press("ControlOrMeta+End");
  await page.keyboard.type("\n-- edited");
  await expect(page.getByText("Modifié : ce script ne suit plus le protocole").first()).toBeVisible();

  // Rename a generated file from its menu, delete another after confirming.
  await page.getByRole("button", { name: "Actions sur 2_wide_format.sql" }).click();
  await page.getByRole("menuitem", { name: "Renommer" }).click();
  await page.getByRole("textbox", { name: "Renommer" }).fill("wide");
  await page.getByRole("textbox", { name: "Renommer" }).press("Enter");
  await page.getByRole("button", { name: "Actions sur 1_filtered_views.sql" }).click();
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
