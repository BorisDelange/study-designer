import JSZip from "jszip";
import { parquetWriteBuffer } from "hyparquet-writer";
import { expect, openApp, test, waitForIsland } from "./fixtures";
import type { Page } from "@playwright/test";

/** Every journey here is network-free: dictionaries and ATHENA downloads come from files. */

async function openVocabularies(page: Page, path = "/vocabularies") {
  await page.goto(path);
  await waitForIsland(page, "VocabulariesApp");
}

function conceptSetFile(id: number, name: string, nameFr: string, version = "1.0.0", category = ["Vital signs", "Signes vitaux"], reviewStatus = "approved") {
  return JSON.stringify({
    id,
    name,
    version,
    expression: {
      items: [{ concept: { conceptId: 3027018, conceptName: "Heart rate", domainId: "Measurement", vocabularyId: "LOINC", conceptCode: "8867-4" }, includeDescendants: true }],
    },
    metadata: {
      uniqueId: `uid-${id}`,
      reviewStatus,
      translations: {
        en: { name, category: category[0], subcategory: "Cardiovascular" },
        fr: { name: nameFr, category: category[1], subcategory: "Cardiovasculaire" },
      },
    },
  });
}

async function dictionaryZip(): Promise<Buffer> {
  const zip = new JSZip();
  zip.file("my-dictionary-main/config.json", JSON.stringify({ title: "Test dictionary" }));
  zip.file("my-dictionary-main/concept_sets/1.json", conceptSetFile(1, "Heart rate", "Fréquence cardiaque"));
  zip.file("my-dictionary-main/concept_sets/2.json", conceptSetFile(2, "Respiratory rate", "Fréquence respiratoire"));
  // Enough sets for the table to have two pages.
  for (let i = 3; i <= 30; i++) {
    // The last one is deprecated: the protocol's picker hides it until asked.
    zip.file(`my-dictionary-main/concept_sets/${i}.json`, conceptSetFile(i, `Lab test ${i}`, `Analyse ${i}`, "1.0.0", ["Laboratory", "Biologie"], i === 30 ? "deprecated" : "approved"));
  }
  zip.file("my-dictionary-main/README.md", "not read");
  return zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
}

async function athenaZip(): Promise<Buffer> {
  const zip = new JSZip();
  zip.file(
    "VOCABULARY.csv",
    [
      "vocabulary_id\tvocabulary_name\tvocabulary_reference\tvocabulary_version\tvocabulary_concept_id",
      "None\tOMOP Standardized Vocabularies\tOMOP generated\tv5.0 27-FEB-26\t44819096",
      "LOINC\tLogical Observation Identifiers Names and Codes (Regenstrief Institute)\thttp://loinc.org\tLOINC 2.80\t44819102",
      // Listed by VOCABULARY.csv, as ATHENA lists every vocabulary, but not in this CONCEPT file.
      "SNOMED\tSystematic Nomenclature of Medicine - Clinical Terms (IHTSDO)\thttp://www.snomed.org/\t2025-09-01 SNOMED CT International Edition\t44819097",
    ].join("\n"),
  );
  zip.file(
    "CONCEPT.csv",
    [
      "concept_id\tconcept_name\tdomain_id\tvocabulary_id\tconcept_class_id\tstandard_concept\tconcept_code\tvalid_start_date\tvalid_end_date\tinvalid_reason",
      "3027018\tHeart rate\tMeasurement\tLOINC\tClinical Observation\tS\t8867-4\t19700101\t20991231\t",
      "3024171\tRespiratory rate\tMeasurement\tLOINC\tClinical Observation\tS\t9279-1\t19700101\t20991231\t",
    ].join("\r\n"),
  );
  return zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
}

