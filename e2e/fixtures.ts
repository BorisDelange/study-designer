import JSZip from "jszip";
import { test as base, expect, type Page } from "@playwright/test";

/** Every journey fails on an uncaught exception in the page. */
export const test = base.extend<{ pageErrors: Error[] }>({
  pageErrors: [
    async ({ page }, use) => {
      const errors: Error[] = [];
      page.on("pageerror", (e) => errors.push(e));
      await use(errors);
      expect(errors, "uncaught page errors").toEqual([]);
    },
    { auto: true },
  ],
});

/**
 * Opens an app page and waits until React has hydrated it: the server-rendered
 * dashboard is visible earlier, but a click on it before hydration does nothing.
 */
export async function openApp(page: Page, path = "/"): Promise<void> {
  await page.goto(path);
  await waitForIsland(page, "StudyDesignerApp");
}

/** Waits until an Astro island (by component file name) has hydrated. */
export async function waitForIsland(page: Page, component: string): Promise<void> {
  await page.locator(`astro-island[component-url*="${component}"]:not([ssr])`).waitFor({ state: "attached" });
}

/** Creates a protocol from the dashboard: the dialog asks its acronym first, then the protocol opens. */
export async function createProtocol(page: Page, acronym = "ESSAI"): Promise<void> {
  await page.getByRole("button", { name: "Nouveau protocole" }).click();
  const dialog = page.getByRole("dialog", { name: "Nouveau protocole" });
  await dialog.getByLabel("Sigle").fill(acronym);
  await dialog.getByRole("button", { name: "Créer" }).click();
  await expect(page.locator("aside").first()).toBeVisible();
}

export { expect };

/** A repository as GitLab's API serves it (`repository/archive.zip`): every file under one `<repo>-<ref>-<sha>/` folder. */
export async function gitArchive(files: Record<string, string | Buffer>): Promise<Buffer> {
  const zip = new JSZip();
  for (const [path, data] of Object.entries(files)) zip.file(`repo-main-0123abc/${path}`, data);
  return zip.generateAsync({ type: "nodebuffer" });
}
