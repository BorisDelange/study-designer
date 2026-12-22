import { readFileSync } from "node:fs";
import type { Page } from "@playwright/test";
import JSZip from "jszip";
import { expect, gitRepo, openApp, test, waitForIsland, pickTemplate } from "./fixtures";

async function openTemplates(page: Page): Promise<void> {
  await page.goto("/templates");
  await waitForIsland(page, "ProtocolTemplatesApp");
}

/** Clicks what triggers a download and returns the downloaded file's name and bytes. */
async function download(page: Page, trigger: () => Promise<void>): Promise<{ name: string; bytes: Buffer }> {
  const pending = page.waitForEvent("download");
  await trigger();
  const file = await pending;
  return { name: file.suggestedFilename(), bytes: readFileSync((await file.path())!) };
}

const card = (page: Page, name: string) => page.getByRole("button", { name, exact: true });

async function cardMenu(page: Page, name: string, item: string) {
  await card(page, name).getByRole("button", { name: "Actions" }).click();
  await page.getByRole("menuitem", { name: item }).click();
}

/** A new template from the default one, open on its Summary. */
async function newTemplate(page: Page, name: string) {
  await page.getByRole("button", { name: "Nouveau template" }).click();
  const dialog = page.getByRole("dialog", { name: "Nouveau template" });
  await dialog.getByLabel("Nom").fill(name);
  await dialog.getByRole("button", { name: "Créer" }).click();
  await expect(page.getByRole("heading", { name, level: 2 })).toBeVisible();
}

const outline = (page: Page) => page.getByRole("navigation", { name: "Structure du template" });
const settings = (page: Page) => page.getByRole("complementary", { name: "Réglages" });

/** A page of fields added from the outline's *+* menu, named in its dialog, at the end of the first group. */
async function addFieldsPage(page: Page, name: string) {
  await outline(page).getByRole("button", { name: "Ajouter une page ou un groupe" }).click();
  await page.getByRole("menuitem", { name: "Nouvelle page…" }).click();
  const dialog = page.getByRole("dialog", { name: "Nouvelle page" });
  await dialog.getByLabel("Nom de la page").fill(name);
  await dialog.getByRole("button", { name: "Créer" }).click();
  await expect(outline(page).getByRole("button", { name, exact: true })).toBeVisible();
}

/** The template's version, set by hand as Linkr's: the header's chip, *Modifier*, Metadata, a bump, *Enregistrer*. */
async function bump(page: Page, button: RegExp) {
  await page.getByRole("banner").getByRole("button", { name: /^Actions du template/ }).click();
  await page.getByRole("menuitem", { name: "Modifier" }).click();
  const dialog = page.getByRole("dialog", { name: "Modifier le template" });
  await dialog.getByRole("tab", { name: "Métadonnées" }).click();
  await dialog.getByRole("button", { name: button }).click();
  await dialog.getByRole("button", { name: "Enregistrer" }).click();
  await expect(dialog).toBeHidden();
}