test("vocabularies page: landing, sections and tabs in the URL", async ({ page }) => {
  await openVocabularies(page);
  await expect(page.getByRole("heading", { name: "Vocabulaires", level: 1 })).toBeVisible();

  await page.getByRole("link", { name: /Vocabulaires OHDSI/ }).click();
  await expect(page).toHaveURL(/\?section=ohdsi$/);
  await expect(page.getByRole("heading", { name: "Vocabulaires OHDSI" })).toBeVisible();
  await expect(page.getByText("Aucun vocabulaire")).toBeVisible();
  await page.getByRole("tab", { name: "Gérer les vocabulaires" }).click();
  await expect(page).toHaveURL(/section=ohdsi&tab=manage/);
  await expect(page.getByRole("button", { name: "Importer depuis ATHENA" })).toBeVisible();

  await page.reload();
  await waitForIsland(page, "VocabulariesApp");
  await expect(page.getByRole("tab", { name: "Gérer les vocabulaires" })).toHaveAttribute("aria-selected", "true");

  await page.getByRole("main").getByRole("link", { name: "Vocabulaires", exact: true }).click();
  await page.getByRole("link", { name: /Dictionnaires de données/ }).click();
  await expect(page.getByText("Aucun jeu de concepts")).toBeVisible();
  await page.getByRole("button", { name: "Gérer les dictionnaires" }).click();
  await expect(page).toHaveURL(/section=dictionaries&tab=manage/);
  // INDICATE is offered, not fetched: nothing is read until the user installs it.
  await expect(page.getByText("INDICATE Data Dictionary")).toBeVisible();

  await page.goBack();
  await expect(page.getByRole("heading", { name: "Vocabulaires", level: 1 })).toBeVisible();
});

test("vocabularies page in English", async ({ page }) => {
  await openVocabularies(page, "/en/vocabularies");
  await expect(page.getByRole("heading", { name: "Vocabularies", level: 1 })).toBeVisible();
  await expect(page.getByRole("link", { name: /Data dictionaries/ })).toBeVisible();
});

