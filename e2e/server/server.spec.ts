import JSZip from "jszip";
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
  await page.getByLabel("Nom d'utilisateur").fill(username);
  await page.getByLabel(/^Mot de passe/).fill(PASSWORD);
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
  // Step 1: the database the server runs on.
  await expect(page.getByRole("heading", { name: "Bienvenue sur Study Designer" })).toBeVisible();
  await expect(page.getByText("SQLite", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Suivant" }).click();
  // Step 2: the admin's account; the rules are said under the field before the request.
  await page.getByLabel("Nom d'utilisateur").fill("admin");
  await page.getByLabel(/^Mot de passe/).fill("too short");
  await page.getByLabel("Confirmer le mot de passe").fill("too short");
  await expect(page.getByText("Au moins 10 caractères sont requis.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Créer le compte" })).toBeDisabled();
  await page.getByLabel(/^Mot de passe/).fill(PASSWORD);
  await expect(page.getByText("Les mots de passe ne correspondent pas.")).toBeVisible();
  await page.getByLabel("Confirmer le mot de passe").fill(PASSWORD);
  await page.getByRole("button", { name: "Créer le compte" }).click();
  // Step 3: the example protocols.
  await expect(page.getByRole("checkbox", { name: "Installer les protocoles d'exemple" })).toBeChecked();
  await page.getByRole("button", { name: "Installer et terminer" }).click();
  await waitForIsland(page, "StudyDesignerApp");
  await expect(page.getByRole("button", { name: "IMPACT", exact: true })).toBeVisible();
  await expect(page.getByRole("contentinfo")).toContainText("Serveur");

  // The Users tab: a new editor account.
  await page.goto("settings?tab=users");
  await page.getByRole("button", { name: "Ajouter un compte" }).click();
  const dialog = page.getByRole("dialog", { name: "Ajouter un compte" });
  await dialog.getByLabel("Nom d'utilisateur").fill("eve");
  await dialog.getByLabel("Prénom").fill("Eve");
  await dialog.getByLabel(/^Mot de passe/).fill(PASSWORD);
  await dialog.getByRole("button", { name: "Enregistrer" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("cell", { name: "eve", exact: true })).toBeVisible();

  // The only admin keeps its role and stays active.
  await page.getByRole("row").filter({ has: page.getByRole("cell", { name: "admin", exact: true }) }).getByRole("button", { name: "Modifier le compte" }).click();
  const own = page.getByRole("dialog", { name: "Modifier le compte" });
  await expect(own.getByRole("combobox", { name: "Rôle" })).toBeDisabled();
  await expect(own.getByRole("checkbox", { name: /Compte actif/ })).toBeDisabled();
  await expect(own.getByText("Seul administrateur actif de l'instance")).toBeVisible();
  await own.getByRole("button", { name: "Annuler" }).click();
  await expect(own).toBeHidden();

  await makeAccount(page, "bob", "editor", "Bob");
  await makeAccount(page, "vera", "viewer", "Vera");
});

