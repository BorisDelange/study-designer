import { readFileSync } from "node:fs";
import { expect, openApp, test, waitForIsland } from "./fixtures";

const { version } = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf-8"));

test("opens on the dashboard with the example study", async ({ page }) => {
  await openApp(page);
  await expect(page.getByRole("heading", { name: "Mes protocoles" })).toBeVisible();
  await expect(page.getByRole("button", { name: "IMPACT", exact: true })).toBeVisible();
});

test("footer: version linked to its commit, deployment mode and the source code dialog", async ({ page }) => {
  await openApp(page);
  await waitForIsland(page, "StatusBar");
  const footer = page.getByRole("contentinfo");
  await expect(footer.getByTestId("app-version")).toHaveText(`v${version}`);
  await expect(footer.getByTestId("app-version-link")).toHaveAttribute("href", /\/-\/commit\/[0-9a-f]{7,}$/);
  await expect(footer.getByTestId("deployment-mode")).toHaveText("Client");
  await footer.getByRole("button", { name: "Code source" }).click();
  const dialog = page.getByRole("dialog", { name: "Code source" });
  await expect(dialog.getByRole("link", { name: /Framagit/ })).toHaveAttribute(
    "href",
    "https://framagit.org/interhop/linkr/study-designer",
  );
});

test("the header settings menu resets every protocol", async ({ page }) => {
  await openApp(page);
  await waitForIsland(page, "SettingsMenu");
  await page.getByRole("button", { name: "Nouveau protocole" }).click();
  await page.getByRole("button", { name: "Retour aux protocoles" }).first().click();
  await expect(page.getByRole("button", { name: "Sans titre", exact: true })).toBeVisible();

  await page.getByRole("banner").getByRole("button", { name: "Paramètres" }).click();
  await page.getByRole("menuitem", { name: "Réinitialiser" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Réinitialiser" }).click();

  await expect(page.getByRole("button", { name: "Sans titre", exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "IMPACT", exact: true })).toBeVisible();
});

test("the editor fills the window, sidebar down to the footer", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openApp(page);
  await page.getByRole("button", { name: "IMPACT", exact: true }).click();
  const sidebar = page.locator("aside").first();
  await expect(sidebar).toBeVisible();

  const footer = await page.getByRole("contentinfo").boundingBox();
  const aside = await sidebar.boundingBox();
  expect(footer!.y + footer!.height).toBeCloseTo(900, 0);
  expect(aside!.y + aside!.height).toBeCloseTo(footer!.y, 0);
  expect(await page.evaluate(() => document.scrollingElement!.scrollHeight)).toBeLessThanOrEqual(900);
});

test("a new protocol is kept after a reload", async ({ page }) => {
  await openApp(page);
  await page.getByRole("button", { name: "Nouveau protocole" }).first().click();
  await expect(page.locator("aside").first()).toBeVisible();

  // The URL names the protocol: a reload reopens it.
  await page.reload();
  await waitForIsland(page, "StudyDesignerApp");
  await expect(page.getByTestId("project-menu")).toContainText("Sans titre");
  await page.getByRole("button", { name: "Retour aux protocoles" }).first().click();
  await expect(page.getByRole("button", { name: "Sans titre", exact: true })).toBeVisible();
});

test("serves the English version under /en/", async ({ page }) => {
  await openApp(page, "/en/");
  await expect(page.getByRole("heading", { name: "My protocols" })).toBeVisible();
  await expect(page.getByRole("contentinfo").getByRole("button", { name: "Source code" })).toBeVisible();
});

test("export page: a backup that imports back, and a self-contained HTML report", async ({ page }) => {
  await openApp(page);
  await page.getByRole("button", { name: "IMPACT", exact: true }).click();
  await page.getByRole("button", { name: /Sauvegarde et export/ }).first().click();

  const [backup] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Télécharger une sauvegarde" }).click(),
  ]);
  expect(backup.suggestedFilename()).toBe("study-designer-impact.json");

  const [report] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: /Rapport HTML/ }).click(),
  ]);
  expect(report.suggestedFilename()).toBe("impact.html");
  const reportPage = await page.context().newPage();
  // The download is saved without its extension, so open its content rather than the file.
  await reportPage.setContent(readFileSync(await report.path(), "utf-8"));
  await reportPage.waitForFunction(() => document.body.dataset.ready === "1");
  expect(await reportPage.locator(".sheet").count()).toBeGreaterThan(3);
  await expect(reportPage.locator(".sheet").first().getByRole("heading", { name: "IMPACT" })).toBeVisible();

  // The backup is what "Import" on the dashboard reads back. Here the protocol is
  // already present, so the import asks: keep both.
  await page.getByRole("button", { name: "Retour aux protocoles" }).first().click();
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Importer" }).click();
  await (await chooser).setFiles(await backup.path());
  await page.getByRole("alertdialog", { name: "Ce protocole est déjà présent" }).getByRole("button", { name: "Garder les deux" }).click();
  await expect(page.getByTestId("protocol-card")).toHaveCount(2);
  await expect(page.getByRole("button", { name: "IMPACT (copie)", exact: true })).toBeVisible();
});