test("a data dictionary from a ZIP: preview, add, browse, pick in a protocol, delete", async ({ page }) => {
  await openVocabularies(page, "/vocabularies?section=dictionaries&tab=manage");
  await page.getByRole("button", { name: "Ajouter un dictionnaire" }).click();
  const dialog = page.getByRole("dialog", { name: "Ajouter un dictionnaire" });
  await dialog.getByRole("tab", { name: "Fichier ZIP" }).click();
  const chooser = page.waitForEvent("filechooser");
  await dialog.getByRole("button", { name: "Choisir un fichier ZIP" }).click();
  await (await chooser).setFiles({ name: "my-dictionary-main.zip", mimeType: "application/zip", buffer: await dictionaryZip() });

  await expect(dialog.getByText("30 ajouté(s)")).toBeVisible();
  await expect(dialog.getByLabel("Nom")).toHaveValue("Test dictionary");
  await dialog.getByRole("button", { name: "Ajouter", exact: true }).click();
  await expect(page.getByTestId("dictionary-row")).toContainText("Test dictionary");
  await expect(page.getByTestId("dictionary-row")).toContainText("30 jeux de concepts");

  // A dictionary's card opens the list on its sets: Linkr's table, 25 rows a page, sort, a
  // filter per column, columns shown or hidden.
  await page.getByTestId("dictionary-row").click();
  await expect(page.getByRole("tab", { name: "Jeux de concepts" })).toHaveAttribute("aria-selected", "true");
  // Category, subcategory, dictionary and status are dropdowns of their values.
  await expect(page.getByRole("button", { name: "Filtrer Dictionnaire" })).toHaveText("Test dictionary");
  await expect(page.getByTestId("concept-set-source").first()).toHaveText("Test dictionary");
  const count = page.getByTestId("data-table-count");
  await expect(count).toHaveText("30 / 30 résultats");
  const rows = page.locator("[data-slot=data-table] tbody tr");
  await expect(rows).toHaveCount(25);
  await page.getByRole("button", { name: "Page suivante" }).click();
  await expect(rows).toHaveCount(5);
  await expect(page.getByRole("textbox", { name: "Page" })).toHaveValue("2");
  await page.getByRole("button", { name: "Filtrer Catégorie" }).click();
  await page.getByRole("textbox", { name: "Rechercher… Filtrer Catégorie" }).fill("signes");
  await page.getByRole("option", { name: "Signes vitaux" }).getByRole("checkbox").click();
  await page.keyboard.press("Escape");
  await expect(count).toHaveText("2 / 30 résultats");
  await expect(rows).toHaveCount(2);
  await expect(page.getByTestId("data-table-pagination")).toHaveCount(0);
  await page.getByRole("columnheader", { name: "Nom" }).getByRole("button").click();
  await page.getByRole("columnheader", { name: "Nom" }).getByRole("button").click();
  await expect(rows.first()).toContainText("Fréquence respiratoire");
  await page.getByTestId("column-visibility").click();
  await page.getByRole("menuitemcheckbox", { name: "Version" }).click();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("columnheader", { name: "Version" })).toHaveCount(0);
  // No search box: the Name column's filter finds a set.
  await expect(page.getByPlaceholder("Rechercher un jeu de concepts…")).toHaveCount(0);
  await page.getByRole("columnheader", { name: "Filtrer Catégorie" }).getByRole("button", { name: "Aucun" }).click();
  await page.getByLabel("Filtrer Nom").fill("respir");
  await expect(count).toHaveText("1 / 30 résultats");
  await page.getByRole("button", { name: "Fréquence respiratoire" }).click();
  const detail = page.getByRole("dialog", { name: "Fréquence respiratoire" });
  await detail.getByRole("tab", { name: /Concepts/ }).click();
  await expect(detail.getByText("8867-4")).toBeVisible();
  await page.keyboard.press("Escape");

  // The protocol's concept set picker lists the installed dictionary.
  await openApp(page);
  await page.getByRole("button", { name: "IMPACT", exact: true }).click();
  await page.getByRole("button", { name: /Jeux de concepts/ }).first().click();
  await page.getByRole("button", { name: "Importer depuis un dictionnaire" }).click();
  await page.getByRole("button", { name: /Test dictionary/ }).click();
  // The dictionary's set, with its status (the protocol's own "Fréquence cardiaque" is listed too).
  await expect(page.getByRole("row", { name: /Fréquence cardiaque Approuvé/ })).toBeVisible();
  // A status column and filter; deprecated sets are hidden until their status is ticked.
  await expect(page.getByText("Analyse 29", { exact: true })).toBeVisible();
  await expect(page.getByText("Analyse 30", { exact: true })).toHaveCount(0);
  await page.getByRole("dialog").getByRole("button", { name: "Filtrer Statut" }).click();
  await page.getByRole("checkbox", { name: "Déprécié" }).check();
  await expect(page.getByText("Analyse 30", { exact: true })).toBeVisible();

  // Added to the protocol, the set keeps its dictionary's name.
  await page.getByRole("row", { name: /Analyse 29/ }).getByRole("button", { name: "Ajouter" }).click();
  // The click outside closed the status filter (a popover, a dialog of its own); Escape closes the picker.
  await expect(page.getByRole("dialog")).toHaveCount(1);
  // Several at once: each row has its checkbox, without a mode to turn on first.
  await page.getByRole("dialog").getByRole("checkbox", { name: /Analyse 28$/ }).check();
  await page.getByRole("button", { name: "Ajouter la sélection (1)" }).click();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByRole("row", { name: /Analyse 29/ }).getByTestId("concept-set-source")).toHaveText("Test dictionary");
  await expect(page.getByRole("row", { name: /Analyse 28/ })).toBeVisible();

  await openVocabularies(page, "/vocabularies?section=dictionaries&tab=manage");
  await page.getByTestId("dictionary-row").getByRole("button", { name: "Actions" }).click();
  await page.getByRole("menuitem", { name: "Supprimer le dictionnaire" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Supprimer" }).click();
  await expect(page.getByTestId("dictionary-row")).toHaveCount(0);
});

