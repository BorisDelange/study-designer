import { readFileSync } from "node:fs";
import { expect, openApp, test, waitForIsland } from "./fixtures";

const { version } = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf-8"));

test("opens on the dashboard with the example study", async ({ page }) => {
  await openApp(page);
  await expect(page.getByRole("heading", { name: "Mes protocoles" })).toBeVisible();
  await expect(page.getByRole("button", { name: "IMPACT", exact: true })).toBeVisible();
});

test("footer: version, deployment mode and the source code dialog", async ({ page }) => {
  await openApp(page);
  await waitForIsland(page, "StatusBar");
  const footer = page.getByRole("contentinfo");
  await expect(footer.getByTestId("app-version")).toHaveText(`v${version}`);
  await expect(footer.getByTestId("deployment-mode")).toHaveText("Client");
  await footer.getByRole("button", { name: "Code source" }).click();
  const dialog = page.getByRole("dialog", { name: "Code source" });
  await expect(dialog.getByRole("link", { name: /Framagit/ })).toHaveAttribute(
    "href",
    "https://framagit.org/interhop/linkr/study-designer",
  );
});

test("the footer settings menu resets every protocol", async ({ page }) => {
  await openApp(page);
  await waitForIsland(page, "StatusBar");
  await page.getByRole("button", { name: "Nouveau protocole" }).click();
  await page.getByRole("button", { name: "Retour aux protocoles" }).first().click();
  await expect(page.getByRole("button", { name: "Sans titre", exact: true })).toBeVisible();

  await page.getByRole("contentinfo").getByRole("button", { name: "Paramètres" }).click();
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

  await page.reload();
  await waitForIsland(page, "StudyDesignerApp");
  await expect(page.getByRole("heading", { name: "Mes protocoles" })).toBeVisible();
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

  // The backup is what "Import" on the dashboard reads back.
  await page.getByRole("button", { name: "Retour aux protocoles" }).first().click();
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Importer" }).click();
  await (await chooser).setFiles(await backup.path());
  await expect(page.getByRole("button", { name: "IMPACT", exact: true })).toHaveCount(2);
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
