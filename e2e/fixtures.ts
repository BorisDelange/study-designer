import { test as base, expect, type Locator, type Page } from "@playwright/test";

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

/**
 * A browser whose template and cost libraries start empty rather than with the content
 * installed by default (the call for projects, the demo cost grid): for a journey about the
 * libraries themselves. Set once, on the first page: a later load keeps what the journey stored.
 */
export async function withEmptyLibraries(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const empty: [string, string][] = [
      ["linkr-sd-protocol-templates", JSON.stringify({ version: 1, templates: [] })],
      ["linkr-sd-cost-references", JSON.stringify({ version: 1, tables: [] })],
    ];
    for (const [key, value] of empty) if (localStorage.getItem(key) === null) localStorage.setItem(key, value);
  });
}

/** The parts of the application's frame (the sidebar, the header, the footer), ready with it. */
const SHELL_PARTS = new Set(["AppShell", "AppSidebar", "HeaderActions", "StatusBar"]);

/**
 * Waits until a page of the application (by its component's name, `PAGE_COMPONENT_NAMES`) or its
 * frame is in place and React handles its clicks: the site is one application whose pages open
 * in the browser (docs/planning/single-page-app-plan.md).
 */
export async function waitForIsland(page: Page, component: string): Promise<void> {
  const name = SHELL_PARTS.has(component) ? "AppShell" : component;
  await page.locator(`[data-sd-ready="${name}"]`).first().waitFor({ state: "attached" });
}

/** Creates a protocol from the dashboard: the dialog asks its acronym first, then the protocol opens. */
export async function createProtocol(page: Page, acronym = "ESSAI"): Promise<void> {
  await page.getByRole("button", { name: "Nouveau protocole" }).click();
  const dialog = page.getByRole("dialog", { name: "Nouveau protocole" });
  await dialog.getByLabel("Sigle").fill(acronym);
  await dialog.getByRole("button", { name: "Créer" }).click();
  await expect(page.locator("aside").first()).toBeVisible();
}

/**
 * In the new protocol dialog, choose its template: a click on the template's card opens the
 * picker, where a click on a template's card picks it.
 */
export async function pickTemplate(page: Page, dialog: Locator, name: string | RegExp): Promise<void> {
  await dialog.getByRole("group", { name: "Template" }).getByTestId("template-card").click();
  const picker = page.getByRole("dialog", { name: "Choisir un template" });
  await picker.getByRole("button", typeof name === "string" ? { name, exact: true } : { name }).click();
  await expect(picker).toBeHidden();
}

export { expect };

/**
 * A repository as GitLab's API serves it to a page: the list of its files (`repository/tree`,
 * under `path`) and each file (`repository/files/<path>/raw`). The answer to a request of the
 * repository `project` (the end of its path), else null. `url` decoded.
 */
export function gitRepo(url: string, project: string, files: Record<string, string | Buffer>): { status?: number; json?: unknown; body?: string | Buffer } | null {
  if (!url.includes(`/${project}/repository/`)) return null;
  const u = new URL(url);
  if (u.pathname.endsWith("/repository/tree")) {
    const path = u.searchParams.get("path");
    const paths = Object.keys(files).filter((p) => !path || p.startsWith(`${path}/`));
    return paths.length ? { json: paths.map((p) => ({ type: "blob", path: p })) } : { status: 404, body: "" };
  }
  const m = /\/repository\/files\/(.+)\/raw$/.exec(u.pathname);
  return m && m[1] in files ? { body: files[m[1]] } : { status: 404, body: "" };
}
