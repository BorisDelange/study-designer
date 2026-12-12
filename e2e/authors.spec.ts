import { readFileSync } from "node:fs";
import type { Page } from "@playwright/test";
import { createProtocol, expect, openApp, test, waitForIsland } from "./fixtures";

async function openAuthors(page: Page): Promise<void> {
  await page.goto("/people");
  await waitForIsland(page, "AuthorLibraryApp");
}

async function openProtocolAuthors(page: Page): Promise<void> {
  await openApp(page);
  await page.getByRole("button", { name: "IMPACT", exact: true }).click();
  await page.locator("aside").first().getByRole("button", { name: "Informations générales" }).click();
  await page.getByRole("tab", { name: /Auteurs/ }).click();
}

const authorCards = (page: Page) => page.getByTestId("author-card");
const authorCard = (page: Page, text: string) => authorCards(page).filter({ hasText: text });
const libraryCard = (page: Page, name: string) => page.getByRole("button", { name, exact: true });

/** Adds a blank author (it opens unfolded) and fills its fields. */
async function addAuthor(page: Page, fields: { first: string; last: string; role?: string; institution?: string; email?: string }) {
  await page.getByRole("button", { name: "Ajouter un auteur" }).click();
  const card = authorCards(page).last();
  await card.getByLabel("Prénom").fill(fields.first);
  await card.getByLabel("Nom", { exact: true }).fill(fields.last);
  if (fields.role) await card.getByLabel("Rôle").fill(fields.role);
  // The other fields are in the card's tabs.
  if (fields.institution) {
    // A new author starts with one affiliation line.
    await card.getByRole("tab", { name: "Affiliations" }).click();
    await card.getByRole("textbox", { name: "Affiliation 1", exact: true }).fill(fields.institution);
  }
  if (fields.email) {
    await card.getByRole("tab", { name: "Coordonnées" }).click();
    await card.getByLabel("Email").fill(fields.email);
  }
  await card.getByRole("tab", { name: "Identité" }).click();
}

async function newLibraryAuthor(page: Page, first: string, last: string, institution = "") {
  await page.getByRole("button", { name: "Nouvelle personne" }).click();
  const dialog = page.getByRole("dialog", { name: "Nouvelle personne" });
  await dialog.getByLabel("Prénom").fill(first);
  await dialog.getByLabel("Nom", { exact: true }).fill(last);
  if (institution) {
    await dialog.getByRole("tab", { name: "Affiliations" }).click();
    await dialog.getByRole("textbox", { name: "Affiliation 1", exact: true }).fill(institution);
  }
  await dialog.getByRole("button", { name: "Créer" }).click();
  await expect(dialog).toHaveCount(0);
}

