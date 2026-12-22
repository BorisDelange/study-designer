import type { Page } from "@playwright/test";
import { expect, openApp, test, waitForIsland } from "./fixtures";

/** A mark set on the window: still there, the page changed without loading a document. */
async function markWindow(page: Page) {
  await page.evaluate(() => ((window as unknown as { sdSameWindow: boolean }).sdSameWindow = true));
}
const sameWindow = (page: Page) => page.evaluate(() => (window as unknown as { sdSameWindow?: boolean }).sdSameWindow === true);

test("one application: the sidebar's pages open in place, Back and Forward too, the title and header follow; the language reloads", async ({ page }) => {
  await openApp(page);
  await markWindow(page);
  const sidebar = page.getByTestId("app-sidebar");

  await sidebar.getByRole("link", { name: "Templates" }).click();
  await waitForIsland(page, "ProtocolTemplatesApp");
  await expect(page).toHaveURL(/\/templates$/);
  await expect(page).toHaveTitle("Templates · Study Designer");
  await expect(sidebar.getByRole("link", { name: "Templates" })).toHaveAttribute("aria-current", "page");
  await expect(page.locator("header [data-header-title]")).toHaveText("Templates");

  await sidebar.getByRole("link", { name: "Paramètres" }).click();
  await waitForIsland(page, "SettingsApp");
  await expect(page).toHaveTitle("Paramètres · Study Designer");

  await page.goBack();
  await waitForIsland(page, "ProtocolTemplatesApp");
  await page.goBack();
  await waitForIsland(page, "StudyDesignerApp");
  await expect(page.getByTestId("protocol-card").first()).toBeVisible();
  await page.goForward();
  await waitForIsland(page, "ProtocolTemplatesApp");
  expect(await sameWindow(page)).toBe(true);

  // Another language is another document: the window loads it.
  await page.getByRole("button", { name: "Passer en anglais" }).click();
  await waitForIsland(page, "ProtocolTemplatesApp");
  await expect(page).toHaveURL(/\/en\/templates$/);
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  expect(await sameWindow(page)).toBe(false);
});

test("one application: a protocol's last change is kept when another page opens at once, and its sidebar gives way to the site's", async ({ page }) => {
  await openApp(page);
  await markWindow(page);
  await page.getByRole("button", { name: "IMPACT", exact: true }).click();
  await page.locator("aside").first().getByRole("button", { name: "Contexte et justification" }).click();
  const editor = page.getByRole("textbox", { name: "Contexte et justification" });
  await editor.fill("Written just before leaving");
  // The header's About, at once: within the save's debounce.
  await page.getByRole("banner").getByRole("link", { name: "À propos" }).click();
  await waitForIsland(page, "AboutPage");
  await expect(page.getByRole("heading", { name: "Pourquoi cet outil ?" })).toBeVisible();
  await expect(page.getByTestId("app-sidebar").getByRole("link", { name: "Templates" })).toBeVisible();
  expect(await sameWindow(page)).toBe(true);

  await page.getByTestId("app-sidebar").getByRole("link", { name: "Protocoles" }).click();
  await waitForIsland(page, "StudyDesignerApp");
  await page.getByRole("button", { name: "IMPACT", exact: true }).click();
  await page.locator("aside").first().getByRole("button", { name: "Contexte et justification" }).click();
  await expect(page.getByRole("textbox", { name: "Contexte et justification" })).toHaveValue("Written just before leaving");
});

test("one application: a script left unsaved asks before another page opens", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openApp(page);
  await page.getByRole("button", { name: "IMPACT", exact: true }).click();
  await page.getByRole("button", { name: "Avancé", exact: true }).click();
  await page.getByTestId("app-sidebar").getByRole("button", { name: "Scripts" }).click();
  await page.locator(".monaco-editor .view-lines").click();
  await page.keyboard.type("SELECT 42;");
  await expect(page.getByTestId("scripts-toolbar")).toContainText("Modifications non enregistrées");

  const asked: string[] = [];
  page.once("dialog", (dialog) => {
    asked.push(dialog.message());
    void dialog.dismiss();
  });
  const about = page.getByRole("banner").getByRole("link", { name: "À propos" });
  await about.click();
  await expect.poll(() => asked).toEqual(["Des modifications ne sont pas enregistrées. Quitter la page sans les enregistrer ?"]);
  await expect(page).toHaveURL(/\/scripts$/);
  await expect(page.locator(".monaco-editor .view-lines")).toContainText("SELECT 42;");

  page.once("dialog", (dialog) => void dialog.accept());
  await about.click();
  await waitForIsland(page, "AboutPage");
  await expect(page).toHaveURL(/\/about$/);
});