test("templates: the default one installed, edited from its card, changed then reset; a new one designed in place, published, exported and imported back", async ({ page }) => {
  await openTemplates(page);
  await expect(page.getByRole("heading", { name: "Templates de protocole" })).toBeVisible();
  // Installed by default, not built in: no badge saying so, nor that it was changed. Its menu
  // edits it (no Open: a click on the card opens it).
  await expect(card(page, "Template par défaut")).not.toContainText("Intégré");
  await card(page, "Template par défaut").getByRole("button", { name: "Actions" }).click();
  await expect(page.getByRole("menuitem", { name: "Ouvrir" })).toHaveCount(0);
  await page.getByRole("menuitem", { name: "Modifier" }).click();
  const meta = page.getByRole("dialog", { name: "Modifier le template" });
  await expect(meta.getByLabel("Nom")).toHaveValue("Template par défaut");
  await page.keyboard.press("Escape");
  await expect(meta).toBeHidden();

  // The default template is edited as any other: its pages are fields and the app's blocks.
  await card(page, "Template par défaut").click();
  await outline(page).getByRole("button", { name: "Informations générales", exact: true }).click();
  // An app's block is previewed as a protocol shows it, with the example study, read only.
  const identity = page.getByTestId("block-preview").first();
  await expect(identity).toContainText("IMPACT");
  await expect(identity).toContainText("Bloc de l'app · aperçu");
  await identity.click();
  await expect(settings(page).getByRole("heading", { name: "Bloc" })).toBeVisible();
  // A page of the app's texts: its fields are tied to the protocol's data, their type fixed.
  await outline(page).getByRole("button", { name: "Objectifs", exact: true }).click();
  await page.getByRole("textbox", { name: "Objectif principal" }).click();
  await expect(settings(page)).toContainText("Champ de l'app");
  await expect(settings(page).getByLabel("Type", { exact: true })).toBeDisabled();
  await settings(page).getByLabel("Libellé", { exact: true }).fill("Question principale");
  await expect(page.getByRole("textbox", { name: "Question principale" })).toBeVisible();
  await page.getByRole("button", { name: "Retour aux templates" }).first().click();
  // Changed, it comes back to the version installed after asking.
  await expect(card(page, "Template par défaut")).not.toContainText("Modifié");
  await cardMenu(page, "Template par défaut", "Réinitialiser");
  await page.getByRole("alertdialog").getByRole("button", { name: "Réinitialiser" }).click();
  await card(page, "Template par défaut").click();
  await outline(page).getByRole("button", { name: "Objectifs", exact: true }).click();
  await expect(page.getByRole("textbox", { name: "Objectif principal" })).toBeVisible();
  await page.getByRole("button", { name: "Retour aux templates" }).first().click();

  await newTemplate(page, "Appel régional");
  await expect(page).toHaveURL(/\/templates\?t=/);

  // Its sidebar is the protocols': a page of fields is added, renamed and filled.
  await addFieldsPage(page, "Dossier de financement");
  await expect(page.getByRole("heading", { name: "Dossier de financement", level: 2 })).toBeVisible();
  // The settings at the right wait for an element of the page to be clicked.
  await expect(settings(page)).toContainText("Cliquez sur un élément de la page");

  // A right click on a page opens its menu: edited in its dialog.
  await outline(page).getByRole("button", { name: "Dossier de financement", exact: true }).click({ button: "right" });
  await page.getByRole("menuitem", { name: "Modifier" }).click();
  const edit = page.getByRole("dialog", { name: "Modifier la page" });
  await edit.getByLabel("Aide de la page").fill("Le dossier demandé par l'appel.");
  await edit.getByRole("button", { name: "Enregistrer" }).click();

  // A group, in its dialog; empty, it is deleted from its menu, after the question.
  await outline(page).getByRole("button", { name: "Ajouter une page ou un groupe" }).click();
  await page.getByRole("menuitem", { name: "Nouveau groupe…" }).click();
  const groupDialog = page.getByRole("dialog", { name: "Nouveau groupe" });
  await groupDialog.getByLabel("Nom du groupe").fill("Annexes");
  await groupDialog.getByRole("button", { name: "Créer" }).click();
  await outline(page).getByText("Annexes", { exact: true }).click({ button: "right" });
  await page.getByRole("menuitem", { name: "Supprimer" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Supprimer" }).click();
  await expect(outline(page).getByText("Annexes")).toHaveCount(0);
  // A field is set up in its dialog: its kind, a preview to try, its settings, before it is added.
  await page.getByRole("button", { name: "Ajouter un champ" }).click();
  let addDialog = page.getByRole("dialog", { name: "Ajouter un champ" });
  await addDialog.getByRole("button", { name: /^Texte court/ }).click();
  await addDialog.getByLabel("Libellé", { exact: true }).fill("Titre court");
  await addDialog.getByLabel("Caractères max.").fill("20");
  await addDialog.getByRole("region", { name: "Aperçu" }).getByRole("textbox", { name: "Titre court" }).fill("ABC");
  await expect(addDialog.getByText("3 / 20 caractères")).toBeVisible();
  await addDialog.getByRole("button", { name: "Ajouter", exact: true }).click();
  // Added, it is selected: its settings at the right.
  await expect(settings(page).getByLabel("Libellé", { exact: true })).toHaveValue("Titre court");
  await page.getByRole("button", { name: "Ajouter un champ" }).click();
  addDialog = page.getByRole("dialog", { name: "Ajouter un champ" });
  await addDialog.getByRole("button", { name: /^Choix unique/ }).click();
  await addDialog.getByLabel("Libellé", { exact: true }).fill("Appel");
  await addDialog.getByRole("button", { name: "Ajouter", exact: true }).click();
  // In the preview, the field selected is not outlined: the page shows as a protocol will.
  const selectedField = page.locator("[data-testid=template-field][data-selected]");
  await expect(selectedField).toHaveCount(1);
  await page.getByRole("button", { name: "Aperçu", exact: true }).click();
  await expect(selectedField).toHaveCount(0);
  await page.getByRole("button", { name: "Conception", exact: true }).click();
  await expect(selectedField).toHaveCount(1);
  // The preview is the protocol's: the counter shows under the text.
  await page.getByRole("textbox", { name: "Titre court" }).fill("ESSAI");
  await expect(page.getByText("5 / 20 caractères")).toBeVisible();
  await expect(page.getByRole("combobox", { name: "Appel" }).locator("option", { hasText: "Choix 1" })).toHaveCount(1);

  // The check: names not written in English yet.
  await page.getByRole("button", { name: /à revoir/ }).click();
  await expect(page.getByText(/pas encore écrit en anglais/).first()).toBeVisible();
  await page.keyboard.press("Escape");

  // No versions tab: the version is a number set by hand, 1.0.0 to start with.
  await outline(page).getByRole("button", { name: "Résumé" }).click();
  await expect(page.getByRole("tab", { name: "Versions" })).toHaveCount(0);
  await expect(page.locator("main").getByText("v1.0.0", { exact: true }).first()).toBeVisible();
  await page.getByRole("button", { name: "Retour aux templates" }).first().click();
  await expect(card(page, "Appel régional")).toContainText("v1.0.0");

  // Exported, deleted, imported back.
  const zip = await download(page, () => cardMenu(page, "Appel régional", "Exporter (ZIP)"));
  expect(zip.name).toBe("study-designer-template-appel-regional.zip");
  const entity = JSON.parse(await (await JSZip.loadAsync(zip.bytes)).file("entity.json")!.async("string"));
  expect(entity).toMatchObject({ type: "protocol-template", version: "1.0.0" });
  await cardMenu(page, "Appel régional", "Supprimer");
  await page.getByRole("alertdialog").getByRole("button", { name: "Supprimer" }).click();
  await expect(card(page, "Appel régional")).toHaveCount(0);
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Importer" }).click();
  await page.getByRole("button", { name: /^Déposez un fichier ici/ }).click();
  await (await chooser).setFiles({ name: zip.name, mimeType: "application/zip", buffer: zip.bytes });
  await expect(card(page, "Appel régional")).toBeVisible();
});

test("a protocol takes a template: its pages, its Word and HTML exports, then its newer version", async ({ page }) => {
  await openTemplates(page);
  await newTemplate(page, "CHU");
  await addFieldsPage(page, "Budget");
  // A text field with a default value: a new protocol starts with it.
  await page.getByRole("button", { name: "Ajouter un champ" }).click();
  const add = page.getByRole("dialog", { name: "Ajouter un champ" });
  await add.getByRole("button", { name: /^Texte court/ }).click();
  await add.getByLabel("Libellé", { exact: true }).fill("Organisme");
  await add.getByLabel("Valeur par défaut").fill("CHU de Rennes");
  await add.getByRole("button", { name: "Ajouter", exact: true }).click();
  // In the settings, its two tabs; the default value opens large.
  await expect(settings(page).getByRole("tab", { name: "Avancé" })).toBeVisible();
  // Its export tag, made from its label; one of the app's is refused.
  const tag = settings(page).getByLabel("Balise d'export");
  await expect(tag).toHaveValue("organisme");
  await tag.fill("acronym");
  await expect(settings(page).getByText("Cette balise est celle d'un élément de l'app.")).toBeVisible();
  await tag.fill("organisme");
  await settings(page).getByRole("button", { name: "Agrandir" }).click();
  const large = page.getByRole("dialog", { name: /^Valeur par défaut/ });
  await large.getByRole("textbox", { name: "Valeur par défaut" }).fill("CHU de Rennes, direction de la recherche");
  await large.getByRole("button", { name: "Enregistrer" }).click();
  await expect(settings(page).getByLabel("Valeur par défaut")).toHaveValue("CHU de Rennes, direction de la recherche");

  // Exports: the starter Word document and an HTML document.
  await outline(page).getByRole("button", { name: "Résumé" }).click();
  await page.getByRole("tab", { name: "Exports" }).click();
  // Exports before the Readme; the placeholders in a dialog, from the button beside Add an export.
  await expect(page.getByRole("tab")).toHaveText(["Vue d'ensemble", "Exports", "Readme", "Licence"]);
  await page.getByRole("button", { name: "Balises disponibles" }).click();
  const placeholders = page.getByRole("dialog", { name: "Balises disponibles" });
  await expect(placeholders.getByTestId("placeholder-guide")).toContainText("[[acronym]]");
  await placeholders.getByRole("button", { name: "Fermer" }).first().click();
  await expect(placeholders).toBeHidden();
  // Add an export: its name, description and format in a dialog.
  await page.getByRole("button", { name: "Ajouter un export" }).click();
  const addExport = page.getByRole("dialog", { name: "Ajouter un export" });
  await expect(addExport.getByRole("radio")).toHaveText([/^HTML/, /^PDF/, /^Word/, /^Markdown/, /^Mon document Word/]);
  await addExport.getByRole("radio", { name: /^Word/ }).click();
  await addExport.getByLabel("Nom de l'export").fill("Dossier CHU");
  await addExport.getByRole("button", { name: "Créer" }).click();
  // The exports are cards, each opened by a click: a Word one shows the placeholders it uses,
  // the app's Word document's sections among them.
  const exportsList = page.getByTestId("template-export");
  await exportsList.filter({ hasText: "Dossier CHU" }).click();
  const wordExport = page.getByRole("dialog", { name: "Dossier CHU" });
  await expect(wordExport).toContainText(/Balises utilisées \(\d+\)/);
  await expect(wordExport).toContainText("[[report.criteria]]");
  // Its preview: the file filled with the example study.
  const wordPreview = await download(page, () => wordExport.getByRole("button", { name: "Télécharger un aperçu" }).click());
  expect(await (await JSZip.loadAsync(wordPreview.bytes)).file("word/document.xml")!.async("string")).toContain("IMPACT");
  await page.keyboard.press("Escape");
  // Its name and description are edited in the same dialog, from its menu.
  await page.getByRole("button", { name: "Actions sur l'export Dossier CHU" }).click();
  await page.getByRole("menuitem", { name: "Modifier", exact: true }).click();
  const editExport = page.getByRole("dialog", { name: "Modifier l'export" });
  await expect(editExport.getByLabel("Nom de l'export")).toHaveValue("Dossier CHU");
  await editExport.getByLabel("Description").fill("Pour le comité");
  await editExport.getByRole("button", { name: "Enregistrer" }).click();
  await expect(exportsList.filter({ hasText: "Dossier CHU" })).toContainText("Pour le comité");
  // The app's documents of before are exports as any other, editable: the Markdown one opens in
  // its editor, the app's Markdown laid out with its placeholders.
  await expect(page.getByRole("button", { name: "Personnaliser" })).toHaveCount(0);
  await exportsList.filter({ hasText: /^Markdown/ }).click();
  const mdEditor = page.getByRole("region", { name: /^Édition de l'export/ });
  await expect(mdEditor.getByTestId("export-preview")).toContainText("Sommaire");
  await mdEditor.getByRole("button", { name: "Retour aux exports" }).click();
  await expect(mdEditor).toBeHidden();
  await page.getByRole("button", { name: "Ajouter un export" }).click();
  await addExport.getByRole("button", { name: "Créer" }).click();
  // Its editor, over the page as Linkr's plugin editor: its files, the code, the preview with the example study.
  const editor = page.getByRole("region", { name: /^Édition de l'export/ });
  await expect(editor.getByRole("button", { name: "style.css" })).toBeVisible();
  await expect(editor.frameLocator("iframe").getByText("IMPACT").first()).toBeVisible();
  // Laid out as the app's report: its cover, its contents, its sections.
  await expect(editor.frameLocator("iframe").locator(".cover nav.toc li").first()).toBeVisible();
  // Linkr's eyes: the editor hidden, the preview takes the place; a link of its contents stays in it.
  await editor.getByRole("button", { name: "Afficher ou masquer l'éditeur" }).click();
  await expect(editor.getByRole("tab", { name: "index.html" })).toHaveAttribute("aria-selected", "false");
  await editor.frameLocator("iframe").locator(".cover nav.toc a").first().click();
  await expect(editor.frameLocator("iframe").locator(".cover nav.toc").first()).toBeAttached();
  await expect(editor.frameLocator("iframe").locator("aside")).toHaveCount(0);
  await editor.getByRole("tab", { name: "index.html" }).click();
  await expect(editor.getByRole("tab", { name: "index.html" })).toHaveAttribute("aria-selected", "true");
  // The preview, downloaded as it is.
  const preview = await download(page, () => editor.getByRole("button", { name: "Télécharger l'aperçu" }).click());
  expect(preview.bytes.toString()).toContain("IMPACT");
  // A placeholder inserted, then saved.
  await editor.getByRole("tab", { name: "Balises" }).click();
  await editor.getByRole("button", { name: /^\[\[start_date\]\]/ }).click();
  await expect(editor.getByText("Modifications non enregistrées")).toBeVisible();
  await editor.getByRole("button", { name: "Enregistrer" }).click();
  await expect(editor.getByText("Modifications non enregistrées")).toHaveCount(0);
  await editor.getByRole("button", { name: "Retour aux exports" }).click();
  await expect(editor).toBeHidden();

  // A new protocol on that template.
  await openApp(page);
  await page.getByRole("button", { name: "Nouveau protocole" }).click();
  const dialog = page.getByRole("dialog", { name: "Nouveau protocole" });
  await dialog.getByLabel("Sigle").fill("CHUTEST");
  await pickTemplate(page, dialog, "CHU");
  await dialog.getByRole("button", { name: "Créer" }).click();
  const nav = page.locator("aside").first();
  await expect(nav.getByRole("button", { name: "Budget" })).toBeVisible();
  await expect(page.getByText("CHU · v1.0.0")).toBeVisible();
  await nav.getByRole("button", { name: "Budget" }).click();
  await expect(page.getByRole("textbox", { name: "Organisme" })).toHaveValue("CHU de Rennes, direction de la recherche");

  // Its exports: the template's HTML document, and its Word one.
  await nav.getByRole("button", { name: "Sauvegarde et export" }).click();
  // Laid out as the report, it asks the report's options first.
  await page.getByRole("button", { name: /^Document HTML \(HTML\)/ }).click();
  const html = await download(page, () => page.getByRole("dialog", { name: "Exporter le rapport HTML" }).getByRole("button", { name: "Exporter" }).click());
  expect(html.name).toBe("chutest.html");
  expect(html.bytes.toString()).toContain("CHUTEST");
  // The field's tag, written in the export made from the template's pages.
  expect(html.bytes.toString()).toContain("CHU de Rennes, direction de la recherche");
  await page.getByRole("button", { name: /^Word depuis un template/ }).click();
  const word = page.getByRole("dialog", { name: "Export depuis un template" });
  await expect(word.getByText("Template du protocole : CHU")).toBeVisible();
  const filled = await download(page, () => word.getByRole("button", { name: "Exporter" }).click());
  const body = await (await JSZip.loadAsync(filled.bytes)).file("word/document.xml")!.async("string");
  expect(body).toContain("CHUTEST");

  // Version 1.1.0 of the template, with one page more: the protocol is offered it.
  await openTemplates(page);
  await card(page, "CHU").click();
  await addFieldsPage(page, "Éthique");
  await bump(page, /^Mineur/);
  await openApp(page);
  await page.getByRole("button", { name: "CHUTEST", exact: true }).click();
  await page.getByRole("button", { name: "v1.1.0 disponible" }).click();
  const change = page.getByRole("dialog", { name: "Changer de template" });
  await expect(change).toContainText("Pages ajoutées : Éthique");
  await change.getByRole("button", { name: "Changer" }).click();
  await expect(page.locator("aside").first().getByRole("button", { name: "Éthique" })).toBeVisible();
  await expect(page.getByText("CHU · v1.1.0")).toBeVisible();
});

test("the template used by default: marked from its card, chosen first for a new protocol; the picker searches and filters", async ({ page }) => {
  await openTemplates(page);
  await newTemplate(page, "Rennes");
  await openTemplates(page);
  await cardMenu(page, "Rennes", "Utiliser par défaut");
  await expect(card(page, "Rennes").getByText("Par défaut", { exact: true })).toBeVisible();
  // Its badges, set in its edit dialog's Metadata, are what its card shows (not its documents).
  await cardMenu(page, "Rennes", "Modifier");
  const edit = page.getByRole("dialog", { name: "Modifier le template" });
  await edit.getByRole("tab", { name: "Métadonnées" }).click();
  await edit.getByLabel("Badges").fill("CHU de Rennes");
  await edit.getByRole("button", { name: "Ajouter", exact: true }).click();
  await edit.getByRole("button", { name: "Enregistrer" }).click();
  await expect(card(page, "Rennes").getByTestId("badge-strip")).toContainText("CHU de Rennes");
  await expect(card(page, "Rennes")).not.toContainText("Word");
  // The page's filters: the badges the templates carry.
  const all = await page.getByTestId("template-card").count();
  await page.getByRole("button", { name: "Filtres" }).click();
  await page.getByRole("menuitemcheckbox", { name: "CHU de Rennes" }).click();
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("template-card")).toHaveCount(1);
  await expect(card(page, "Rennes")).toBeVisible();
  await page.getByRole("button", { name: "Filtres" }).click();
  await page.getByRole("menuitemcheckbox", { name: "CHU de Rennes" }).click();
  await page.keyboard.press("Escape");

  await openApp(page);
  await page.getByRole("button", { name: "Nouveau protocole" }).click();
  const dialog = page.getByRole("dialog", { name: "Nouveau protocole" });
  await dialog.getByLabel("Sigle").fill("DEFAUT");
  const chosen = dialog.getByRole("group", { name: "Template" }).getByTestId("template-card");
  await expect(chosen).toHaveAccessibleName("Rennes");
  // The picker: every template as a card, the one chosen pressed, the search narrowing them.
  await chosen.click();
  const picker = page.getByRole("dialog", { name: "Choisir un template" });
  await expect(picker.getByTestId("template-card")).toHaveCount(all);
  await expect(picker.getByRole("button", { name: "Rennes", exact: true })).toHaveAttribute("aria-pressed", "true");
  await picker.getByPlaceholder("Rechercher un template…").fill("introuvable");
  await expect(picker.getByTestId("template-card")).toHaveCount(0);
  await picker.getByPlaceholder("Rechercher un template…").fill("");
  await picker.getByRole("button", { name: "Template par défaut", exact: true }).click();
  await expect(picker).toBeHidden();
  await expect(chosen).toHaveAccessibleName("Template par défaut");
  await pickTemplate(page, dialog, "Rennes");
  await dialog.getByRole("button", { name: "Créer" }).click();
  await expect(page.getByText("Rennes · v1.0.0")).toBeVisible();
});

test("an export offered on the protocol's answer: its condition set in its dialog, the other documents behind a toggle", async ({ page }) => {
  await openTemplates(page);
  await newTemplate(page, "Centres");
  // A page with a choice field, written into the stored template as an imported one would bring it.
  await openTemplates(page);
  await page.evaluate(() => {
    const key = "linkr-sd-protocol-templates";
    const library = JSON.parse(localStorage.getItem(key)!);
    const entry = library.templates.find((e: { template: { name: { fr?: string } } }) => e.template.name.fr === "Centres");
    const t = entry.template;
    t.sections.push({
      kind: "fields",
      id: "centres-page",
      group: t.groups[0].id,
      label: { fr: "Centres", en: "Centres" },
      fields: [{ id: "centres", type: "choice", display: "chips", tag: "centres", label: { fr: "Centres et services", en: "Centres" }, options: [{ id: "mono", label: { fr: "Monocentrique", en: "Single" } }, { id: "multi", label: { fr: "Multicentrique", en: "Multi" } }] }],
    });
    localStorage.setItem(key, JSON.stringify(library));
  });
  await page.reload();
  await waitForIsland(page, "ProtocolTemplatesApp");
  await card(page, "Centres").click();
  await outline(page).getByRole("button", { name: "Résumé" }).click();
  await page.getByRole("tab", { name: "Exports" }).click();
  // The Markdown document, offered to a multicentre protocol only.
  await page.getByRole("button", { name: "Actions sur l'export Markdown" }).click();
  await page.getByRole("menuitem", { name: "Modifier", exact: true }).click();
  const editExport = page.getByRole("dialog", { name: "Modifier l'export" });
  await editExport.getByRole("combobox", { name: "Proposé" }).click();
  await page.getByRole("option", { name: "Selon « Centres et services »" }).click();
  await editExport.getByRole("checkbox", { name: "Multicentrique" }).check();
  await editExport.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByTestId("template-export").filter({ hasText: "Markdown" })).toContainText("si Centres et services : Multicentrique");

  await openApp(page);
  await page.getByRole("button", { name: "Nouveau protocole" }).click();
  const dialog = page.getByRole("dialog", { name: "Nouveau protocole" });
  await dialog.getByLabel("Sigle").fill("CENTRES");
  await pickTemplate(page, dialog, "Centres");
  await dialog.getByRole("button", { name: "Créer" }).click();
  const nav = page.locator("aside").first();
  const markdown = page.getByRole("button", { name: "Markdown", exact: true });
  // Not answered yet: every document is offered.
  await nav.getByRole("button", { name: "Sauvegarde et export" }).click();
  await expect(markdown).toBeVisible();
  // A single-centre protocol: the multicentre document behind the toggle.
  await nav.getByRole("button", { name: "Centres", exact: true }).click();
  await page.getByRole("group", { name: "Centres et services" }).getByRole("button", { name: "Monocentrique" }).click();
  await nav.getByRole("button", { name: "Sauvegarde et export" }).click();
  await expect(markdown).toHaveCount(0);
  await expect(page.getByText("1 autre(s) document(s) du template ne correspondent pas aux réponses du protocole.")).toBeVisible();
  await page.getByRole("button", { name: "Les afficher" }).click();
  await expect(markdown).toBeVisible();
  // Multicentre: offered.
  await nav.getByRole("button", { name: "Centres", exact: true }).click();
  await page.getByRole("group", { name: "Centres et services" }).getByRole("button", { name: "Multicentrique" }).click();
  await nav.getByRole("button", { name: "Sauvegarde et export" }).click();
  await expect(markdown).toBeVisible();
  await expect(page.getByRole("button", { name: "Les afficher" })).toHaveCount(0);
});

test("the Word templates of before move into a template of their own", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(
    () =>
      new Promise<void>((resolve, reject) => {
        const req = indexedDB.open("linkr-sd-templates", 1);
        req.onupgradeneeded = () => req.result.createObjectStore("templates", { keyPath: "id" });
        req.onsuccess = () => {
          const tx = req.result.transaction("templates", "readwrite");
          const now = new Date().toISOString();
          tx.objectStore("templates").put({ id: "w1", lineageId: "l1", name: "CPP Ouest", description: "", fileName: "cpp.docx", size: 3, createdAt: now, updatedAt: now, data: new Uint8Array([1, 2, 3]).buffer });
          tx.oncomplete = () => {
            req.result.close();
            resolve();
          };
          tx.onerror = () => reject(tx.error);
        };
        req.onerror = () => reject(req.error);
      }),
  );
  await openTemplates(page);
  await expect(card(page, "Template par défaut (mes exports)")).toBeVisible();
  await card(page, "Template par défaut (mes exports)").click();
  await page.getByRole("tab", { name: "Exports" }).click();
  await expect(page.getByTestId("template-export").filter({ hasText: "CPP Ouest" })).toBeVisible();
});

test("importing a template: from its git repository, or from the catalog, nothing fetched until asked", async ({ page }) => {
  const requests: string[] = [];
  const shared = (lineageId: string, name: string) => {
    const template = {
      id: lineageId,
      lineageId,
      version: "1.0.0",
      name: { fr: name, en: name },
      description: {},
      groups: [{ id: "study", label: { fr: "Étude", en: "Study" }, hue: "blue" }],
      sections: [
        { kind: "builtin", id: "general-info", group: "study" },
        { kind: "builtin", id: "export", group: "study" },
      ],
    };
    return JSON.stringify({ template, versions: [{ version: "1.0.0", publishedAt: "", template }] });
  };
  await page.route("https://framagit.org/**", async (route) => {
    const url = decodeURIComponent(route.request().url());
    requests.push(url);
    if (url.includes("linkr-catalog/repository/files/catalog.json")) {
      return route.fulfill({
        json: { schemaVersion: 1, entries: [{ id: "shared", type: "protocol-template", git: { url: "https://framagit.org/org/shared", branch: "main" }, name: { fr: "Template partagé" }, description: { fr: "Pour tous" }, lineageId: "lin-shared", version: "1.0.0" }] },
      });
    }
    const sharedRepo = gitRepo(url, "org/shared", { "template.json": shared("lin-shared", "Template partagé") });
    if (sharedRepo) return route.fulfill(sharedRepo);
    // A repository holding several templates, one per folder, at a tag.
    const calls = url.includes("ref=v2") ? gitRepo(url, "org/calls", { "README.md": "Calls", "anr/template.json": shared("lin-anr", "Appel ANR"), "phrc/template.json": shared("lin-phrc", "Appel PHRC") }) : null;
    if (calls) return route.fulfill(calls);
    return route.fulfill({ status: 404, body: "" });
  });

  await openTemplates(page);
  await page.getByRole("button", { name: "Importer" }).click();
  const dialog = page.getByRole("dialog", { name: "Importer un template" });
  await expect(dialog.getByRole("tab")).toHaveText(["Fichier ZIP", "Depuis Git", "Depuis le catalogue"]);

  // From Git: a public repository, its tag and the folder holding the template.
  await dialog.getByRole("tab", { name: "Depuis Git" }).click();
  await dialog.getByLabel("Adresse du dépôt").fill("https://framagit.org/org/missing");
  await dialog.getByRole("button", { name: "Importer depuis Git" }).click();
  await expect(dialog.getByRole("alert")).toContainText("Dépôt, branche ou dossier introuvable");
  await dialog.getByLabel("Adresse du dépôt").fill("https://framagit.org/org/calls.git");
  await dialog.getByLabel("Branche ou tag").fill("v2");
  await dialog.getByLabel("Dossier").fill("phrc");
  await dialog.getByRole("button", { name: "Importer depuis Git" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(card(page, "Appel PHRC")).toBeVisible();
  await expect(card(page, "Appel ANR")).toHaveCount(0);

  // From the catalog.
  await page.getByRole("button", { name: "Importer" }).click();
  await dialog.getByRole("tab", { name: "Depuis le catalogue" }).click();
  await expect(dialog.getByText("Catalogue non chargé")).toBeVisible();
  expect(requests.some((u) => u.includes("linkr-catalog"))).toBe(false);
  await dialog.getByRole("button", { name: "Charger le catalogue" }).click();
  await dialog.getByRole("button", { name: "Installer" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(card(page, "Template partagé")).toContainText("v1.0.0");
  await page.getByRole("button", { name: "Importer" }).click();
  await dialog.getByRole("tab", { name: "Depuis le catalogue" }).click();
  await expect(dialog.getByText("Installé")).toBeVisible();
});

test("the default template: edited from its chip, its menu Edit and Reset only, reset after", async ({ page }) => {
  const requests: string[] = [];
  await page.route("https://framagit.org/**", (route) => {
    requests.push(route.request().url());
    return route.fulfill({ status: 404, body: "" });
  });

  await openTemplates(page);
  await card(page, "Template par défaut").click();
  // Its Overview: the README read at the left, the protocols that follow it at the right.
  await expect(page.getByRole("region", { name: "Readme" })).toContainText("Study Designer");
  await expect(page.getByRole("region", { name: "Protocoles qui le suivent" })).toBeVisible();
  // As Linkr's entities: the chip's menu edits; no duplicate, export or JSON there.
  await page.getByRole("banner").getByRole("button", { name: /^Actions du template/ }).click();
  await expect(page.getByRole("menuitem")).toHaveText(["Modifier"]);
  await page.keyboard.press("Escape");
  await bump(page, /^Mineur/);
  await expect(page.locator("main").getByText("v1.2.0", { exact: true }).first()).toBeVisible();

  await page.getByRole("button", { name: "Retour aux templates" }).first().click();
  await expect(card(page, "Template par défaut")).toContainText("v1.2.0");
  await cardMenu(page, "Template par défaut", "Réinitialiser");
  await page.getByRole("alertdialog").getByRole("button", { name: "Réinitialiser" }).click();
  await expect(card(page, "Template par défaut")).toContainText("v1.1.1");
  // Nothing was fetched.
  expect(requests).toEqual([]);
});

test("a template started empty; its groups: a page added from a group's +, a group dragged, deleted with its pages after saying so", async ({ page }) => {
  await openTemplates(page);
  await page.getByRole("button", { name: "Nouveau template" }).click();
  const dialog = page.getByRole("dialog", { name: "Nouveau template" });
  await dialog.getByLabel("Nom").fill("Vide");
  await dialog.getByLabel("Partir de").selectOption({ label: "Template vide" });
  await dialog.getByRole("button", { name: "Créer" }).click();
  await expect(page.getByRole("heading", { name: "Vide", level: 2 })).toBeVisible();
  // Only what every template needs: the study's identity and Backup & export.
  const pages = outline(page).getByRole("listitem");
  await expect(pages).toHaveCount(3); // the Summary, the identity's page, Backup & export
  await expect(outline(page).getByRole("button", { name: "Sauvegarde et export" })).toBeVisible();

  // A new group, then a page added to it from its own +.
  await outline(page).getByRole("button", { name: "Ajouter une page ou un groupe" }).click();
  await page.getByRole("menuitem", { name: "Nouveau groupe…" }).click();
  const groupDialog = page.getByRole("dialog", { name: "Nouveau groupe" });
  await groupDialog.getByLabel("Nom du groupe").fill("Budget");
  await groupDialog.getByRole("button", { name: "Créer" }).click();
  await outline(page).getByText("Budget", { exact: true }).hover();
  await outline(page).getByRole("button", { name: "Ajouter une page dans Budget" }).click();
  const pageDialog = page.getByRole("dialog", { name: "Nouvelle page" });
  await expect(pageDialog.getByLabel("Groupe")).toHaveValue(await pageDialog.getByLabel("Groupe").locator("option", { hasText: "Budget" }).getAttribute("value") ?? "");
  await pageDialog.getByLabel("Nom de la page").fill("Dépenses");
  await pageDialog.getByRole("button", { name: "Créer" }).click();
  const budget = outline(page).getByRole("group", { name: "Budget" });
  await expect(budget.getByRole("button", { name: "Dépenses", exact: true })).toBeVisible();

  // Dragged by its handle above the first group.
  const groups = outline(page).locator('[role="group"]');
  await expect(groups.last()).toHaveAttribute("aria-label", "Budget");
  const handle = budget.getByLabel("Déplacer le groupe Budget");
  await budget.getByText("Budget", { exact: true }).hover();
  const box = (await handle.boundingBox())!;
  const top = (await groups.first().boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2, box.y - 10, { steps: 5 });
  await page.mouse.move(box.x + box.width / 2, top.y + 4, { steps: 10 });
  await page.mouse.up();
  await expect(groups.first()).toHaveAttribute("aria-label", "Budget");

  // Deleted with its page, the dialog naming it.
  await budget.getByText("Budget", { exact: true }).click({ button: "right" });
  await page.getByRole("menuitem", { name: "Supprimer" }).click();
  const confirm = page.getByRole("alertdialog");
  await expect(confirm).toContainText("et la page qu'il contient : Dépenses");
  await confirm.getByRole("button", { name: "Supprimer" }).click();
  await expect(outline(page).getByRole("group", { name: "Budget" })).toHaveCount(0);
  await expect(outline(page).getByRole("button", { name: "Dépenses", exact: true })).toHaveCount(0);
});

test("a template's page designed: fields reordered by drag, a tab removed, a field's id renamed, its width and required mark in a protocol", async ({ page }) => {
  await openTemplates(page);
  await newTemplate(page, "Conception");
  await addFieldsPage(page, "Dossier");
  for (const label of ["Alpha", "Bêta"]) {
    await page.getByRole("button", { name: "Ajouter un champ" }).click();
    const add = page.getByRole("dialog", { name: "Ajouter un champ" });
    await add.getByRole("button", { name: /^Texte court/ }).click();
    await add.getByLabel("Libellé", { exact: true }).fill(label);
    await add.getByRole("button", { name: "Ajouter", exact: true }).click();
    await expect(add).toBeHidden();
  }
  const fields = page.getByTestId("template-field");
  await expect(fields).toHaveCount(2);
  await expect(fields.first()).toContainText("Alpha");

  // Bêta dragged by its handle above Alpha.
  const handle = page.getByLabel("Déplacer Bêta");
  await fields.last().hover();
  const from = (await handle.boundingBox())!;
  const to = (await fields.first().boundingBox())!;
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(from.x + from.width / 2, from.y - 10, { steps: 5 });
  await page.mouse.move(from.x + from.width / 2, to.y + 4, { steps: 10 });
  await page.mouse.up();
  await expect(fields.first()).toContainText("Bêta");
  await expect(fields.last()).toContainText("Alpha");
  // dnd-kit stops every click for 50 ms after a drop (the drag's own), which a person never makes.
  await page.waitForTimeout(100);

  // A tab added puts the fields in the first one; removed, after asking, they are the page's again.
  await page.getByRole("button", { name: "Ajouter un onglet" }).click();
  await expect(page.getByRole("tab", { name: "Nouvel onglet" })).toBeVisible();
  await expect(settings(page).getByLabel("Nom de l'onglet")).toHaveValue("Nouvel onglet");
  await settings(page).getByRole("button", { name: "Supprimer l'onglet" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Supprimer" }).click();
  await expect(page.getByRole("tab")).toHaveCount(0);
  await expect(fields).toHaveCount(2);

  // Alpha: half a line, required, its id renamed (one already taken is refused).
  await page.getByRole("textbox", { name: "Alpha" }).click();
  await settings(page).getByRole("tab", { name: "Avancé" }).click();
  await settings(page).getByLabel("Largeur").selectOption({ label: "1/2 ligne" });
  await settings(page).getByRole("checkbox", { name: "Obligatoire" }).check();
  const id = settings(page).getByLabel("Identifiant", { exact: true });
  await id.fill("beta");
  await expect(settings(page).getByText("Identifiant déjà pris, ou invalide")).toBeVisible();
  await expect(settings(page).getByRole("button", { name: "Appliquer" })).toBeDisabled();
  await id.fill("alpha-court");
  await settings(page).getByRole("button", { name: "Appliquer" }).click();
  await expect(settings(page).getByText("[[fields.alpha-court]]")).toBeVisible();
  await expect(settings(page).getByLabel("Identifiant", { exact: true })).toHaveValue("alpha-court");

  // A protocol on that template: the page says what is required, Alpha takes half the line.
  await openApp(page);
  await page.getByRole("button", { name: "Nouveau protocole" }).click();
  const dialog = page.getByRole("dialog", { name: "Nouveau protocole" });
  await dialog.getByLabel("Sigle").fill("CONCEPT");
  await pickTemplate(page, dialog, "Conception");
  await dialog.getByRole("button", { name: "Créer" }).click();
  await page.locator("aside").first().getByRole("button", { name: "Dossier" }).click();
  const edit = page.getByRole("banner").getByRole("button", { name: "Modifier", exact: true });
  if (await edit.isVisible()) await edit.click();
  await expect(page.getByRole("status").filter({ hasText: "0 / 1 champs obligatoires remplis" })).toBeVisible();
  const alpha = page.locator('[data-field="alpha-court"]');
  const beta = page.locator('[data-field="beta"]');
  const alphaWidth = (await alpha.boundingBox())!.width;
  const betaWidth = (await beta.boundingBox())!.width;
  expect(alphaWidth).toBeLessThan(betaWidth * 0.6);
  await page.getByRole("textbox", { name: "Alpha" }).fill("Rempli");
  await expect(page.getByRole("status").filter({ hasText: "1 / 1 champs obligatoires remplis" })).toBeVisible();
});
