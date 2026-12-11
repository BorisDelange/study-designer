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
