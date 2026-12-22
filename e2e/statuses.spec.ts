import { expect, openApp, test, waitForIsland } from "./fixtures";

test("protocol statuses: one added in Settings is offered to a protocol, shown on its card and in the filter, and its change is dated", async ({ page }) => {
  await page.goto("/settings?tab=statuses");
  await waitForIsland(page, "SettingsApp");
  const panel = page.getByTestId("protocol-statuses");
  await expect(panel.getByRole("listitem")).toHaveCount(4);
  await panel.getByLabel("Libellé (français)").last().fill("En relecture");
  await panel.getByLabel("Libellé (anglais)").last().fill("In review");
  await panel.getByRole("button", { name: "Ajouter", exact: true }).click();
  await expect(panel.getByRole("listitem")).toHaveCount(5);
  await expect(panel.getByRole("listitem", { name: "En relecture" })).toContainText("in-review");
  // Moved up, before Approuvé.
  await panel.getByRole("listitem", { name: "En relecture" }).getByRole("button", { name: "Monter" }).click();
  await panel.getByRole("listitem", { name: "En relecture" }).getByRole("button", { name: "Monter" }).click();
  await expect(panel.getByRole("listitem").nth(2)).toHaveAccessibleName("En relecture");

  await openApp(page);
  const impact = page.getByRole("button", { name: "IMPACT", exact: true });
  await impact.getByRole("button", { name: "Actions" }).click();
  await page.getByRole("menuitem", { name: "Modifier" }).click();
  const dialog = page.getByRole("dialog", { name: "Modifier le protocole" });
  await dialog.getByRole("tab", { name: "Métadonnées" }).click();
  await dialog.getByRole("combobox", { name: "Statut" }).click();
  await expect(page.getByRole("option")).toHaveText(["Brouillon", "Soumis", "En relecture", "Approuvé", "Archivé"]);
  await page.getByRole("option", { name: "En relecture" }).click();
  await dialog.getByRole("button", { name: "Enregistrer" }).click();
  await expect(impact).toContainText("En relecture");

  // The filter offers it; the change is in the protocol's history.
  await page.getByRole("button", { name: "Filtres" }).click();
  await expect(page.getByRole("menuitemcheckbox", { name: "En relecture" })).toBeVisible();
  await page.keyboard.press("Escape");
  const history = await page.evaluate(() => {
    const state = JSON.parse(localStorage.getItem("linkr-study-designer") ?? "{}");
    const p = (state.projects ?? []).find((x: { generalInfo?: { acronym?: string } }) => x.generalInfo?.acronym === "IMPACT");
    return p?.statusHistory ?? [];
  });
  expect(history.at(-1)).toMatchObject({ status: "in-review" });
  expect(Date.parse(history.at(-1).at)).toBeGreaterThan(0);

  // Removed in Settings, the protocol keeps it, shown as unknown.
  await page.goto("/settings?tab=statuses");
  await waitForIsland(page, "SettingsApp");
  await panel.getByRole("listitem", { name: "En relecture" }).getByRole("button", { name: "Supprimer le statut" }).click();
  await expect(page.getByRole("alertdialog")).toContainText("1 protocole(s) l'ont");
  await page.getByRole("alertdialog").getByRole("button", { name: "Supprimer" }).click();
  await expect(panel.getByRole("listitem")).toHaveCount(4);
  await openApp(page);
  await expect(page.getByRole("button", { name: "IMPACT", exact: true })).toContainText("in-review");
});