test("importing a backup of a renamed protocol recognizes it and can replace it", async ({ page }) => {
  await openApp(page);
  const card = page.getByRole("button", { name: "IMPACT", exact: true });
  const [backup] = await Promise.all([
    page.waitForEvent("download"),
    card.getByRole("button", { name: "Actions" }).click().then(() => page.getByRole("menuitem", { name: "Télécharger une sauvegarde" }).click()),
  ]);

  // Renamed since the backup: still the same protocol.
  await card.getByRole("button", { name: "Actions" }).click();
  await page.getByRole("menuitem", { name: "Modifier" }).click();
  await page.getByRole("dialog").getByLabel("Sigle / acronyme").fill("RENAMED");
  await page.getByRole("dialog").getByRole("button", { name: "Enregistrer" }).click();

  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Importer" }).click();
  await (await chooser).setFiles(await backup.path());
  const dialog = page.getByRole("alertdialog", { name: "Ce protocole est déjà présent" });
  await expect(dialog).toContainText("« RENAMED »");
  await dialog.getByRole("button", { name: "Remplacer" }).click();

  await expect(page.getByTestId("protocol-card")).toHaveCount(1);
  await expect(page.getByRole("button", { name: "IMPACT", exact: true })).toBeVisible();
});

test("PDF export prints the report once it is paginated", async ({ page }) => {
  // The print dialog cannot be driven headless: record what would be printed instead.
  await page.addInitScript(() => {
    window.print = () => {
      const w = window.top as Window & { __printed?: { ready?: string; sheets: number } };
      w.__printed = { ready: document.body.dataset.ready, sheets: document.querySelectorAll(".sheet").length };
      window.dispatchEvent(new Event("afterprint"));
    };
  });
  await openApp(page);
  await page.getByRole("button", { name: "IMPACT", exact: true }).click();
  await page.getByRole("button", { name: /Sauvegarde et export/ }).first().click();
  await page.getByRole("button", { name: /^PDF/ }).click();

  const printed = await page.waitForFunction(() => (window as Window & { __printed?: unknown }).__printed);
  expect(await printed.jsonValue()).toMatchObject({ ready: "1" });
  expect(((await printed.jsonValue()) as { sheets: number }).sheets).toBeGreaterThan(3);
  await expect(page.locator("iframe[aria-hidden]")).toHaveCount(0);
});

test("general information: chips set the status, labels reach their fields", async ({ page }) => {
  await openApp(page);
  await page.getByRole("button", { name: "IMPACT", exact: true }).click();

  await page.getByRole("radiogroup", { name: "Statut" }).getByRole("radio", { name: "Soumis" }).click();
  await expect(page.getByRole("radio", { name: "Soumis" })).toHaveAttribute("aria-checked", "true");
  await page.getByLabel("Date de fin").fill("2027-12-31");

  await page.getByRole("tab", { name: /Auteurs/ }).click();
  await page.getByRole("button", { name: "Ajouter un auteur" }).click();
  await page.getByLabel("Prénom").fill("Camille");
  await page.getByLabel("Nom", { exact: true }).fill("Martin");

  await page.getByText("Lecture").click();
  await expect(page.getByText("Camille Martin")).toBeVisible();
  await page.getByRole("tab", { name: /Détails/ }).click();
  await expect(page.getByText("31 décembre 2027")).toBeVisible();

  await page.getByRole("button", { name: "Retour aux protocoles" }).first().click();
  const card = page.getByRole("button", { name: "IMPACT", exact: true });
  await expect(card.getByText("Soumis")).toBeVisible();
  await expect(card.getByText("Camille Martin")).toBeVisible();
});

test("edit a protocol's name and description from its card", async ({ page }) => {
  await openApp(page);
  const card = page.getByRole("button", { name: "IMPACT", exact: true });
  await card.getByRole("button", { name: "Actions" }).click();
  await page.getByRole("menuitem", { name: "Modifier" }).click();

  const dialog = page.getByRole("dialog", { name: "Modifier le protocole" });
  await dialog.getByLabel("Sigle / acronyme").fill("IMPACT-2");
  await dialog.getByLabel("Description").fill("Mortalité en réanimation.");
  await dialog.getByRole("button", { name: "Enregistrer" }).click();

  const edited = page.getByRole("button", { name: "IMPACT-2", exact: true });
  await expect(edited).toBeVisible();
  await expect(edited.getByText("Mortalité en réanimation.")).toBeVisible();
});