test("a wrong password is refused, and an editor sees only what is shared with them", async ({ page }) => {
  await page.goto("./");
  await page.getByLabel("Nom d'utilisateur").fill("eve");
  await page.getByLabel(/^Mot de passe/).fill("not the password at all");
  await page.getByRole("button", { name: "Se connecter" }).click();
  await expect(page.getByRole("alert")).toHaveText("Nom d'utilisateur ou mot de passe incorrect.");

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
  // Bob is the protocol's referent, a function flagged assignee.
  await edit.getByRole("button", { name: "Fonctions de Bob" }).click();
  await eve.getByRole("menuitemcheckbox", { name: "Référent" }).click();
  await eve.keyboard.press("Escape");
  await expect(edit.getByRole("button", { name: "Fonctions de Bob" })).toContainText("Référent");
  await edit.getByLabel("Partager avec toute l'instance").check();
  await edit.getByRole("button", { name: "Enregistrer les membres" }).click();
  await expect(edit.getByRole("status")).toHaveText("Membres enregistrés.");
  await eve.keyboard.press("Escape");

  const bob = await signedIn(browser, "bob");
  // His card says he is assigned, and Assigned to: Me keeps it.
  const card = bob.getByTestId("protocol-card").filter({ hasText: "SHARED" });
  await expect(card.getByTestId("card-assignee")).toHaveText("Bob");
  await bob.getByRole("button", { name: "Filtres" }).click();
  await bob.getByRole("menuitemcheckbox", { name: "Moi (Bob)" }).click();
  await bob.keyboard.press("Escape");
  await expect(bob.getByTestId("protocol-card")).toHaveCount(1);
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

async function athenaZip(): Promise<Buffer> {
  const zip = new JSZip();
  zip.file(
    "VOCABULARY.csv",
    [
      "vocabulary_id\tvocabulary_name\tvocabulary_reference\tvocabulary_version\tvocabulary_concept_id",
      "None\tOMOP Standardized Vocabularies\tOMOP generated\tv5.0 27-FEB-26\t44819096",
      "LOINC\tLogical Observation Identifiers Names and Codes (Regenstrief Institute)\thttp://loinc.org\tLOINC 2.80\t44819102",
    ].join("\n"),
  );
  zip.file(
    "CONCEPT.csv",
    [
      "concept_id\tconcept_name\tdomain_id\tvocabulary_id\tconcept_class_id\tstandard_concept\tconcept_code\tvalid_start_date\tvalid_end_date\tinvalid_reason",
      "3027018\tHeart rate\tMeasurement\tLOINC\tClinical Observation\tS\t8867-4\t19700101\t20991231\t",
      "3024171\tRespiratory rate\tMeasurement\tLOINC\tClinical Observation\tS\t9279-1\t19700101\t20991231\t",
    ].join("\r\n"),
  );
  return zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
}

test("the admin imports vocabularies for the instance; an editor searches them, without importing", async ({ browser }) => {
  const admin = await signedIn(browser, "admin");
  await admin.goto("vocabularies?section=ohdsi&tab=manage");
  await waitForIsland(admin, "VocabulariesApp");
  await admin.getByRole("button", { name: "Importer depuis ATHENA" }).click();
  const dialog = admin.getByRole("dialog", { name: "Importer des vocabulaires" });
  const chooser = admin.waitForEvent("filechooser");
  await dialog.getByRole("button", { name: "Choisir les fichiers" }).click();
  await (await chooser).setFiles({ name: "vocabulary_download_v5.zip", mimeType: "application/zip", buffer: await athenaZip() });
  await expect(dialog.getByText("Version ATHENA : v5.0 27-FEB-26")).toBeVisible();
  await expect(dialog.getByRole("checkbox", { name: "Importer LOINC" })).toBeChecked();
  await dialog.getByRole("button", { name: "Importer", exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(admin.getByRole("row", { name: /LOINC/ })).toContainText("LOINC 2.80");

  const eve = await signedIn(browser, "eve");
  await eve.goto("vocabularies?section=ohdsi&tab=manage");
  await waitForIsland(eve, "VocabulariesApp");
  await expect(eve.getByRole("row", { name: /LOINC/ })).toContainText("LOINC 2.80");
  await expect(eve.getByRole("button", { name: "Importer depuis ATHENA" })).toHaveCount(0);
  await expect(eve.getByRole("button", { name: "Supprimer le vocabulaire" })).toHaveCount(0);
  await eve.getByRole("tab", { name: "Concepts" }).click();
  const nameFilter = eve.getByRole("textbox", { name: "Filtrer Nom du concept" });
  await nameFilter.fill("heart");
  await nameFilter.press("Enter");
  await expect(eve.getByRole("cell", { name: "Heart rate" })).toBeVisible();
  await expect(eve.getByRole("cell", { name: "Respiratory rate" })).toHaveCount(0);
});

test("a reviewer reads the statistics of every protocol, without editing the dashboards; an editor has no Statistics entry", async ({ browser }) => {
  const admin = await signedIn(browser, "admin");
  await makeAccount(admin, "rita", "reviewer", "Rita");
  await expect(admin.locator("aside").first().getByRole("link", { name: "Statistiques" })).toBeVisible();

  const rita = await signedIn(browser, "rita");
  // A reviewer reads every protocol: the statistics count them all.
  const cards = await rita.getByTestId("protocol-card").count();
  expect(cards).toBeGreaterThan(2);
  await rita.locator("aside").first().getByRole("link", { name: "Statistiques" }).click();
  await waitForIsland(rita, "StatisticsApp");
  const total = rita.getByTestId("stats-widget").filter({ has: rita.getByRole("heading", { name: "Protocoles", exact: true }) });
  await expect(total.getByTestId("widget-number")).toHaveText(String(cards));
  await expect(rita.getByRole("button", { name: "Ajouter un widget" })).toHaveCount(0);
  await expect(rita.getByRole("button", { name: "Modifier la disposition" })).toHaveCount(0);

  const eve = await signedIn(browser, "eve");
  await expect(eve.locator("aside").first().getByRole("link", { name: "Protocoles" })).toBeVisible();
  // The link stays in the page, hidden by the permissions style before the first paint.
  await expect(eve.locator("aside").first().getByRole("link", { name: "Statistiques" })).toBeHidden();
});

test("the admin adds a role in Settings, ticks what it allows, and an account given it sees the statistics", async ({ browser }) => {
  const admin = await signedIn(browser, "admin");
  await admin.goto("settings?tab=roles");
  const matrix = admin.getByTestId("roles-matrix");
  await expect(matrix.getByRole("columnheader", { name: /Investigateur/ })).toBeVisible();
  await admin.getByRole("button", { name: "Ajouter un rôle" }).click();
  const dialog = admin.getByRole("dialog", { name: "Nouveau rôle" });
  await dialog.getByRole("textbox", { name: "Nom", exact: true }).fill("Analyste");
  await dialog.getByRole("combobox", { name: "Partir des permissions de" }).click();
  await admin.getByRole("option", { name: "Aucun rôle (aucune permission)" }).click();
  await dialog.getByRole("button", { name: "Créer" }).click();
  await expect(dialog).toBeHidden();
  await expect(matrix.getByRole("columnheader", { name: /Analyste/ })).toBeVisible();

  await matrix.getByRole("checkbox", { name: "stats:read pour Analyste" }).check();
  await matrix.getByRole("checkbox", { name: "protocol:read-any pour Analyste" }).check();
  // The admin's column: every permission, not to be changed.
  await expect(matrix.getByRole("checkbox", { name: "stats:read pour Administrateur" })).toBeDisabled();
  await admin.getByRole("button", { name: "Enregistrer", exact: true }).click();
  await expect(admin.getByRole("button", { name: "Enregistrer", exact: true })).toBeDisabled();

  await makeAccount(admin, "ana", "analyste", "Ana");
  const ana = await signedIn(browser, "ana");
  await expect(ana.locator("aside").first().getByRole("link", { name: "Statistiques" })).toBeVisible();

  // Held by an account, it cannot be deleted.
  await admin.reload();
  await expect(matrix.getByRole("button", { name: "Supprimer le rôle Analyste" })).toBeDisabled();
});
