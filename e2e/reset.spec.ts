import type { Page } from "@playwright/test";
import { createProtocol, expect, openApp, test, waitForIsland } from "./fixtures";

/**
 * Settings → Reset, one kind at a time: what each clears and what it keeps, the attachments'
 * files included (protocols and cost tables share one database, so a kind reset deletes only the
 * files it alone holds). The stored values are made up.
 */

const ATTACHMENT = (id: string, fileName: string) => ({ id, fileName, mimeType: "text/plain", size: 3, description: "", createdAt: "2026-12-21" });

/** The ids of the attachments' files this browser holds. */
async function storedFiles(page: Page): Promise<string[]> {
  return page.evaluate(
    () =>
      new Promise<string[]>((resolve, reject) => {
        const open = indexedDB.open("linkr-sd-attachments", 1);
        open.onupgradeneeded = () => open.result.createObjectStore("files", { keyPath: "id" });
        open.onsuccess = () => {
          const req = open.result.transaction("files", "readonly").objectStore("files").getAllKeys();
          req.onsuccess = () => {
            open.result.close();
            resolve((req.result as string[]).sort());
          };
          req.onerror = () => reject(req.error);
        };
        open.onerror = () => reject(open.error);
      }),
  );
}

async function storedKeys(page: Page): Promise<string[]> {
  return page.evaluate(() => Object.keys(localStorage));
}

/** Resets one kind from the Settings page, after asking, and waits for the page to say so. */
async function reset(page: Page, scope: string) {
  await page.goto("/settings?tab=reset");
  await waitForIsland(page, "SettingsApp");
  await page.getByRole("button", { name: "Aucun" }).click();
  await page.getByRole("checkbox", { name: scope, exact: true }).click();
  await page.getByRole("button", { name: "Réinitialiser" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Réinitialiser" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Les données choisies ont été effacées de ce navigateur." })).toBeVisible();
}

test("reset, one kind at a time: each clears its own data and files, the others are kept", async ({ page }) => {
  // A protocol of the user's, with a file attached; a cost table with a file in its README; a profile; this Study Designer named, its organisation set.
  await openApp(page);
  await createProtocol(page);
  await page.goto("/settings?tab=reset");
  await waitForIsland(page, "SettingsApp");
  await page.evaluate(
    async ({ protocolFile, tableFile }) => {
      const state = JSON.parse(localStorage.getItem("linkr-study-designer")!);
      state.projects.find((p: { generalInfo?: { acronym?: string } }) => p.generalInfo?.acronym === "ESSAI").attachments = [protocolFile];
      localStorage.setItem("linkr-study-designer", JSON.stringify(state));
      const now = "2026-12-21T10:00:00.000Z";
      const table = { id: "t-1", lineageId: "l-1", version: "1.0.0", name: { fr: "Grille fictive" }, currency: "EUR", sources: [], rows: [], attachments: [tableFile], createdAt: now, updatedAt: now };
      localStorage.setItem("linkr-sd-cost-references", JSON.stringify({ version: 1, tables: [{ table }] }));
      localStorage.setItem("linkr-sd-profile", JSON.stringify({ firstName: "Ada", lastName: "Lovelace", email: "", affiliation: "", profession: "", orcid: "" }));
      localStorage.setItem("linkr-sd-instance", JSON.stringify({ name: { fr: "Recherche fictive" }, description: {} }));
      localStorage.setItem("linkr-sd-organization", JSON.stringify({ name: { fr: "CHU fictif" } }));
      await new Promise<void>((resolve, reject) => {
        const open = indexedDB.open("linkr-sd-attachments", 1);
        open.onupgradeneeded = () => open.result.createObjectStore("files", { keyPath: "id" });
        open.onsuccess = () => {
          const tx = open.result.transaction("files", "readwrite");
          for (const id of [protocolFile.id, tableFile.id]) tx.objectStore("files").put({ id, data: new Blob(["abc"]) });
          tx.oncomplete = () => {
            open.result.close();
            resolve();
          };
          tx.onerror = () => reject(tx.error);
        };
        open.onerror = () => reject(open.error);
      });
    },
    { protocolFile: ATTACHMENT("att-protocol", "notes.txt"), tableFile: ATTACHMENT("att-table", "grille.txt") },
  );
  expect(await storedFiles(page)).toEqual(["att-protocol", "att-table"]);

  // Every kind is listed, this Study Designer apart from the profile.
  for (const scope of ["Protocoles", "Personnes et organisations", "Coûts de référence", "Profil", "Ce Study Designer", "Préférences"]) await expect(page.getByRole("checkbox", { name: scope, exact: true })).toBeChecked();
  await expect(page.getByText("L'annuaire des personnes et des organisations.")).toBeVisible();
  await expect(page.getByText("Son nom, sa description, son README et sa licence (page Résumé), et son organisation (Paramètres).")).toBeVisible();

  // Protocols: the protocol and its file go; the cost table's file stays.
  await reset(page, "Protocoles");
  expect(await storedFiles(page)).toEqual(["att-table"]);
  await openApp(page);
  await expect(page.getByRole("button", { name: "ESSAI", exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "IMPACT", exact: true })).toBeVisible();

  // The profile: this Study Designer's name and organisation are kept.
  await reset(page, "Profil");
  let keys = await storedKeys(page);
  expect(keys).not.toContain("linkr-sd-profile");
  expect(keys).toEqual(expect.arrayContaining(["linkr-sd-instance", "linkr-sd-organization", "linkr-sd-cost-references"]));

  // This Study Designer: its Summary and its organisation go, the cost tables stay.
  await page.goto("/summary");
  await waitForIsland(page, "SummaryApp");
  await expect(page.getByRole("heading", { name: "Recherche fictive", level: 1 })).toBeVisible();
  await reset(page, "Ce Study Designer");
  keys = await storedKeys(page);
  expect(keys).not.toContain("linkr-sd-instance");
  expect(keys).not.toContain("linkr-sd-organization");
  expect(keys).toContain("linkr-sd-cost-references");
  await page.goto("/summary");
  await waitForIsland(page, "SummaryApp");
  await expect(page.getByRole("heading", { name: "Study Designer", level: 1 })).toBeVisible();

  // The cost references: the table and its file go, the demo grid comes back.
  await reset(page, "Coûts de référence");
  expect(await storedFiles(page)).toEqual([]);
  await page.goto("/cost-references");
  await waitForIsland(page, "CostReferencesApp");
  await expect(page.getByText("Grille de coûts de démonstration").first()).toBeVisible();
  await expect(page.getByText("Grille fictive")).toHaveCount(0);
});
