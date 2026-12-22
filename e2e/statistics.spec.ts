import { readFile } from "node:fs/promises";
import { expect, openApp, test, waitForIsland } from "./fixtures";

test("statistics: the default overview counts the browser's protocols; a widget added is kept, and each downloads as CSV", async ({ page }) => {
  await openApp(page);
  const count = await page.getByTestId("protocol-card").count();
  expect(count).toBeGreaterThan(0);

  await page.locator("aside").first().getByRole("link", { name: "Statistiques" }).click();
  await waitForIsland(page, "StatisticsApp");
  await expect(page.getByRole("heading", { name: "Statistiques", level: 1 })).toBeVisible();
  const total = page.getByTestId("stats-widget").filter({ has: page.getByRole("heading", { name: "Protocoles", exact: true }) });
  await expect(total.getByTestId("widget-number")).toHaveText(String(count));
  const byStatus = page.getByTestId("stats-widget").filter({ has: page.getByRole("heading", { name: "Par statut" }) });
  await expect(byStatus.getByRole("listitem").first()).toBeVisible();

  // CSV: a line a group, then the total.
  const pending = page.waitForEvent("download");
  await byStatus.getByRole("button", { name: "Télécharger Par statut en CSV" }).click();
  const csv = await readFile((await (await pending).path())!, "utf8");
  expect(csv.split("\r\n")[0]).toBe("Statut,Nombre de protocoles,Protocoles");
  expect(csv).toContain(`Total,${count},${count}`);

  // A widget of one's own: the protocols by study type, as a table.
  await page.getByRole("button", { name: "Ajouter un widget" }).click();
  const dialog = page.getByRole("dialog", { name: "Ajouter un widget" });
  await dialog.getByLabel("Libellé (français)").fill("Par type");
  await dialog.getByRole("combobox", { name: "Affichage" }).click();
  await page.getByRole("option", { name: "Tableau" }).click();
  await dialog.getByRole("combobox", { name: "Grouper par" }).click();
  await page.getByRole("option", { name: "Type d'étude" }).click();
  await dialog.getByRole("button", { name: "Enregistrer" }).click();
  const mine = page.getByTestId("stats-widget").filter({ has: page.getByRole("heading", { name: "Par type", exact: true }) });
  await expect(mine.getByRole("table")).toBeVisible();

  await page.reload();
  await waitForIsland(page, "StatisticsApp");
  await expect(page.getByRole("heading", { name: "Par type", exact: true })).toBeVisible();
  await expect(page.getByTestId("stats-widget")).toHaveCount(6);
});
