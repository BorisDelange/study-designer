import { readFileSync } from "node:fs";
import ExcelJS from "exceljs";
import { expect, openApp, test, waitForIsland } from "./fixtures";

/** The header row of the workbook's data collection sheet. */
async function dataCollectionHeader(path: string): Promise<string[]> {
  const wb = new ExcelJS.Workbook();
  const bytes = readFileSync(path);
  await wb.xlsx.load(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
  const sheet = wb.getWorksheet("Recueil de données");
  expect(sheet, "data collection sheet").toBeDefined();
  return (sheet!.getRow(1).values as unknown[]).slice(1).map(String);
}

test("data collection: edit the columns, preview the table with example ids, export it to Excel", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openApp(page);
  await page.getByRole("button", { name: "IMPACT", exact: true }).click();
  const sidebar = page.getByTestId("app-sidebar");
  await sidebar.getByRole("button", { name: "Recueil de données" }).click();
  await expect(page).toHaveURL(/\/protocols\/[^/]+\/data-collection$/);

  // The default columns, then the variables, as headers of the preview.
  const columns = page.getByTestId("data-collection-column");
  await expect(columns).toHaveCount(8);
  await expect(columns.first()).toContainText("ID du patient");
  // The columns and the preview are two tabs.
  const columnsTab = page.getByRole("tab", { name: /Colonnes du recueil/ });
  const previewTab = page.getByRole("tab", { name: "Aperçu du tableau" });
  await expect(columnsTab).toHaveAttribute("aria-selected", "true");
  // The variables' columns are listed after them, told apart: defined on the Variables page.
  const variableColumns = page.getByTestId("data-collection-variable");
  await expect(variableColumns).toHaveCount(20);
  await expect(variableColumns.first()).toContainText("Âge");
  await expect(variableColumns.first()).toContainText("Variable");
  await expect(columnsTab).toContainText("28");
  await previewTab.click();
  await expect(page.getByRole("columnheader", { name: "patient_id" })).toBeVisible();
  // A variable's header tells its four dimensions on hover.
  await page.getByRole("columnheader", { name: "age" }).getByText("age", { exact: true }).hover();
  const details = page.getByTestId("data-collection-column-details");
  await expect(details).toContainText("Âge");
  await expect(details).toContainText("Ancrage temporel");
  await expect(details).toContainText("Fenêtre temporelle");
  await page.mouse.move(0, 0);
  await columnsTab.click();

  // Add a column: the name follows the label until it is typed; a taken name is refused.
  await page.getByRole("button", { name: "Ajouter une colonne" }).click();
  const dialog = page.getByRole("dialog", { name: "Ajouter une colonne" });
  await dialog.getByLabel("Libellé").fill("Unité de soins");
  await expect(dialog.getByLabel("Nom de colonne")).toHaveValue("unite_de_soins");
  await dialog.getByLabel("Nom de colonne").fill("patient_id");
  await expect(dialog.getByText("Une autre colonne, ou une variable, porte déjà ce nom.")).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Ajouter" })).toBeDisabled();
  await dialog.getByLabel("Nom de colonne").fill("care_unit");
  await dialog.getByRole("button", { name: "Ajouter" }).click();
  await expect(columns).toHaveCount(9);
  await expect(columns.last()).toContainText("care_unit");

  // Drag it up one place.
  const grip = await page.getByRole("button", { name: "Déplacer la colonne care_unit" }).boundingBox();
  const above = await columns.nth(7).boundingBox();
  await page.mouse.move(grip!.x + grip!.width / 2, grip!.y + grip!.height / 2);
  await page.mouse.down();
  await page.mouse.move(grip!.x + grip!.width / 2, above!.y + above!.height / 2, { steps: 10 });
  await page.mouse.move(grip!.x + grip!.width / 2, above!.y + above!.height / 2 - 4, { steps: 2 });
  await page.mouse.up();
  await expect(columns.nth(7)).toContainText("care_unit");
  await previewTab.click();
  await expect(page.getByRole("columnheader", { name: "care_unit" })).toBeVisible();

  // Example ids in the identifier columns only: patient > hospitalization > unit stay.
  await expect(page.getByText("Données fictives")).toBeVisible();
  const row = (n: number) => page.getByRole("row").nth(n).getByRole("cell");
  await expect(row(1).nth(0)).toHaveText("1001");
  await expect(row(1).nth(1)).toHaveText("20001");
  await expect(row(1).nth(2)).toHaveText("300001");
  await expect(row(1).nth(3)).toHaveText("");
  await expect(row(1).last()).toHaveText("");
  // The first patient has two hospitalizations, the second of them two unit stays.
  await expect(row(3).nth(0)).toHaveText("1001");
  await expect(row(3).nth(1)).toHaveText("20002");
  await expect(page.getByTestId("data-table-count")).toHaveText("15 / 15 résultats");

  // The column menu hides a column of the preview.
  await page.getByTestId("column-visibility").click();
  await page.getByRole("menuitemcheckbox", { name: "birth_date" }).click();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("columnheader", { name: "birth_date" })).toHaveCount(0);

  // Deleting asks first.
  await columnsTab.click();
  await page.getByRole("button", { name: "Supprimer la colonne unit_discharge_dt" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Supprimer" }).click();
  await expect(columns).toHaveCount(8);

  // Read mode: no editing.
  await page.getByRole("button", { name: "Lecture", exact: true }).click();
  await expect(page.getByRole("button", { name: "Ajouter une colonne" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Modifier la colonne/ })).toHaveCount(0);
  await page.getByRole("button", { name: "Modifier", exact: true }).click();

  // The Excel export writes the same table: the protocol's columns, then the variables.
  await previewTab.click();
  const previewHeaders = await page.getByRole("columnheader").allTextContents();
  // The preview's button leads to the export page, where the workbook is written.
  await page.getByRole("button", { name: "Exporter en Excel" }).click();
  await expect(page).toHaveURL(/\/protocols\/[^/]+\/export$/);
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: /Excel \(\.xlsx\)/ }).click(),
  ]);
  expect(download.suggestedFilename()).toBe("impact.xlsx");
  const header = await dataCollectionHeader(await download.path());
  expect(header.slice(0, 8)).toEqual([
    "patient_id",
    "hospitalization_id",
    "unit_stay_id",
    "birth_date",
    "hosp_admission_dt",
    "hosp_discharge_dt",
    "unit_admission_dt",
    "care_unit",
  ]);
  // birth_date was only hidden in the preview; otherwise the file and the preview agree.
  expect(header.filter((h) => h !== "birth_date")).toEqual(previewHeaders);

  // Saved with the protocol: still there after a reload.
  await page.reload();
  await waitForIsland(page, "StudyDesignerApp");
  await sidebar.getByRole("button", { name: "Recueil de données" }).click();
  await columnsTab.click();
  await expect(columns.nth(7)).toContainText("care_unit");
});

test("data collection: the variables' columns lead to the Variables tab", async ({ page }) => {
  await openApp(page);
  await page.getByRole("button", { name: "IMPACT", exact: true }).click();
  await page.getByTestId("app-sidebar").getByRole("button", { name: "Recueil de données" }).click();
  await page.getByRole("button", { name: "Gérer les variables" }).click();
  await expect(page.getByRole("tab", { name: "Variables", exact: true })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("button", { name: "Ajouter une variable" })).toBeVisible();
});