/** The same tables in Parquet, as DuckDB or Linkr write them: upper-case names, 64-bit ids. */
function athenaParquet(): { concept: Buffer; vocabulary: Buffer } {
  const strings = (name: string, data: (string | null)[]) => ({ name, data, type: "STRING" as const });
  return {
    vocabulary: Buffer.from(parquetWriteBuffer({ columnData: [strings("VOCABULARY_ID", ["None", "LOINC"]), strings("VOCABULARY_NAME", ["OMOP Standardized Vocabularies", "LOINC"]), strings("VOCABULARY_VERSION", ["v5.0 27-FEB-26", "LOINC 2.80"])] })),
    concept: Buffer.from(
      parquetWriteBuffer({
        columnData: [
          { name: "CONCEPT_ID", data: [3027018n, 3024171n], type: "INT64" },
          strings("CONCEPT_NAME", ["Heart rate", "Respiratory rate"]),
          strings("DOMAIN_ID", ["Measurement", "Measurement"]),
          strings("VOCABULARY_ID", ["LOINC", "LOINC"]),
          strings("CONCEPT_CLASS_ID", ["Clinical Observation", "Clinical Observation"]),
          strings("STANDARD_CONCEPT", ["S", "S"]),
          strings("CONCEPT_CODE", ["8867-4", "9279-1"]),
          strings("INVALID_REASON", [null, null]),
        ],
      }),
    ),
  };
}

test("an ATHENA vocabulary in Parquet: its CONCEPT and VOCABULARY files picked, imported, searched", async ({ page }) => {
  await openVocabularies(page, "/vocabularies?section=ohdsi&tab=manage");
  await page.getByRole("button", { name: "Importer depuis ATHENA" }).click();
  const dialog = page.getByRole("dialog", { name: "Importer des vocabulaires" });
  const chooser = page.waitForEvent("filechooser");
  await dialog.getByRole("button", { name: "Choisir les fichiers" }).click();
  const { concept, vocabulary } = athenaParquet();
  await (await chooser).setFiles([
    { name: "CONCEPT.parquet", mimeType: "application/octet-stream", buffer: concept },
    { name: "VOCABULARY.parquet", mimeType: "application/octet-stream", buffer: vocabulary },
  ]);
  await expect(dialog.getByText("Version ATHENA : v5.0 27-FEB-26")).toBeVisible();
  await dialog.getByRole("button", { name: "Importer", exact: true }).click();
  await expect(dialog).toHaveCount(0);
  const row = page.getByRole("row", { name: /LOINC/ });
  await expect(row).toContainText("LOINC 2.80");
  await page.getByRole("tab", { name: "Concepts" }).click();
  // Linkr's columns, in its order: the vocabulary first.
  const headers = page.locator("thead tr").first().getByRole("columnheader");
  await expect(headers.first()).toHaveText("Vocabulaire");
  await expect(headers.nth(2)).toHaveText(/Nom/);
  const codeFilter = page.getByRole("textbox", { name: "Filtrer Code" });
  await codeFilter.fill("9279-1");
  await codeFilter.press("Enter");
  await expect(page.getByRole("cell", { name: "Respiratory rate" })).toBeVisible();
  await expect(page.getByTestId("concept-row").first().getByRole("cell").first()).toHaveText("LOINC");
});

