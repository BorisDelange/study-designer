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

  // A widget of one's own, in edit mode: the protocols by study type, as a table.
  await expect(page.getByRole("button", { name: "Ajouter un widget" })).toHaveCount(0);
  await page.getByRole("button", { name: "Modifier la disposition" }).click();
  await page.getByRole("button", { name: "Ajouter un widget" }).click();
  const dialog = page.getByRole("dialog", { name: "Ajouter un widget" });
  await dialog.getByLabel("Titre", { exact: true }).fill("Par type");
  await dialog.getByRole("combobox", { name: "Affichage" }).click();
  await page.getByRole("option", { name: "Tableau" }).click();
  await dialog.getByRole("combobox", { name: "Grouper par" }).click();
  await page.getByRole("option", { name: "Type d'étude" }).click();
  await dialog.getByRole("button", { name: "Enregistrer" }).click();
  const mine = page.getByTestId("stats-widget").filter({ has: page.getByRole("heading", { name: "Par type", exact: true }) });
  await expect(mine.getByRole("table")).toBeVisible();

  // Resized by its corner: two columns wider, kept.
  const handle = page.locator(".react-grid-item", { has: mine }).locator(".react-resizable-handle");
  await handle.scrollIntoViewIfNeeded();
  const before = (await mine.boundingBox())!;
  const corner = (await handle.boundingBox())!;
  await page.mouse.move(corner.x + corner.width / 2, corner.y + corner.height / 2);
  await page.mouse.down();
  for (let step = 1; step <= 10; step++) await page.mouse.move(corner.x + 10 + step * 20, corner.y + 10);
  await page.mouse.up();
  // The widget snaps to the columns, in a short transition: its width once it no longer moves.
  let resized = 0;
  await expect
    .poll(async () => {
      const now = (await mine.boundingBox())!.width;
      const settled = now === resized;
      resized = now;
      return settled && now > before.width + 40;
    })
    .toBe(true);
  await page.getByRole("button", { name: "Verrouiller la disposition" }).click();
  await expect(page.locator(".react-grid-item.react-resizable-hide")).toHaveCount(6);
  await expect(handle).toBeHidden();

  await page.reload();
  await waitForIsland(page, "StatisticsApp");
  await expect(page.getByRole("heading", { name: "Par type", exact: true })).toBeVisible();
  await expect(page.getByTestId("stats-widget")).toHaveCount(6);
  const kept = page.getByTestId("stats-widget").filter({ has: page.getByRole("heading", { name: "Par type", exact: true }) });
  await expect.poll(async () => Math.round((await kept.boundingBox())!.width - resized)).toBe(0);
});
