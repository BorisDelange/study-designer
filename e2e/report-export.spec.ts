import { readFileSync } from "node:fs";
import type { Page } from "@playwright/test";
import { createProtocol, expect, openApp, test } from "./fixtures";

/** Clicks what triggers a download and returns the downloaded file's name and text. */
async function download(page: Page, trigger: () => Promise<void>): Promise<{ name: string; text: string }> {
  const pending = page.waitForEvent("download");
  await trigger();
  const file = await pending;
  return { name: file.suggestedFilename(), text: readFileSync((await file.path())!, "utf8") };
}

async function openExportPage(page: Page) {
  await page.getByRole("button", { name: "Sauvegarde et export" }).first().click();
  await expect(page.getByRole("heading", { name: "Rapport du protocole" })).toBeVisible();
}

test("report export: options asked first, kept per protocol, inherited by a new one", async ({ page }) => {
  await page.clock.setFixedTime(new Date(2026, 10, 3, 23, 32, 12));
  await openApp(page);
  await page.getByRole("button", { name: "IMPACT", exact: true }).click();
  await openExportPage(page);

  // The PDF card asks first too; cancelling prints nothing.
  await page.getByRole("button", { name: "Rapport (PDF)" }).click();
  const pdfDialog = page.getByRole("dialog", { name: "Exporter en PDF" });
  await expect(pdfDialog.getByText("Le nom que proposera la fenêtre d'impression.")).toBeVisible();
  await pdfDialog.getByRole("button", { name: "Annuler" }).click();
  await expect(pdfDialog).toHaveCount(0);

  await page.getByRole("button", { name: "Rapport (HTML)" }).click();
  const dialog = page.getByRole("dialog", { name: "Exporter le rapport HTML" });
  // Defaults: sections flowing, nothing in landscape, no date.
  const sectionBreak = dialog.getByRole("checkbox", { name: "Commencer chaque section sur une nouvelle page" });
  await expect(sectionBreak).not.toBeChecked();
  await expect(dialog.getByRole("radio", { name: "Sans date" })).toHaveAttribute("aria-checked", "true");
  await expect(dialog.getByText("impact.html")).toBeVisible();
  const landscape = dialog.getByRole("button", { name: /^Pages en paysage/ });
  await expect(landscape).toHaveAttribute("aria-expanded", "false");
  await expect(landscape).toContainText("0 / 6");

  await sectionBreak.check();
  await landscape.click();
  await expect(landscape).toHaveAttribute("aria-expanded", "true");
  await dialog.getByRole("button", { name: "Tout cocher" }).click();
  await expect(landscape).toContainText("6 / 6");
  await dialog.getByRole("button", { name: "Tout décocher" }).click();
  await expect(landscape).toContainText("0 / 6");
  await dialog.getByRole("button", { name: "Tout cocher" }).click();
  await dialog.getByRole("checkbox", { name: "Calendrier (diagramme de Gantt)" }).uncheck();
  await expect(landscape).toContainText("5 / 6");
  await landscape.click();
  await expect(dialog.getByRole("checkbox", { name: "Tableau des variables" })).toHaveCount(0);
  await dialog.getByRole("radio", { name: "Avec la date et l'heure" }).click();
  await expect(dialog.getByText("impact-2026-11-03_23-32-12.html")).toBeVisible();

  const report = await download(page, () => dialog.getByRole("button", { name: "Exporter" }).click());
  expect(report.name).toBe("impact-2026-11-03_23-32-12.html");
  // The default template's report, paginated by the app, each section on a new page.
  const sections = report.text.match(/<section( class="[^"]*")? style=/g) ?? [];
  expect(sections.length).toBeGreaterThan(5);
  expect(report.text).toContain('<body data-section-break="1">');
  expect(report.text).toContain("function paginate()");
  for (const key of ["concept-sets-table", "variables-table", "anchor-timeline", "data-collection-table", "annex-concepts"]) {
    expect(report.text).toContain(`data-landscape="${key}"`);
  }
  expect(report.text).not.toContain('data-landscape="gantt"');
  await expect(dialog).toHaveCount(0);

  // Remembered after a reload.
  await page.reload();
  await openApp(page);
  await page.getByRole("button", { name: "IMPACT", exact: true }).click();
  await openExportPage(page);
  await page.getByRole("button", { name: "Rapport (HTML)" }).click();
  await expect(sectionBreak).toBeChecked();
  await expect(landscape).toContainText("5 / 6");
  await expect(dialog.getByRole("radio", { name: "Avec la date et l'heure" })).toHaveAttribute("aria-checked", "true");
  await dialog.getByRole("button", { name: "Annuler" }).click();

  // A new protocol starts from the choices last used.
  await page.getByRole("button", { name: "Retour aux protocoles" }).first().click();
  await createProtocol(page);
  await openExportPage(page);
  await page.getByRole("button", { name: "Rapport (HTML)" }).click();
  await expect(sectionBreak).toBeChecked();
  await expect(dialog.getByRole("radio", { name: "Avec la date et l'heure" })).toHaveAttribute("aria-checked", "true");
  // Its only wide element is the data collection table, checked from the last choices.
  await expect(landscape).toContainText("1 / 1");
  const fresh = await download(page, () => dialog.getByRole("button", { name: "Exporter" }).click());
  expect(fresh.name).toMatch(/-2026-11-03_23-32-12\.html$/);
  expect(fresh.text).toContain('data-landscape="data-collection-table"');
});
