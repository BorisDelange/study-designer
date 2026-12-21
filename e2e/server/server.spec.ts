import type { Browser, Page } from "@playwright/test";
import { expect, test, waitForIsland } from "../fixtures";

/**
 * Server mode, on a new instance (scripts/e2e-server.mjs): the site under the base path /sd,
 * the API beside it. The journeys run in order, on one instance: the first one sets it up.
 * Paths are relative to the base (no leading slash): `./` is the dashboard.
 */
test.describe.configure({ mode: "serial" });

const PASSWORD = "a long enough password";

async function signIn(page: Page, username: string): Promise<void> {
  await page.goto("./");
  await page.getByLabel("Identifiant").fill(username);
  await page.getByLabel("Mot de passe").fill(PASSWORD);
  await page.getByRole("button", { name: "Se connecter" }).click();
  await waitForIsland(page, "StudyDesignerApp");
  await expect(page.getByRole("heading", { name: "Mes protocoles" })).toBeVisible();
}

async function signedIn(browser: Browser, username: string): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  await signIn(page, username);
  return page;
}

/** An account made by the admin through the API (the Users tab is the first journey's). */
async function makeAccount(page: Page, username: string, role: string, firstName: string): Promise<void> {
  const session = await page.evaluate(() => JSON.parse(localStorage.getItem("linkr-sd-session") ?? "{}"));
  const r = await page.request.post("api/v1/users", {
    headers: { Authorization: `Bearer ${session.access_token}` },
    data: { username, password: PASSWORD, role, profile: { firstName } },
  });
  expect(r.status(), await r.text()).toBe(201);
}

test("first run: the wizard creates the admin and the example protocols, the admin adds an account", async ({ page }) => {
  await page.goto("./");
  await expect(page.getByText("Première configuration")).toBeVisible();
  await page.getByLabel("Prénom").fill("Ada");
  await page.getByLabel("Mot de passe", { exact: true }).fill(PASSWORD);
  await page.getByLabel("Confirmer le mot de passe").fill(PASSWORD);
  await page.getByRole("button", { name: "Créer le compte administrateur" }).click();
  await waitForIsland(page, "StudyDesignerApp");
  await expect(page.getByRole("button", { name: "IMPACT", exact: true })).toBeVisible();
  await expect(page.getByRole("contentinfo")).toContainText("Serveur");

  // The Users tab: a new editor account.
  await page.goto("settings?tab=users");
  await page.getByRole("button", { name: "Ajouter un compte" }).click();
  const dialog = page.getByRole("dialog", { name: "Ajouter un compte" });
  await dialog.getByLabel("Identifiant").fill("eve");
  await dialog.getByLabel("Prénom").fill("Eve");
  await dialog.getByLabel("Mot de passe").fill(PASSWORD);
  await dialog.getByRole("button", { name: "Enregistrer" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("cell", { name: "eve", exact: true })).toBeVisible();

  await makeAccount(page, "bob", "editor", "Bob");
  await makeAccount(page, "vera", "viewer", "Vera");
});

test("a wrong password is refused, and an editor sees only what is shared with them", async ({ page }) => {
  await page.goto("./");
  await page.getByLabel("Identifiant").fill("eve");
  await page.getByLabel("Mot de passe").fill("not the password at all");
  await page.getByRole("button", { name: "Se connecter" }).click();
  await expect(page.getByRole("alert")).toHaveText("Identifiant ou mot de passe incorrect.");

  await signIn(page, "eve");
  // The admin's example protocols are not shared with eve.
  await expect(page.getByRole("button", { name: "IMPACT", exact: true })).toHaveCount(0);
});

test("eve shares a protocol with bob; both edit it, each sees the other's change and presence", async ({ browser }) => {
  // Co-authors' changes and presence come with the poll, every 10 s.
  test.setTimeout(120_000);
  const eve = await signedIn(browser, "eve");
  await eve.getByRole("button", { name: "Nouveau protocole" }).click();
  const create = eve.getByRole("dialog", { name: "Nouveau protocole" });
  await create.getByLabel("Sigle").fill("SHARED");
  await create.getByRole("button", { name: "Créer" }).click();
  await expect(eve.locator("aside").first()).toBeVisible();

  // Members: bob as editor, and the whole instance can read it.
  await eve.getByRole("banner").getByRole("button", { name: "Menu du protocole SHARED" }).click();
  await eve.getByRole("menuitem", { name: "Modifier" }).click();
  const edit = eve.getByRole("dialog", { name: "Modifier le protocole" });
  await edit.getByRole("tab", { name: "Membres" }).click();
  await edit.getByRole("combobox", { name: "Ajouter" }).click();
  await eve.getByRole("option", { name: /Bob/ }).click();
  await edit.getByRole("button", { name: "Ajouter", exact: true }).click();
  await edit.getByLabel("Partager avec toute l'instance").check();
  await edit.getByRole("button", { name: "Enregistrer les membres" }).click();
  await expect(edit.getByRole("status")).toHaveText("Membres enregistrés.");
  await eve.keyboard.press("Escape");

  const bob = await signedIn(browser, "bob");
  await bob.getByRole("button", { name: "SHARED", exact: true }).click();
  await expect(bob.locator("aside").first()).toBeVisible();
  const shortPath = new URL(bob.url()).pathname;

  // Each sees the other there (the poll records who has it open, every 10 s).
  await expect(eve.getByRole("banner").getByLabel("Aussi ouvert par : Bob")).toBeVisible({ timeout: 25_000 });
  await expect(bob.getByRole("banner").getByLabel("Aussi ouvert par : Eve")).toBeVisible({ timeout: 25_000 });

  // Two sections, one each, at the same time: both changes are kept, on both sides.
  await eve.locator("aside").first().getByRole("button", { name: "Contexte et justification" }).click();
  await eve.getByRole("textbox", { name: "Contexte et justification" }).fill("Written by Eve");
  await bob.getByRole("banner").getByRole("button", { name: "Menu du protocole SHARED" }).click();
  await bob.getByRole("menuitem", { name: "Modifier" }).click();
  const bobEdit = bob.getByRole("dialog", { name: "Modifier le protocole" });
  await bobEdit.getByLabel("Sigle / acronyme").fill("SHARED-2");
  await bobEdit.getByRole("button", { name: "Enregistrer" }).click();
  await expect(bobEdit).toBeHidden();

  await expect(eve.getByRole("banner").getByRole("button", { name: "Menu du protocole SHARED-2" })).toBeVisible({ timeout: 25_000 });
  await bob.locator("aside").first().getByRole("button", { name: "Contexte et justification" }).click();
  await expect(bob.getByRole("main")).toContainText("Written by Eve", { timeout: 25_000 });

  // A reload of the protocol's own URL, under the base path, through the 404 page.
  await bob.goto(`${shortPath.replace(/\/[^/]+$/, "")}/context`);
  await expect(bob.getByRole("main")).toContainText("Written by Eve");
  await expect(bob).toHaveURL(/\/sd\/protocols\/[0-9a-f]{8}\/context$/);
});

test("a viewer reads a protocol shared with the instance, without editing it", async ({ page }) => {
  await signIn(page, "vera");
  await expect(page.getByRole("button", { name: "Nouveau protocole" })).toHaveCount(0);
  await page.getByRole("button", { name: "SHARED-2", exact: true }).click();
  await expect(page.getByRole("banner").getByText("Lecture seule")).toBeVisible();
  await page.locator("aside").first().getByRole("button", { name: "Contexte et justification" }).click();
  await expect(page.getByText("Written by Eve")).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Contexte et justification" })).toHaveCount(0);
});