test("protocol authors: add at the top, fold and unfold, search, delete after asking", async ({ page }) => {
  await openProtocolAuthors(page);
  await addAuthor(page, { first: "Camille", last: "Martin", role: "Investigatrice principale" });
  await addAuthor(page, { first: "Jean", last: "Dupont", institution: "CHU de Rennes" });
  await expect(page.getByLabel("Prénom")).toHaveCount(2);

  await page.getByRole("button", { name: "Tout replier" }).click();
  await expect(page.getByLabel("Prénom")).toHaveCount(0);
  // Folded, a card still shows who it is and their role.
  await expect(authorCard(page, "Camille Martin")).toContainText("Investigatrice principale");

  await page.getByRole("button", { name: "Tout déplier" }).click();
  await expect(page.getByLabel("Prénom")).toHaveCount(2);
  await page.getByRole("button", { name: "Replier : Camille Martin" }).click();
  await expect(page.getByRole("button", { name: "Déplier : Camille Martin" })).toHaveAttribute("aria-expanded", "false");
  await expect(page.getByLabel("Prénom")).toHaveCount(1);

  const search = page.getByPlaceholder("Rechercher (nom, affiliation, e-mail, rôle)…");
  await search.fill("rennes");
  await expect(authorCards(page)).toHaveCount(1);
  await expect(authorCard(page, "Jean Dupont")).toBeVisible();
  await search.fill("investigatrice");
  await expect(authorCards(page)).toHaveCount(1);
  await expect(authorCard(page, "Camille Martin")).toBeVisible();
  await search.fill("personne");
  await expect(page.getByText("Aucune personne ne correspond à votre recherche")).toBeVisible();
  await search.fill("");
  await expect(authorCards(page)).toHaveCount(2);

  await authorCard(page, "Jean Dupont").getByRole("button", { name: "Supprimer" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Supprimer" }).click();
  await expect(authorCards(page)).toHaveCount(1);
});

test("author directory: save from a protocol, add to another protocol, update it back", async ({ page }) => {
  await openProtocolAuthors(page);
  await addAuthor(page, { first: "Camille", last: "Martin", role: "Méthodologiste", email: "camille.martin@chu-rennes.fr" });
  await authorCard(page, "Camille Martin").getByRole("button", { name: "Enregistrer dans l'annuaire" }).click();
  await expect(authorCard(page, "Camille Martin").getByTestId("author-in-library")).toBeVisible();

  await openAuthors(page);
  await expect(page.getByRole("heading", { name: "Personnes et organisations", level: 1 })).toBeVisible();
  await expect(libraryCard(page, "Camille Martin")).toContainText("camille.martin@chu-rennes.fr");
  await newLibraryAuthor(page, "Ada", "Lovelace", "Inserm");
  await expect(page.getByTestId("library-author-card")).toHaveCount(2);

  // Another protocol: both come from the directory in one go, without their role.
  await openApp(page);
  await createProtocol(page);
  // A protocol opens on its Summary.
  await page.locator("aside").first().getByRole("button", { name: "Informations générales" }).click();
  await page.getByRole("tab", { name: /Auteurs/ }).click();
  await page.getByRole("button", { name: "Ajouter depuis l'annuaire" }).click();
  const picker = page.getByRole("dialog", { name: "Ajouter depuis l'annuaire" });
  await picker.getByPlaceholder("Rechercher une personne…").fill("inserm");
  await picker.getByRole("checkbox", { name: "Ada Lovelace" }).click();
  await picker.getByPlaceholder("Rechercher une personne…").fill("");
  await picker.getByRole("checkbox", { name: "Camille Martin" }).click();
  await picker.getByRole("button", { name: "Ajouter (2)" }).click();
  await expect(authorCards(page)).toHaveCount(2);
  await expect(authorCard(page, "Camille Martin")).not.toContainText("Méthodologiste");

  // Already listed: offered no more.
  await page.getByRole("button", { name: "Ajouter depuis l'annuaire" }).click();
  await expect(picker.getByRole("checkbox", { name: "Ada Lovelace" })).toBeDisabled();
  await page.keyboard.press("Escape");

  // A change in the protocol can be carried back to the directory.
  const ada = authorCard(page, "Ada Lovelace");
  await ada.getByRole("button", { name: "Déplier : Ada Lovelace" }).click();
  await ada.getByRole("tab", { name: "Affiliations" }).click();
  await ada.getByRole("button", { name: "Ajouter une affiliation" }).click();
  await ada.getByRole("textbox", { name: "Affiliation 1", exact: true }).fill("Inserm U1099");
  await ada.getByRole("button", { name: "Mettre à jour l'annuaire" }).click();
  await expect(ada.getByTestId("author-in-library")).toBeVisible();

  await openAuthors(page);
  await expect(libraryCard(page, "Ada Lovelace")).toContainText("Inserm U1099");
  await expect(page.getByTestId("library-author-card")).toHaveCount(2);
});

test("author directory: edit, delete after asking, export all and import back with conflicts", async ({ page }) => {
  await openAuthors(page);
  await expect(page.getByText("Aucune personne dans l'annuaire")).toBeVisible();
  await newLibraryAuthor(page, "Ada", "Lovelace");
  await newLibraryAuthor(page, "Marie", "Curie", "Institut du radium");

  await libraryCard(page, "Marie Curie").click();
  const edit = page.getByRole("dialog", { name: "Modifier la personne" });
  await edit.getByRole("tab", { name: "Coordonnées" }).click();
  await edit.getByLabel("Email").fill("marie.curie@radium.fr");
  await edit.getByRole("button", { name: "Enregistrer" }).click();
  await expect(libraryCard(page, "Marie Curie")).toContainText("marie.curie@radium.fr");

  await page.getByPlaceholder("Rechercher une personne…").fill("radium");
  await expect(page.getByTestId("library-author-card")).toHaveCount(1);
  await page.getByPlaceholder("Rechercher une personne…").fill("");

  const pending = page.waitForEvent("download");
  await page.getByRole("button", { name: "Tout exporter" }).click();
  const download = await pending;
  expect(download.suggestedFilename()).toMatch(/^study-designer-people-\d{4}-\d{2}-\d{2}\.json$/);
  const bytes = readFileSync((await download.path())!);

  await libraryCard(page, "Ada Lovelace").getByRole("button", { name: "Actions" }).click();
  await page.getByRole("menuitem", { name: "Supprimer" }).click();
  await expect(page.getByRole("alertdialog")).toContainText("Ada Lovelace");
  await page.getByRole("alertdialog").getByRole("button", { name: "Supprimer" }).click();
  await expect(page.getByTestId("library-author-card")).toHaveCount(1);

  // A file that is not a directory is refused.
  let chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Importer" }).click();
  await (await chooser).setFiles({ name: "notes.json", mimeType: "application/json", buffer: Buffer.from('{"version":2,"projects":[]}') });
  await expect(page.getByRole("dialog", { name: "Une erreur est survenue" })).toBeVisible();
  await page.keyboard.press("Escape");

  // The deleted author comes back; the one still here is asked about.
  chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Importer" }).click();
  await (await chooser).setFiles({ name: download.suggestedFilename(), mimeType: "application/json", buffer: bytes });
  const conflict = page.getByRole("alertdialog", { name: "Cette personne est déjà présente" });
  await expect(conflict).toContainText("Marie Curie");
  await conflict.getByRole("button", { name: "Garder les deux" }).click();
  await expect(conflict).toHaveCount(0);
  await expect(page.getByTestId("library-author-card")).toHaveCount(3);
  await expect(libraryCard(page, "Ada Lovelace")).toBeVisible();

  // Kept in this browser.
  await openAuthors(page);
  await expect(page.getByTestId("library-author-card")).toHaveCount(3);
});

test("pages read from the browser's storage do not flash an empty state before their content", async ({ browser, page }) => {
  // The server render, shown until the page's script runs, cannot know what is stored:
  // it must not say the list is empty.
  const serverOnly = await browser.newPage({ javaScriptEnabled: false });
  for (const [path, empty] of [
    ["/people", "Aucune personne dans l'annuaire"],
    ["/data-models", "Aucun modèle de données enregistré"],
  ]) {
    await serverOnly.goto(path);
    await expect(serverOnly.getByText(empty), path).toHaveCount(0);
  }
  await serverOnly.close();
  // Once read, an empty store still says so.
  await page.goto("/people");
  await expect(page.getByText("Aucune personne dans l'annuaire")).toBeVisible();
  await page.goto("/data-models");
  await expect(page.getByText("Aucun modèle de données enregistré")).toBeVisible();
});

test("the directory is the People page; the Authors page's addresses lead to it", async ({ page }) => {
  await page.goto("/authors");
  await expect(page).toHaveURL(/\/people\/?$/);
  await expect(page.getByRole("heading", { name: "Personnes et organisations", level: 1 })).toBeVisible();
  await expect(page.locator("aside").first().getByRole("link", { name: "Personnes" })).toHaveAttribute("aria-current", "page");
  await page.goto("/en/authors");
  await expect(page).toHaveURL(/\/en\/people\/?$/);
  await expect(page.getByRole("heading", { name: "People & organizations", level: 1 })).toBeVisible();
});

test("a person: tabs for identity, affiliations, contact, identifiers and notes; texts in each language edited in the page's language", async ({ page }) => {
  await openAuthors(page);
  await page.getByRole("button", { name: "Nouvelle personne" }).click();
  const dialog = page.getByRole("dialog", { name: "Nouvelle personne" });
  await expect(dialog.getByRole("tab")).toHaveText(["Identité", "Affiliations", "Coordonnées", "Identifiants", "Notes"]);
  // No language switch in the form: the page's language is the one written.
  await expect(dialog.getByRole("group", { name: "Langue des libellés" })).toHaveCount(0);
  await dialog.getByLabel("Titre").fill("Dr");
  await dialog.getByLabel("Prénom").fill("Camille");
  await dialog.getByLabel("Nom", { exact: true }).fill("Martin");

  // "Other": a field beside the list.
  await expect(dialog.getByLabel("Profession (précisez)")).toHaveCount(0);
  await dialog.getByLabel("Profession", { exact: true }).selectOption({ label: "Autre" });
  await dialog.getByLabel("Profession (précisez)").fill("Sage-femme");

  // Affiliations: one line each, added and removed.
  await dialog.getByRole("tab", { name: "Affiliations" }).click();
  await dialog.getByRole("textbox", { name: "Affiliation 1", exact: true }).fill("Maternité, CHU de Rennes, Rennes, France");
  await dialog.getByRole("button", { name: "Ajouter une affiliation" }).click();
  await dialog.getByRole("textbox", { name: "Affiliation 2", exact: true }).fill("À retirer");
  await dialog.getByRole("button", { name: "Ajouter une affiliation" }).click();
  await dialog.getByRole("textbox", { name: "Affiliation 3", exact: true }).fill("Inserm U1099, Rennes, France");
  // A written line asks first; the question names it.
  await dialog.getByRole("button", { name: "Retirer l'affiliation 2" }).click();
  const confirm = page.getByRole("alertdialog");
  await expect(confirm).toContainText("À retirer");
  await confirm.getByRole("button", { name: "Supprimer" }).click();
  await expect(dialog.getByRole("textbox", { name: "Affiliation 2", exact: true })).toHaveValue("Inserm U1099, Rennes, France");
  // An empty line goes without asking.
  await dialog.getByRole("button", { name: "Ajouter une affiliation" }).click();
  await dialog.getByRole("button", { name: "Retirer l'affiliation 3" }).click();
  await expect(dialog.getByRole("textbox", { name: "Affiliation 3", exact: true })).toHaveCount(0);
  await dialog.getByRole("tab", { name: "Coordonnées" }).click();
  await dialog.getByLabel("Téléphone").fill("+33 2 99 00 00 00");
  await dialog.getByRole("tab", { name: "Identifiants" }).click();
  await expect(dialog.getByLabel("RPPS")).toHaveCount(0);
  await dialog.getByLabel("ORCID").fill("0000-0002-1825-0097");
  await dialog.getByRole("tab", { name: "Notes" }).click();
  await dialog.getByRole("textbox", { name: "Notes" }).fill("Disponible le mardi");
  await dialog.getByRole("button", { name: "Créer" }).click();

  const card = libraryCard(page, "Camille Martin");
  await expect(card).toContainText("Sage-femme");
  await expect(card).toContainText("Maternité, CHU de Rennes, Rennes, France; Inserm U1099, Rennes, France");
  await expect(card).toContainText("+33 2 99 00 00 00");
  // Kept: the notes come back in the dialog.
  await card.click();
  const edit = page.getByRole("dialog", { name: "Modifier la personne" });
  await edit.getByRole("tab", { name: "Notes" }).click();
  await expect(edit.getByRole("textbox", { name: "Notes" })).toHaveValue("Disponible le mardi");
  await page.keyboard.press("Escape");

  // In English, the same fields hold the English texts: empty, the French one as a hint.
  await page.goto("/en/people");
  await waitForIsland(page, "AuthorLibraryApp");
  await libraryCard(page, "Camille Martin").click();
  const en = page.getByRole("dialog", { name: "Edit person" });
  await expect(en.getByLabel("Profession (specify)")).toHaveValue("");
  await expect(en.getByLabel("Profession (specify)")).toHaveAttribute("placeholder", "Sage-femme");
  await en.getByLabel("Profession (specify)").fill("Midwife");
  await en.getByRole("tab", { name: "Affiliations" }).click();
  await expect(en.getByRole("textbox", { name: "Affiliation 1", exact: true })).toHaveValue("");
  await expect(en.getByRole("textbox", { name: "Affiliation 1", exact: true })).toHaveAttribute("placeholder", "Maternité, CHU de Rennes, Rennes, France");
  await en.getByRole("textbox", { name: "Affiliation 1", exact: true }).fill("Maternity unit, Rennes University Hospital, Rennes, France");
  await en.getByRole("button", { name: "Save" }).click();
  await expect(libraryCard(page, "Camille Martin")).toContainText("Midwife");
  await expect(libraryCard(page, "Camille Martin")).toContainText("Maternity unit, Rennes University Hospital");

  // The French page still reads the French texts.
  await openAuthors(page);
  await expect(libraryCard(page, "Camille Martin")).toContainText("Sage-femme");
  await expect(libraryCard(page, "Camille Martin")).toContainText("Maternité, CHU de Rennes");
});

test("organisations: a tab of their own, created in a dialog, linked to people (whose affiliations stay free text), exported with them, deleted after asking", async ({ page }) => {
  await openAuthors(page);
  await page.getByRole("tab", { name: /Organisations/ }).click();
  await expect(page).toHaveURL(/\?tab=organizations$/);
  await expect(page.getByText("Aucune organisation", { exact: true })).toBeVisible();

  // Linkr's fields: a name in each language, a type, a city, an identifier.
  await page.getByRole("button", { name: "Nouvelle organisation" }).click();
  let dialog = page.getByRole("dialog", { name: "Nouvelle organisation" });
  await expect(dialog.getByRole("button", { name: "Créer" })).toBeDisabled();
  await dialog.getByLabel("Nom").fill("CHU de Rennes");
  await dialog.getByRole("combobox", { name: "Type" }).selectOption({ label: "Établissement de santé" });
  await dialog.getByLabel("Ville").fill("Rennes");
  await dialog.getByLabel("Identifiant").fill("FINESS 350005179");
  await dialog.getByRole("button", { name: "Créer" }).click();
  const chu = libraryCard(page, "CHU de Rennes");
  await expect(chu).toContainText("Établissement de santé");
  await expect(chu).toContainText("Rennes");
  await expect(chu).toContainText("0 personne");

  // A person, linked to it from the Affiliations tab; the affiliation line stays as typed.
  await page.getByRole("tab", { name: /Personnes/ }).click();
  await page.getByRole("button", { name: "Nouvelle personne" }).click();
  dialog = page.getByRole("dialog", { name: "Nouvelle personne" });
  await dialog.getByLabel("Prénom").fill("Ada");
  await dialog.getByLabel("Nom", { exact: true }).fill("Lovelace");
  await dialog.getByRole("tab", { name: "Affiliations" }).click();
  await dialog.getByRole("textbox", { name: "Affiliation 1", exact: true }).fill("Médecine intensive - réanimation, CHU de Rennes");
  await dialog.getByRole("button", { name: "Lier une organisation" }).click();
  await page.getByRole("menuitem", { name: "CHU de Rennes" }).click();
  await expect(dialog.getByRole("list", { name: "Organisations" })).toContainText("CHU de Rennes");
  await dialog.getByRole("button", { name: "Créer" }).click();
  const ada = libraryCard(page, "Ada Lovelace");
  await expect(ada.getByTestId("person-organizations")).toHaveText("CHU de Rennes");
  await expect(ada).toContainText("Médecine intensive - réanimation, CHU de Rennes");

  // Exported together.
  const pending = page.waitForEvent("download");
  await page.getByRole("button", { name: "Tout exporter" }).click();
  const file = JSON.parse(readFileSync((await (await pending).path())!, "utf8"));
  expect(file.organizations.map((o: { name: { fr: string } }) => o.name.fr)).toEqual(["CHU de Rennes"]);
  expect(file.authors[0].organizations).toEqual([file.organizations[0].lineageId]);

  // Deleting the organisation says who is unlinked; the affiliation stays.
  await page.getByRole("tab", { name: /Organisations/ }).click();
  await expect(chu).toContainText("1 personne");
  await chu.getByRole("button", { name: "Actions" }).click();
  await page.getByRole("menuitem", { name: "Supprimer" }).click();
  await expect(page.getByRole("alertdialog")).toContainText("La personne qui y est rattachée n'y sera plus liée");
  await page.getByRole("alertdialog").getByRole("button", { name: "Supprimer" }).click();
  await expect(page.getByTestId("organization-card")).toHaveCount(0);
  await page.getByRole("tab", { name: /Personnes/ }).click();
  await expect(ada.getByTestId("person-organizations")).toHaveCount(0);
  await expect(ada).toContainText("Médecine intensive - réanimation, CHU de Rennes");
});