test("the project menu edits, duplicates and deletes the open protocol", async ({ page }) => {
  await openApp(page);
  await page.getByRole("button", { name: "IMPACT", exact: true }).click();

  // Only actions on this protocol: switching protocol goes through the dashboard.
  await page.getByTestId("project-menu").click();
  await expect(page.getByRole("menuitem")).toHaveText(["Modifier", "Dupliquer", "Supprimer"]);
  await page.getByRole("menuitem", { name: "Dupliquer" }).click();
  // The copy opens, under a name of its own.
  await expect(page.getByTestId("project-menu")).toContainText("IMPACT (copie)");
  await expect(page.getByRole("menu")).toHaveCount(0);

  await page.getByTestId("project-menu").click();
  await expect(page.getByRole("menu")).toBeVisible();
  await page.getByRole("menuitem", { name: "Supprimer" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Supprimer" }).click();
  await expect(page.getByRole("heading", { name: "Mes protocoles" })).toBeVisible();
  await expect(page.getByRole("button", { name: "IMPACT (copie)", exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "IMPACT", exact: true })).toBeVisible();
});

test("the sidebar resizes down to an icon rail and back", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openApp(page);
  await page.getByRole("button", { name: "IMPACT", exact: true }).click();
  const sidebar = page.locator("aside").first();
  const handle = page.getByTestId("sidebar-resize-handle");

  const box = (await handle.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + 200);
  await page.mouse.down();
  await page.mouse.move(box.x + 120, box.y + 200, { steps: 5 });
  await page.mouse.up();
  expect(Math.round((await sidebar.boundingBox())!.width)).toBeGreaterThan(330);

  await page.mouse.move(box.x + 120, box.y + 200);
  await page.mouse.down();
  await page.mouse.move(80, box.y + 200, { steps: 5 });
  await page.mouse.up();
  // Released narrow, it snaps to the icon rail: icons stay, labels move to tooltips.
  expect(Math.round((await sidebar.boundingBox())!.width)).toBe(52);
  await expect(sidebar.getByRole("button", { name: "Contexte et justification" })).toBeVisible();
  await expect(sidebar.getByText("Contexte et justification")).toHaveCount(0);

  await sidebar.getByRole("button", { name: "Déplier la barre latérale" }).click();
  expect(Math.round((await sidebar.boundingBox())!.width)).toBeGreaterThan(300);
  await expect(sidebar.getByText("Contexte et justification")).toBeVisible();
});

test("long texts: the context editor fills the page, objectives split in two tabs", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openApp(page);
  await page.getByRole("button", { name: "IMPACT", exact: true }).click();
  const sidebar = page.locator("aside").first();

  await sidebar.getByRole("button", { name: "Contexte et justification" }).click();
  const editor = page.getByRole("textbox", { name: "Contexte et justification" });
  await expect(editor).toBeVisible();
  expect((await editor.boundingBox())!.height).toBeGreaterThan(450);

  await sidebar.getByRole("button", { name: "Objectifs" }).click();
  await expect(page.getByText("Objectif principal")).toBeVisible();
  await expect(page.getByText("Objectifs secondaires")).toHaveCount(0);
  await page.getByRole("tab", { name: /Secondaires/ }).click();
  await expect(page.getByText("Objectifs secondaires")).toBeVisible();
});

test("every page and tab has its URL: reload, Back, a shared link through the 404 page", async ({ page }) => {
  await openApp(page);
  await page.getByRole("button", { name: "IMPACT", exact: true }).click();
  await expect(page).toHaveURL(/\/protocols\/[0-9a-f]{8}\/general-info$/);
  const short = new URL(page.url()).pathname.split("/")[2];

  await page.locator("aside").getByRole("button", { name: "Objectifs" }).click();
  await page.getByRole("tab", { name: /Secondaires/ }).click();
  await expect(page).toHaveURL(`/protocols/${short}/objectives?tab=secondary`);

  await page.reload();
  await expect(page.getByRole("tab", { name: /Secondaires/ })).toHaveAttribute("aria-selected", "true");

  await page.goBack();
  await expect(page).toHaveURL(`/protocols/${short}/general-info`);
  await expect(page.getByRole("tab", { name: /Détails/ })).toBeVisible();

  // A protocol URL has no file on the static site: the 404 page hands it to the app.
  await page.goto(`/protocols/${short}/context`);
  await expect(page).toHaveURL(`/protocols/${short}/context`);
  await expect(page.getByRole("heading", { name: "Contexte et justification", level: 2 })).toBeVisible();

  // The same page in English keeps its place.
  await page.getByRole("link", { name: "Switch to EN" }).click();
  await expect(page).toHaveURL(`/en/protocols/${short}/context`);
  await expect(page.getByRole("heading", { name: "Context & Rationale", level: 2 })).toBeVisible();
});

test("a protocol this browser does not hold leads to the dashboard", async ({ page }) => {
  await page.goto("/protocols/deadbeef/context");
  await expect(page).toHaveURL("/");
  await expect(page.getByRole("heading", { name: "Mes protocoles" })).toBeVisible();
});
