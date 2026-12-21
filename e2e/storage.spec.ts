import type { Page } from "@playwright/test";
import { createProtocol, expect, openApp, test, waitForIsland } from "./fixtures";

const KEY = "linkr-study-designer";

/**
 * Stores `change(the stored value)` from a page that does not run the protocol app (the app
 * saves its own state when it is left), then opens the app on it.
 */
async function openOnStored(page: Page, change: (raw: string | null) => string): Promise<void> {
  await openApp(page);
  await page.goto("/catalog");
  const raw = await page.evaluate((key) => localStorage.getItem(key), KEY);
  await page.evaluate(([key, value]) => localStorage.setItem(key, value), [KEY, change(raw)]);
  await openApp(page);
}

test("stored protocols that cannot be read are kept aside, never saved over, and offered as a copy", async ({ page }) => {
  await openOnStored(page, () => "{not a state");

  const alert = page.getByRole("alert").filter({ hasText: "n'ont pas pu être lus" });
  await expect(alert).toBeVisible();
  await expect(page.getByTestId("protocol-card")).toHaveCount(0);
  const download = page.waitForEvent("download");
  await alert.getByRole("button", { name: "Télécharger une copie" }).click();
  expect((await download).suggestedFilename()).toMatch(/^study-designer-stored-data-\d{4}-\d{2}-\d{2}\.json$/);

  // Nothing written over it, and a copy kept aside, after a reload too.
  await page.waitForTimeout(500);
  await page.reload();
  await waitForIsland(page, "StudyDesignerApp");
  const stored = await page.evaluate((key) => ({
    value: localStorage.getItem(key),
    copies: Object.keys(localStorage).filter((k) => k.startsWith(`${key}.corrupt-`)).map((k) => localStorage.getItem(k)),
  }), KEY);
  expect(stored).toEqual({ value: "{not a state", copies: ["{not a state"] });

  // A protocol made then is saved: the value it replaces is kept aside.
  await createProtocol(page, "APRES");
  await expect.poll(() => page.evaluate((key) => {
    try {
      return JSON.parse(localStorage.getItem(key) ?? "{}").projects?.length;
    } catch {
      return "unreadable";
    }
  }, KEY)).toBe(1);
});

test("a stored protocol that cannot be read leaves the others shown, and says so", async ({ page }) => {
  await openOnStored(page, (raw) => {
    const state = JSON.parse(raw!);
    state.projects.push("not a protocol");
    return JSON.stringify(state);
  });
  await expect(page.getByRole("alert").filter({ hasText: "1 protocole(s) enregistré(s)" })).toBeVisible();
  await expect(page.getByRole("button", { name: "IMPACT", exact: true })).toBeVisible();
});

test("two tabs keep each other's protocols", async ({ page, context }) => {
  await openApp(page);
  const other = await context.newPage();
  await openApp(other);
  await createProtocol(other, "ONGLET-B");
  // The first tab, left on the dashboard, shows it without a reload.
  await expect(page.getByRole("button", { name: "ONGLET-B", exact: true })).toBeVisible();
  await createProtocol(page, "ONGLET-A");
  await other.getByRole("button", { name: "Retour aux protocoles" }).first().click();
  await expect(other.getByRole("button", { name: "ONGLET-A", exact: true })).toBeVisible();
  await other.reload();
  await waitForIsland(other, "StudyDesignerApp");
  await expect(other.getByRole("button", { name: "ONGLET-B", exact: true })).toBeVisible();
  await expect(other.getByRole("button", { name: "ONGLET-A", exact: true })).toBeVisible();
});

test("a save the browser refuses is said, and tried again on the next change", async ({ page }) => {
  await openApp(page);
  await page.evaluate((key) => {
    const setItem = Storage.prototype.setItem;
    (window as unknown as { refuse: boolean }).refuse = true;
    Storage.prototype.setItem = function (k: string, v: string) {
      if (k === key && (window as unknown as { refuse: boolean }).refuse) throw new DOMException("full", "QuotaExceededError");
      return setItem.call(this, k, v);
    };
  }, KEY);
  await createProtocol(page, "PLEIN");
  const alert = page.getByRole("alert").filter({ hasText: "n'ont pas pu être enregistrées" });
  await expect(alert).toBeVisible();
  await page.evaluate(() => ((window as unknown as { refuse: boolean }).refuse = false));
  await page.getByRole("button", { name: "Retour aux protocoles" }).first().click();
  await expect(alert).toHaveCount(0);
  await page.reload();
  await waitForIsland(page, "StudyDesignerApp");
  await expect(page.getByRole("button", { name: "PLEIN", exact: true })).toBeVisible();
});