test("an ATHENA download: import, search a concept, remove", async ({ page }) => {
  await openVocabularies(page, "/vocabularies?section=ohdsi&tab=manage");
  await page.getByRole("button", { name: "Importer depuis ATHENA" }).click();
  const dialog = page.getByRole("dialog", { name: "Importer des vocabulaires" });
  const chooser = page.waitForEvent("filechooser");
  await dialog.getByRole("button", { name: "Choisir les fichiers" }).click();
  await (await chooser).setFiles({ name: "vocabulary_download_v5.zip", mimeType: "application/zip", buffer: await athenaZip() });

  await expect(dialog.getByText("Version ATHENA : v5.0 27-FEB-26")).toBeVisible();
  await expect(dialog.getByRole("checkbox", { name: "Importer LOINC" })).toBeChecked();
  // A vocabulary the download does not hold cannot be ticked.
  await expect(dialog.getByRole("checkbox", { name: "Importer SNOMED" })).not.toBeChecked();
  await expect(dialog.getByRole("checkbox", { name: "Importer SNOMED" })).toBeDisabled();
  await expect(dialog.getByRole("row", { name: /SNOMED/ })).toContainText("Pas dans ce téléchargement");
  await dialog.getByRole("button", { name: "Importer", exact: true }).click();
  await expect(dialog).toHaveCount(0);
  const row = page.getByRole("row", { name: /LOINC/ });
  await expect(row).toContainText("LOINC 2.80");
  await expect(row).toContainText("2");
  await expect(page.getByRole("row", { name: /SNOMED/ })).toHaveCount(0);

  // The concepts' table searches in its columns, as Linkr's: the name on Enter, the code too, the vocabulary from a dropdown.
  await page.getByRole("tab", { name: "Concepts" }).click();
  await expect(page.getByPlaceholder("Rechercher par nom, code ou identifiant…")).toHaveCount(0);
  const nameFilter = page.getByRole("textbox", { name: "Filtrer Nom du concept" });
  await nameFilter.fill("heart");
  await nameFilter.press("Enter");
  await expect(page.getByRole("cell", { name: "Heart rate" })).toBeVisible();
  await expect(page.getByRole("cell", { name: "Respiratory rate" })).toHaveCount(0);
  await nameFilter.fill("");
  await nameFilter.press("Enter");
  const codeFilter = page.getByRole("textbox", { name: "Filtrer Code" });
  await codeFilter.fill("9279-1");
  await codeFilter.press("Enter");
  await expect(page.getByRole("cell", { name: "Respiratory rate" })).toBeVisible();
  await expect(page.getByTestId("concept-row")).toHaveCount(1);

  // A protocol's concept set adds a concept found in the imported vocabularies.
  await openApp(page);
  await page.getByRole("button", { name: "IMPACT", exact: true }).click();
  await page.locator("aside").first().getByRole("button", { name: "Jeux de concepts" }).click();
  await page.getByRole("row", { name: /Fréquence cardiaque/ }).click();
  await page.getByRole("button", { name: "Ajouter un concept" }).click();
  const add = page.getByRole("dialog", { name: "Ajouter un concept" });
  await add.getByRole("textbox", { name: "Filtrer Nom du concept" }).fill("rate");
  await add.getByRole("textbox", { name: "Filtrer Nom du concept" }).press("Enter");
  await expect(add).toBeVisible();
  // Heart rate is in the set already: shown, not offered.
  await expect(add.getByRole("row", { name: /3027018/ })).toContainText("Déjà dans le jeu");
  await expect(add.getByRole("button", { name: "Heart rate" })).toHaveCount(0);
  await expect(add.getByRole("button", { name: "Ajouter", exact: true })).toBeDisabled();
  await add.getByRole("button", { name: "Respiratory rate" }).click();
  await expect(add.getByTestId("picked-concept")).toContainText("Respiratory rate");
  await add.getByLabel("Inclure les descendants").check();
  await add.getByRole("button", { name: "Ajouter", exact: true }).click();
  await expect(add).toBeHidden();
  const added = page.getByRole("row", { name: /3024171/ });
  await expect(added).toContainText("Respiratory rate");
  await expect(added).toContainText("LOINC");
  await expect(added).toContainText("9279-1");
  await expect(added.getByRole("img", { name: "Inclure les descendants" })).toBeVisible();

  await openVocabularies(page, "/vocabularies?section=ohdsi&tab=manage");
  await page.getByRole("button", { name: "Supprimer le vocabulaire" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Supprimer" }).click();
  await expect(page.getByText("Aucun vocabulaire")).toBeVisible();
});
