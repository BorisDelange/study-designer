import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createProtocol, expect, openApp, test, waitForIsland } from "./fixtures";

const { version } = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf-8"));

test("opens on the dashboard with the example study", async ({ page }) => {
  await openApp(page);
  await expect(page.getByRole("heading", { name: "Mes protocoles" })).toBeVisible();
  await expect(page.getByRole("button", { name: "IMPACT", exact: true })).toBeVisible();
});

test("footer: version linked to its commit, deployment mode and the source code dialog", async ({ page }) => {
  await openApp(page);
  await waitForIsland(page, "StatusBar");
  const footer = page.getByRole("contentinfo");
  await expect(footer.getByTestId("app-version")).toHaveText(`v${version}`);
  await expect(footer.getByTestId("app-version-link")).toHaveAttribute("href", /\/-\/commit\/[0-9a-f]{7,}$/);
  await expect(footer.getByTestId("deployment-mode")).toHaveText("Client");
  await footer.getByRole("button", { name: "Code source" }).click();
  const dialog = page.getByRole("dialog", { name: "Code source" });
  await expect(dialog.getByRole("link", { name: /Framagit/ })).toHaveAttribute(
    "href",
    "https://framagit.org/interhop/linkr/study-designer",
  );
});

test("settings and about: at the bottom of the sidebar, badge categories, reset what is ticked", async ({ page }) => {
  await openApp(page);
  await waitForIsland(page, "HeaderActions");
  await createProtocol(page);
  await page.getByRole("button", { name: "Retour aux protocoles" }).first().click();
  await expect(page.getByRole("button", { name: "ESSAI", exact: true })).toBeVisible();

  // The user menu holds the profile only: no settings, reset or backup of every protocol.
  await page.getByRole("banner").getByRole("button", { name: "Menu utilisateur" }).click();
  await expect(page.getByRole("menuitem", { name: "Profil" })).toBeVisible();
  await expect(page.getByRole("menuitem", { name: "Paramètres" })).toHaveCount(0);
  await expect(page.getByRole("menuitem", { name: "Réinitialiser" })).toHaveCount(0);
  await expect(page.getByRole("menuitem", { name: "Sauvegarder tous les protocoles" })).toHaveCount(0);
  await page.keyboard.press("Escape");

  // About in the header, between Docs and the language; Settings at the bottom of the sidebar.
  const sidebar = page.locator("aside").first();
  await expect(sidebar.getByRole("link", { name: "À propos" })).toHaveCount(0);
  await page.getByRole("banner").getByRole("link", { name: "À propos" }).click();
  await expect(page.getByRole("banner").getByRole("link", { name: "À propos" })).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("heading", { name: "À propos", level: 1 })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Pourquoi cet outil ?" })).toBeVisible();
  await sidebar.getByRole("link", { name: "Paramètres" }).click();
  await waitForIsland(page, "SettingsApp");
  await expect(page.getByRole("heading", { name: "Paramètres", level: 1 })).toBeVisible();
  await expect(page.getByRole("tab", { name: "À propos" })).toHaveCount(0);

  // Badge categories, the first tab: added, renamed with nothing to rewrite, deleted after asking.
  await expect(page.getByRole("tab", { name: "Badges" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByText("Aucune catégorie pour l'instant")).toBeVisible();
  await page.getByLabel("Nom (français)").last().fill("Phase");
  await page.getByLabel("Nom (anglais)").last().fill("Phase");
  await page.getByRole("button", { name: "Ajouter", exact: true }).click();
  const phase = page.getByRole("listitem", { name: "Phase" });
  await expect(phase).toContainText("Aucun badge");
  await page.getByLabel("Nom (français)").last().fill("phase");
  await expect(page.getByText("Une catégorie porte déjà ce nom.")).toBeVisible();
  await page.getByLabel("Nom (français)").last().fill("");
  await phase.getByLabel("Nom (français)").fill("Stade");
  await phase.getByRole("button", { name: "Enregistrer le nom" }).click();
  const stade = page.getByRole("listitem", { name: "Stade" });
  await expect(stade).toBeVisible();
  await stade.getByRole("button", { name: "Supprimer la catégorie" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Supprimer" }).click();
  await expect(page.getByText("Aucune catégorie pour l'instant")).toBeVisible();

  // Every kind is ticked at first; protocols left out are kept.
  await page.getByRole("tab", { name: "Réinitialisation" }).click();
  const protocols = page.getByRole("checkbox", { name: "Protocoles" });
  await expect(protocols).toBeChecked();
  await expect(page.getByRole("checkbox", { name: "Préférences" })).toBeChecked();
  await page.getByRole("button", { name: "Aucun" }).click();
  await expect(page.getByRole("button", { name: "Réinitialiser" })).toBeDisabled();
  await page.getByRole("checkbox", { name: "Personnes et organisations" }).click();
  await page.getByRole("button", { name: "Réinitialiser" }).click();
  await expect(page.getByRole("alertdialog")).toContainText("Effacer de ce navigateur : Personnes et organisations.");
  await page.getByRole("alertdialog").getByRole("button", { name: "Réinitialiser" }).click();
  await expect(page.getByRole("status")).toContainText("Les données choisies ont été effacées de ce navigateur.");
  await expect(page).toHaveURL(/\/settings\?tab=reset$/);
  await page.goto("/");
  await expect(page.getByRole("button", { name: "ESSAI", exact: true })).toBeVisible();

  // Protocols reset: the example comes back alone.
  await page.goto("/settings?tab=reset");
  await page.getByRole("button", { name: "Aucun" }).click();
  await protocols.click();
  await page.getByRole("button", { name: "Réinitialiser" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Réinitialiser" }).click();
  await expect(page.getByRole("status")).toBeVisible();
  await page.goto("/");
  await expect(page.getByRole("button", { name: "ESSAI", exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "IMPACT", exact: true })).toBeVisible();
});

test("the editor fills the window, sidebar from top to bottom beside the header and footer", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openApp(page);
  await page.getByRole("button", { name: "IMPACT", exact: true }).click();
  const sidebar = page.getByTestId("app-sidebar");
  await expect(sidebar.getByRole("button", { name: "Informations générales" })).toBeVisible();

  // Linkr's layout: the sidebar runs the window's full height; header, page and footer sit beside it.
  const footer = await page.getByRole("contentinfo").boundingBox();
  const header = await page.getByRole("banner").boundingBox();
  const aside = await sidebar.boundingBox();
  expect(aside!.y).toBe(0);
  expect(aside!.y + aside!.height).toBeCloseTo(900, 0);
  expect(footer!.y + footer!.height).toBeCloseTo(900, 0);
  expect(footer!.x).toBeCloseTo(aside!.x + aside!.width, 0);
  expect(header!.height).toBe(48);
  expect(header!.x).toBeCloseTo(aside!.x + aside!.width, 0);
  expect(await page.evaluate(() => document.scrollingElement!.scrollHeight)).toBeLessThanOrEqual(900);
  // Linkr's sidebar rows: 32 px, under the protocol's acronym instead of "Menu".
  await expect(sidebar.getByText("IMPACT", { exact: true })).toBeVisible();
  await expect(sidebar.getByText("Menu", { exact: true })).toHaveCount(0);
  expect((await sidebar.getByRole("button", { name: "Informations générales" }).boundingBox())!.height).toBe(32);
  // The Simple / Advanced switch sits halfway between the back link's text and the label's.
  const gaps = await page.evaluate(() => {
    const aside = document.querySelector("aside")!;
    const textBox = (el: Element) => {
      const range = document.createRange();
      range.selectNodeContents(el);
      return range.getBoundingClientRect();
    };
    const back = [...aside.querySelectorAll("button")].find((b) => b.textContent === "Retour aux protocoles")!;
    const toggle = aside.querySelector('button[aria-pressed]')!.parentElement!.getBoundingClientRect();
    const label = [...aside.querySelectorAll("nav span")].find((s) => s.textContent === "IMPACT")!;
    return { above: toggle.top - textBox(back).bottom, below: textBox(label).top - toggle.bottom };
  });
  expect(Math.abs(gaps.above - gaps.below)).toBeLessThanOrEqual(1);
  // The sections are grouped by stage, each group under its label.
  await expect(sidebar.getByRole("group", { name: "Étude" }).getByRole("button", { name: "Objectifs" })).toBeVisible();
  await expect(sidebar.getByRole("group", { name: "Analyse" }).getByRole("button", { name: "Analyses statistiques" })).toBeVisible();
  // A group's label folds it, and the fold is remembered after a reload.
  const analysisToggle = sidebar.getByRole("button", { name: "Analyse", exact: true });
  await expect(analysisToggle).toHaveAttribute("aria-expanded", "true");
  await analysisToggle.click();
  await expect(sidebar.getByRole("button", { name: "Analyses statistiques" })).toHaveCount(0);
  await page.reload();
  await expect(sidebar.getByRole("button", { name: "Analyses statistiques" })).toHaveCount(0);
  await sidebar.getByRole("button", { name: "Analyse", exact: true }).click();
  await expect(sidebar.getByRole("button", { name: "Analyses statistiques" })).toBeVisible();
  // Back to the protocols: the sidebar lists the site's pages again.
  await sidebar.getByRole("button", { name: "Retour aux protocoles" }).click();
  await expect(sidebar.getByText("Menu", { exact: true })).toBeVisible();
  const vocabularies = sidebar.getByRole("link", { name: "Vocabulaires" });
  await expect(vocabularies).toBeVisible();
  expect((await vocabularies.boundingBox())!.height).toBe(32);
});

test("a new protocol is named in a dialog before it is created", async ({ page }) => {
  await openApp(page);
  const cards = await page.getByTestId("protocol-card").count();
  await page.getByRole("button", { name: "Nouveau protocole" }).click();
  const dialog = page.getByRole("dialog", { name: "Nouveau protocole" });
  await expect(dialog.getByLabel("Sigle")).toBeFocused();
  // The acronym is required, and unique.
  await expect(dialog.getByRole("button", { name: "Créer" })).toBeDisabled();
  await dialog.getByLabel("Sigle").fill("impact");
  await expect(dialog.getByText("Ce sigle est déjà utilisé par un autre protocole.")).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Créer" })).toBeDisabled();
  // Cancelling creates nothing.
  await dialog.getByRole("button", { name: "Annuler" }).click();
  await expect(page.getByTestId("protocol-card")).toHaveCount(cards);

  await page.getByRole("button", { name: "Nouveau protocole" }).click();
  await dialog.getByLabel("Sigle").fill("SEDA-ICU");
  await dialog.getByLabel("Titre complet de l'étude").fill("Sédation en réanimation");
  await dialog.getByLabel("Description").fill("Étude observationnelle de la sédation.");
  // Metadata, as Linkr's project dialog: the status, the badges and the version.
  await dialog.getByRole("tab", { name: "Métadonnées" }).click();
  await dialog.getByRole("combobox", { name: "Statut" }).click();
  await page.getByRole("option", { name: "Soumis" }).click();
  await dialog.getByRole("button", { name: /^Mineur/ }).click();
  await expect(dialog.getByLabel("Version")).toHaveValue("1.1.0");
  await dialog.getByRole("tab", { name: "Général" }).click();
  await dialog.getByLabel("Sigle").press("Enter");
  await expect(page.locator("aside").first()).toBeVisible();
  await expect(page.getByRole("banner").getByRole("button", { name: "Menu du protocole SEDA-ICU" })).toBeVisible();

  // The URL names the protocol: a reload reopens it.
  await page.reload();
  await waitForIsland(page, "StudyDesignerApp");
  await expect(page.getByRole("banner").getByRole("button", { name: "Menu du protocole SEDA-ICU" })).toBeVisible();
  await page.getByRole("button", { name: "Retour aux protocoles" }).first().click();
  const card = page.getByRole("button", { name: "SEDA-ICU", exact: true });
  await expect(card).toContainText("Sédation en réanimation");
  await expect(card).toContainText("Étude observationnelle de la sédation.");
  await expect(card).toContainText("Soumis");
  await expect(card).toContainText("v1.1.0");
  await expect(page.getByTestId("protocol-card")).toHaveCount(cards + 1);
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
  expect(backup.suggestedFilename()).toBe("study-designer-impact.zip");

  // The report's options are asked first (see report-export.spec.ts).
  await page.getByRole("button", { name: "Rapport (HTML)" }).click();
  const [report] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("dialog", { name: "Exporter le rapport HTML" }).getByRole("button", { name: "Exporter" }).click(),
  ]);
  expect(report.suggestedFilename()).toBe("impact.html");
  const reportPage = await page.context().newPage();
  // The download is saved without its extension, so open its content rather than the file.
  await reportPage.setContent(readFileSync(await report.path(), "utf-8"));
  await reportPage.waitForFunction(() => document.body.dataset.ready === "1");
  expect(await reportPage.locator(".sheet").count()).toBeGreaterThan(3);
  await expect(reportPage.locator(".sheet").first().getByRole("heading", { name: "IMPACT" })).toBeVisible();

  // The backup is what "Import" on the dashboard reads back. Here the protocol is
  // already present, so the import asks: keep both.
  await page.getByRole("button", { name: "Retour aux protocoles" }).first().click();
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Importer" }).click();
  await page.getByRole("button", { name: /^Déposez un fichier ici/ }).click();
  await (await chooser).setFiles(await backup.path());
  await page.getByRole("alertdialog", { name: "Ce protocole est déjà présent" }).getByRole("button", { name: "Garder les deux" }).click();
  await expect(page.getByTestId("protocol-card")).toHaveCount(3);
  await expect(page.getByRole("button", { name: "IMPACT (copie)", exact: true })).toBeVisible();
});

test("importing a file that is not a backup shows the error in red", async ({ page }) => {
  await openApp(page);
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Importer" }).click();
  await page.getByRole("button", { name: /^Déposez un fichier ici/ }).click();
  await (await chooser).setFiles({ name: "notes.json", mimeType: "application/json", buffer: Buffer.from("{\"hello\": 1}") });
  const dialog = page.getByRole("dialog", { name: "Erreur d'import" });
  const alert = dialog.getByTestId("error-dialog").getByRole("alert");
  await expect(alert).toContainText("pas une sauvegarde");
  // Red: the destructive color, not the muted text of an ordinary dialog.
  const [r, g, b] = await alert.evaluate((el) => {
    // The computed color may be oklch: paint it to read it back in RGB.
    const ctx = document.createElement("canvas").getContext("2d")!;
    ctx.fillStyle = getComputedStyle(el).color;
    ctx.fillRect(0, 0, 1, 1);
    return Array.from(ctx.getImageData(0, 0, 1, 1).data);
  });
  expect(r).toBeGreaterThan(g + 40);
  expect(r).toBeGreaterThan(b + 40);
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(page.getByTestId("protocol-card")).toHaveCount(2);
});

test("a file of the previous Study Designer imports as a protocol", async ({ page }) => {
  await openApp(page);
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Importer" }).click();
  await page.getByRole("button", { name: /^Déposez un fichier ici/ }).click();
  await (await chooser).setFiles(fileURLToPath(new URL("../src/lib/study-designer/testing/legacy-study-file.json", import.meta.url)));
  await expect(page.getByTestId("protocol-card")).toHaveCount(3);
  await page.getByRole("button", { name: "LEGACY-TEST", exact: true }).click();

  const sidebar = page.locator("aside");
  await sidebar.getByRole("button", { name: "Population et critères" }).click();
  await expect(page.getByText("Critères d'inclusion", { exact: true })).toBeVisible();
  await expect(page.getByText("Critères de non-inclusion", { exact: true })).toBeVisible();
  const texts = await page.locator("textarea").evaluateAll((els) => els.map((el) => (el as HTMLTextAreaElement).value));
  expect(texts).toContain("Invented free-text criterion");

  await sidebar.getByRole("button", { name: "Variables et ancrages" }).click();
  await expect(page.getByText("Var first", { exact: true })).toBeVisible();
});

test("variables: added in a dialog with two tabs, a required identifier, the name and description per language", async ({ page }) => {
  await openApp(page);
  await page.getByRole("button", { name: "IMPACT", exact: true }).click();
  await page.locator("aside").first().getByRole("button", { name: "Variables et ancrages" }).click();
  await page.getByRole("tab", { name: "Variables", exact: true }).click();
  // The example's variables are written in both languages: French here.
  await expect(page.getByRole("cell", { name: /^Fréquence cardiaque \(moyenne\)/ })).toBeVisible();

  await page.getByRole("button", { name: "Ajouter une variable" }).click();
  const dialog = page.getByRole("dialog", { name: "Ajouter une variable" });
  await expect(dialog.getByRole("tab", { name: "Informations" })).toHaveAttribute("aria-selected", "true");
  const save = dialog.getByRole("button", { name: "Enregistrer" });
  const name = dialog.getByLabel("Nom de la variable");
  const id = dialog.getByLabel("Identifiant");
  // The identifier is required, and follows the name until it is typed.
  await expect(id).toHaveAttribute("aria-required", "true");
  await expect(save).toBeDisabled();
  await name.fill("Fréquence cardiaque à H6");
  await expect(id).toHaveValue("frequence_cardiaque_a_h6");
  await expect(save).toBeEnabled();
  await id.fill("age");
  await expect(dialog.getByText("Une autre variable porte déjà cet identifiant.")).toBeVisible();
  await expect(save).toBeDisabled();
  await id.fill("hr_h6");

  // No language switch: the name is written in the page's language.
  await expect(dialog.getByRole("group", { name: "Langue des libellés" })).toHaveCount(0);

  await dialog.getByRole("tab", { name: "Définition" }).click();
  await expect(dialog.getByRole("radio", { name: "Concept set" })).toHaveAttribute("aria-checked", "true");
  await save.click();
  await expect(dialog).toHaveCount(0);
  const added = page.getByRole("cell", { name: /^Fréquence cardiaque à H6/ });
  await expect(added).toBeVisible();
  // One line a variable: its identifier and description on hover of its name.
  await added.locator("span").first().hover();
  await expect(page.getByRole("tooltip")).toContainText("hr_h6");
});

test("anchors: folding cards, expand or collapse all, added from the top", async ({ page }) => {
  await openApp(page);
  await page.getByRole("button", { name: "IMPACT", exact: true }).click();
  await page.locator("aside").first().getByRole("button", { name: "Variables et ancrages" }).click();
  await page.getByRole("tab", { name: "Ancrages" }).click();

  const cards = page.getByTestId("anchor-card");
  await expect(cards).toHaveCount(3);
  // Folded at first: the header alone.
  await expect(page.getByLabel("Nom de l'ancrage")).toHaveCount(0);
  await page.getByRole("button", { name: "Tout déplier" }).click();
  await expect(page.getByLabel("Nom de l'ancrage")).toHaveCount(3);
  await cards.first().locator("button[aria-expanded]").click();
  await expect(page.getByLabel("Nom de l'ancrage")).toHaveCount(2);
  await page.getByRole("button", { name: "Tout replier" }).click();
  await expect(page.getByLabel("Nom de l'ancrage")).toHaveCount(0);

  // Added from the top of the list, open to be filled in.
  await page.getByRole("button", { name: "Ajouter un ancrage" }).click();
  await expect(cards).toHaveCount(4);
  await expect(cards.last()).toContainText("Ancrage sans nom");
  await cards.last().getByLabel("Nom de l'ancrage").fill("Intubation");
  await expect(cards.last().locator("button[aria-expanded]")).toContainText("Intubation");
  await expect(cards.last().locator("button[aria-expanded]")).toHaveAttribute("aria-expanded", "true");
});

test("anchors and phases: names written in the page's language, the English site editing the English ones", async ({ page }) => {
  await openApp(page);
  await page.getByRole("button", { name: "IMPACT", exact: true }).click();
  const nav = page.locator("aside").first();

  // Anchors: in the page's language, no switch.
  await nav.getByRole("button", { name: "Variables et ancrages" }).click();
  await page.getByRole("tab", { name: "Ancrages" }).click();
  const cards = page.getByTestId("anchor-card");
  await expect(cards.first()).toContainText("Admission à l'hôpital");
  await expect(page.getByRole("group", { name: "Langue des libellés" })).toHaveCount(0);

  // The English site, on the same page: the English names, edited in the same fields.
  await page.getByRole("button", { name: "Passer en anglais" }).click();
  await expect(page).toHaveURL(/\/en\/protocols\//);
  await waitForIsland(page, "StudyDesignerApp");
  await expect(cards.first()).toContainText("Hospital admission");
  await cards.first().locator("button[aria-expanded]").click();
  await cards.first().getByLabel("Anchor name").fill("Hospital admission (first)");
  await nav.getByRole("button", { name: "Timeline" }).click();
  await page.getByRole("tab", { name: /Study phases/ }).click();
  await expect(page.getByLabel("Phase name").first()).toHaveValue("Protocol and approvals");

  // Back in French: the French names are untouched.
  await page.getByRole("button", { name: "Switch to French" }).click();
  await waitForIsland(page, "StudyDesignerApp");
  await expect(page.getByLabel("Nom de la phase").first()).toHaveValue("Protocole et autorisations");
  await nav.getByRole("button", { name: "Variables et ancrages" }).click();
  await page.getByRole("tab", { name: "Ancrages" }).click();
  await expect(cards.first()).toContainText("Admission à l'hôpital");
});

test("the Markdown editor: Linkr's toolbar, undoable, its syntax help, formulas, checklists and footnotes", async ({ page }) => {
  await openApp(page);
  await page.getByRole("button", { name: "IMPACT", exact: true }).click();
  await page.locator("aside").first().getByRole("button", { name: "Contexte et justification" }).click();
  const editor = page.getByRole("textbox", { name: "Contexte et justification" });
  for (const name of ["Titre 1", "Barré", "Liste de cases à cocher", "Formule dans le texte", "Note de bas de page", "Tableau"]) {
    await expect(page.getByRole("button", { name, exact: true })).toBeVisible();
  }
  await page.getByRole("button", { name: "Syntaxe Markdown" }).click();
  await expect(page.getByRole("dialog")).toContainText("~~…~~");
  await page.keyboard.press("Escape");

  await editor.fill("Risk $p = 0.05$\n\n- [x] done\n\nClaim");
  await editor.press("End");
  await page.getByRole("button", { name: "Note de bas de page", exact: true }).click();
  await expect(editor).toHaveValue("Risk $p = 0.05$\n\n- [x] done\n\nClaim[^1]\n\n[^1]: note");
  // The note's word selected, on the next frame, to be typed over.
  await expect.poll(() => editor.evaluate((ta: HTMLTextAreaElement) => ta.value.slice(ta.selectionStart, ta.selectionEnd))).toBe("note");

  // A toolbar edit is undone like typing.
  await editor.press("ArrowRight");
  await page.getByRole("button", { name: "Image (adresse web)", exact: true }).click();
  await expect(editor).toHaveValue(/!\[description\]\(https:\/\/\)/);
  await page.keyboard.press("ControlOrMeta+z");
  await expect(editor).toHaveValue("Risk $p = 0.05$\n\n- [x] done\n\nClaim[^1]\n\n[^1]: note");

  await page.getByRole("button", { name: "Aperçu", exact: true }).click();
  await expect(page.locator(".katex").first()).toBeVisible();
  await expect(page.getByRole("checkbox", { checked: true })).toBeVisible();
  await expect(page.locator("section.footnotes")).toContainText("note");
});

test("importing a backup of a renamed protocol recognizes it and can replace it", async ({ page }) => {
  await openApp(page);
  const card = page.getByRole("button", { name: "IMPACT", exact: true });
  // The backup, from the protocol's Backup & export page (no menu item for it).
  await card.click();
  await page.locator("aside").first().getByRole("button", { name: "Sauvegarde et export" }).click();
  const [backup] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Télécharger une sauvegarde" }).click()]);
  await openApp(page);

  // Renamed since the backup: still the same protocol.
  await card.getByRole("button", { name: "Actions" }).click();
  await page.getByRole("menuitem", { name: "Modifier" }).click();
  await page.getByRole("dialog").getByLabel("Sigle / acronyme").fill("RENAMED");
  await page.getByRole("dialog").getByRole("button", { name: "Enregistrer" }).click();

  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Importer" }).click();
  await page.getByRole("button", { name: /^Déposez un fichier ici/ }).click();
  await (await chooser).setFiles(await backup.path());
  const dialog = page.getByRole("alertdialog", { name: "Ce protocole est déjà présent" });
  await expect(dialog).toContainText("« RENAMED »");
  await dialog.getByRole("button", { name: "Remplacer" }).click();

  await expect(page.getByTestId("protocol-card")).toHaveCount(2);
  await expect(page.getByRole("button", { name: "IMPACT", exact: true })).toBeVisible();
});

test("PDF export prints the report once it is paginated", async ({ page }) => {
  // The print dialog cannot be driven headless: record what would be printed instead. The report
  // prints from a sandboxed frame of no origin, which tells the app by a message.
  await page.addInitScript(() => {
    if (window === window.top) {
      window.addEventListener("message", (e) => {
        const printed = (e.data as { printed?: object } | null)?.printed;
        if (printed) (window as Window & { __printed?: unknown }).__printed = { ...printed, pageTitle: document.title, sandbox: document.querySelector("iframe[aria-hidden]")?.getAttribute("sandbox") };
      });
      return;
    }
    window.print = () => {
      window.top!.postMessage({ printed: { ready: document.body.dataset.ready, sheets: document.querySelectorAll(".sheet").length, title: document.title } }, "*");
      window.dispatchEvent(new Event("afterprint"));
    };
  });
  await openApp(page);
  await page.getByRole("button", { name: "IMPACT", exact: true }).click();
  await page.getByRole("button", { name: /Sauvegarde et export/ }).first().click();
  await page.getByRole("button", { name: "Rapport (PDF)" }).click();
  const pageTitle = await page.title();
  await page.getByRole("dialog", { name: "Exporter en PDF" }).getByRole("button", { name: "Exporter" }).click();

  const printed = await page.waitForFunction(() => (window as Window & { __printed?: unknown }).__printed);
  // The print dialog suggests the file name from the titles, set for its time only.
  // From a sandboxed frame: its scripts run, the print dialog opens, nothing in it reaches the app.
  expect(await printed.jsonValue()).toMatchObject({ ready: "1", title: "impact", pageTitle: "impact", sandbox: "allow-scripts allow-modals" });
  await expect(page).toHaveTitle(pageTitle);
  expect(((await printed.jsonValue()) as { sheets: number }).sheets).toBeGreaterThan(3);
  await expect(page.locator("iframe[aria-hidden]")).toHaveCount(0);
});

test("general information: chips set the status, labels reach their fields", async ({ page }) => {
  await openApp(page);
  await page.getByRole("button", { name: "IMPACT", exact: true }).click();
  await page.locator("aside").first().getByRole("button", { name: "Informations générales" }).click();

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

test("edit a protocol's name and description from its card", async ({ page }) => {
  await openApp(page);
  const card = page.getByRole("button", { name: "IMPACT", exact: true });
  await card.getByRole("button", { name: "Actions" }).click();
  await page.getByRole("menuitem", { name: "Modifier" }).click();

  const dialog = page.getByRole("dialog", { name: "Modifier le protocole" });
  await dialog.getByLabel("Sigle / acronyme").fill("IMPACT-2");
  await dialog.getByLabel("Description").fill("Mortalité en réanimation.");
  await dialog.getByRole("button", { name: "Enregistrer" }).click();

  const edited = page.getByRole("button", { name: "IMPACT-2", exact: true });
  await expect(edited).toBeVisible();
  await expect(edited.getByText("Mortalité en réanimation.")).toBeVisible();
});

test("the protocol's chip in the header edits, duplicates, backs up and deletes it", async ({ page }) => {
  await openApp(page);
  await page.getByRole("button", { name: "IMPACT", exact: true }).click();
  const header = page.getByRole("banner");
  const chip = (name: string) => header.getByRole("button", { name: `Menu du protocole ${name}` });

  // The same actions as the dashboard card: switching protocol goes through the dashboard.
  await chip("IMPACT").click();
  await expect(page.getByRole("menuitem")).toHaveText(["Modifier", "Dupliquer", "Supprimer"]);

  // Edit the acronym: the chip follows.
  await page.getByRole("menuitem", { name: "Modifier" }).click();
  const dialog = page.getByRole("dialog", { name: "Modifier le protocole" });
  await dialog.getByLabel("Sigle / acronyme").fill("IMPACT-2");
  await dialog.getByRole("button", { name: "Enregistrer" }).click();
  await expect(dialog).toBeHidden();
  await expect(chip("IMPACT-2")).toHaveText("IMPACT-2");
  await expect(page.getByRole("button", { name: "Résumé" }).first()).toHaveAttribute("aria-current", "page");

  // Its backup, from its Backup & export page, named after the new acronym.
  await page.locator("aside").first().getByRole("button", { name: "Sauvegarde et export" }).click();
  const [backup] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Télécharger une sauvegarde" }).click()]);
  expect(backup.suggestedFilename()).toBe("study-designer-impact-2.zip");

  // The copy opens, under a name of its own.
  await chip("IMPACT-2").click();
  await page.getByRole("menuitem", { name: "Dupliquer" }).click();
  await expect(chip("IMPACT-2 (copie)")).toBeVisible();
  await expect(page.getByRole("menu")).toHaveCount(0);

  // Delete asks first, then lands on the dashboard.
  await chip("IMPACT-2 (copie)").click();
  await page.getByRole("menuitem", { name: "Supprimer" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Supprimer" }).click();
  await expect(page.getByRole("heading", { name: "Mes protocoles" })).toBeVisible();
  await expect(page.getByRole("button", { name: "IMPACT-2 (copie)", exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "IMPACT-2", exact: true })).toBeVisible();
});

test("deleting from the dashboard card asks first and leaves the dashboard in place", async ({ page }) => {
  await openApp(page);
  const card = page.getByRole("button", { name: "IMPACT", exact: true });
  await card.getByRole("button", { name: "Actions" }).click();
  await page.getByRole("menuitem", { name: "Supprimer" }).click();
  // Cancelling inside the dialog does not open the card behind it.
  await page.getByRole("alertdialog").getByRole("button", { name: "Annuler" }).click();
  await expect(page.getByRole("heading", { name: "Mes protocoles" })).toBeVisible();

  await card.getByRole("button", { name: "Actions" }).click();
  await page.getByRole("menuitem", { name: "Supprimer" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Supprimer" }).click();
  await expect(page.getByRole("heading", { name: "Mes protocoles" })).toBeVisible();
  await expect(card).toHaveCount(0);
});

test("the sidebar resizes down to an icon rail and back", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openApp(page);
  await page.getByRole("button", { name: "IMPACT", exact: true }).click();
  const sidebar = page.locator("aside").first();
  const handle = page.getByTestId("sidebar-resize-handle");

  const box = (await handle.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + 200);
  await page.mouse.down();
  await page.mouse.move(box.x + 120, box.y + 200, { steps: 5 });
  await page.mouse.up();
  expect(Math.round((await sidebar.boundingBox())!.width)).toBeGreaterThan(330);

  await page.mouse.move(box.x + 120, box.y + 200);
  await page.mouse.down();
  await page.mouse.move(80, box.y + 200, { steps: 5 });
  await page.mouse.up();
  // Released narrow, it snaps to the icon rail: icons stay, labels move to tooltips.
  expect(Math.round((await sidebar.boundingBox())!.width)).toBe(52);
  await expect(sidebar.getByRole("button", { name: "Contexte et justification" })).toBeVisible();
  await expect(sidebar.getByText("Contexte et justification")).toHaveCount(0);

  await sidebar.getByRole("button", { name: "Déplier la barre latérale" }).click();
  expect(Math.round((await sidebar.boundingBox())!.width)).toBeGreaterThan(300);
  await expect(sidebar.getByText("Contexte et justification")).toBeVisible();

  // Every page has the same sidebar, at the width it was left at.
  const width = Math.round((await sidebar.boundingBox())!.width);
  await page.goto("/templates");
  await expect(sidebar.getByRole("link", { name: "Templates" })).toHaveAttribute("aria-current", "page");
  expect(Math.round((await sidebar.boundingBox())!.width)).toBe(width);
});

test("long texts: the context editor fills the page, objectives split in two tabs", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openApp(page);
  await page.getByRole("button", { name: "IMPACT", exact: true }).click();
  const sidebar = page.locator("aside").first();

  await sidebar.getByRole("button", { name: "Contexte et justification" }).click();
  const editor = page.getByRole("textbox", { name: "Contexte et justification" });
  await expect(editor).toBeVisible();
  expect((await editor.boundingBox())!.height).toBeGreaterThan(450);

  await sidebar.getByRole("button", { name: "Objectifs" }).click();
  await expect(page.getByText("Objectif principal")).toBeVisible();
  await expect(page.getByText("Objectifs secondaires")).toHaveCount(0);
  await page.getByRole("tab", { name: /Secondaires/ }).click();
  await expect(page.getByText("Objectifs secondaires")).toBeVisible();
});

test("every page and tab has its URL: reload, Back, a shared link through the 404 page", async ({ page }) => {
  await openApp(page);
  await page.getByRole("button", { name: "IMPACT", exact: true }).click();
  await expect(page).toHaveURL(/\/protocols\/[0-9a-f]{8}\/summary$/);
  const short = new URL(page.url()).pathname.split("/")[2];

  await page.locator("aside").getByRole("button", { name: "Objectifs" }).click();
  await page.getByRole("tab", { name: /Secondaires/ }).click();
  await expect(page).toHaveURL(`/protocols/${short}/objectives?tab=secondary`);

  await page.reload();
  await expect(page.getByRole("tab", { name: /Secondaires/ })).toHaveAttribute("aria-selected", "true");

  await page.goBack();
  await expect(page).toHaveURL(`/protocols/${short}/summary`);
  await expect(page.getByRole("tab", { name: "Vue d'ensemble" })).toBeVisible();

  // A protocol URL has no file on the static site: the 404 page hands it to the app.
  await page.goto(`/protocols/${short}/context`);
  await expect(page).toHaveURL(`/protocols/${short}/context`);
  await expect(page.getByRole("heading", { name: "Contexte et justification", level: 2 })).toBeVisible();

  // The same page in English keeps its place.
  await page.getByRole("button", { name: "Passer en anglais" }).click();
  await expect(page).toHaveURL(`/en/protocols/${short}/context`);
  await expect(page.getByRole("heading", { name: "Context & Rationale", level: 2 })).toBeVisible();
  // Opened, the page list hidden while it opened is free to show again (here, the protocol's own).
  await expect(page.locator("html")).not.toHaveAttribute("data-sd-opening");
});

test("a protocol this browser does not hold leads to the dashboard", async ({ page }) => {
  await page.goto("/protocols/deadbeef/context");
  await expect(page).toHaveURL("/");
  await expect(page.getByRole("heading", { name: "Mes protocoles" })).toBeVisible();
});

test("the profile signs the protocols you create, and you can add yourself as an author", async ({ page }) => {
  await page.goto("/profile");
  await waitForIsland(page, "ProfilePage");
  await page.getByLabel("Prénom").fill("Ada");
  await page.getByLabel("Nom", { exact: true }).fill("Lovelace");
  await page.getByLabel("Affiliation").fill("CHU de Rennes");
  await page.getByLabel("ORCID").fill("1234");
  await expect(page.getByText("Un ORCID a la forme")).toBeVisible();
  await page.getByLabel("ORCID").fill("https://orcid.org/0000-0002-1825-0097");
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByRole("status")).toHaveText(/Enregistré/);
  await expect(page.getByTestId("user-menu")).toHaveText("AL");

  await page.getByRole("link", { name: "Protocoles" }).click();
  await waitForIsland(page, "StudyDesignerApp");
  await createProtocol(page);
  // A protocol opens on its Summary.
  await page.locator("aside").first().getByRole("button", { name: "Informations générales" }).click();
  await page.getByRole("tab", { name: /Auteurs/ }).click();
  await page.getByRole("button", { name: "M'ajouter" }).click();
  await expect(page.getByRole("button", { name: "M'ajouter" })).toHaveCount(0);
  await page.getByRole("button", { name: "Retour aux protocoles" }).first().click();
  const card = page.getByTestId("protocol-card").filter({ hasText: "ESSAI" });
  await expect(card).toContainText("Ada Lovelace");
});

test("phases: dates move by day, month and year; a colour from one swatch; deleting asks first", async ({ page }) => {
  await openApp(page);
  await page.getByRole("button", { name: "IMPACT", exact: true }).click();
  await page.getByRole("button", { name: /Chronologie/ }).first().click();
  await expect(page.getByTestId("phase-gantt")).toBeVisible();

  const start = page.getByRole("textbox", { name: "Début du projet" });
  await expect(start).toHaveValue("2026-09-01");
  await page.getByRole("button", { name: "Un mois plus tard (Début du projet)" }).click();
  await expect(start).toHaveValue("2026-10-01");
  await page.getByRole("button", { name: "Un an plus tôt (Début du projet)" }).click();
  await expect(start).toHaveValue("2025-10-01");
  await page.getByRole("button", { name: "Un jour plus tôt (Début du projet)" }).click();
  await expect(start).toHaveValue("2025-09-30");

  // The phases are edited in their own tab; the chart, in the Calendar tab, follows.
  const calendarTab = page.getByRole("tab", { name: "Calendrier" });
  const phasesTab = page.getByRole("tab", { name: /Phases de l'étude/ });
  await phasesTab.click();
  await page.getByRole("button", { name: "Couleur" }).first().click();
  await page.getByRole("button", { name: "#ef4444" }).click();
  await calendarTab.click();
  await expect(page.getByTestId("phase-gantt").locator("span[tabindex]").first()).toHaveCSS("background-color", "rgb(239, 68, 68)");

  await phasesTab.click();
  await page.getByRole("button", { name: "Supprimer la phase" }).first().click();
  await expect(page.getByRole("alertdialog")).toContainText("Protocole et autorisations");
  await page.getByRole("alertdialog").getByRole("button", { name: "Supprimer" }).click();
  await calendarTab.click();
  await expect(page.getByTestId("phase-gantt")).toContainText("Analyse statistique");
  await expect(page.getByTestId("phase-gantt")).not.toContainText("Protocole et autorisations");
});

test("references open in a dialog to be edited; the citation style changes every line", async ({ page }) => {
  await openApp(page);
  await page.getByRole("button", { name: "IMPACT", exact: true }).click();
  await page.getByRole("button", { name: /Références/ }).first().click();
  const first = page.getByTestId("reference-item").first();
  await expect(first).toContainText("doi:10.1038/s41597-022-01899-x");

  await first.getByRole("button", { name: "Modifier la référence" }).click();
  const dialog = page.getByRole("dialog", { name: "Modifier la référence" });
  await dialog.getByLabel("Année").fill("2024");
  await expect(dialog.getByText(/Scientific Data\. 2024/)).toBeVisible();
  await dialog.getByRole("button", { name: "Enregistrer" }).click();
  await expect(first).toContainText("2024");

  await page.getByLabel("Style bibliographique").click();
  await page.getByRole("option", { name: "Nature" }).click();
  await expect(first).toContainText("(2024).");
});

test("sample size: Riley's prediction model criteria, their source, and the justification inserted", async ({ page }) => {
  await openApp(page);
  await page.getByRole("button", { name: "IMPACT", exact: true }).click();
  await page.locator("aside").first().getByRole("button", { name: "Taille d'échantillon" }).click();

  // The text and the calculator are two tabs; the calculator's explanations are behind info icons.
  await page.getByRole("tab", { name: "Calculateur" }).click();
  await expect(page.getByText("Quelle méthode ?")).toHaveCount(0);
  await page.getByRole("button", { name: "Références des méthodes" }).hover();
  await expect(page.getByRole("tooltip")).toContainText("BMJ 2020;368:m441");

  // Riley et al. BMJ 2020, example 1: 30 candidate parameters, outcome proportion 0.05, R²cs 0.05.
  await expect(page.getByRole("combobox", { name: "Méthode" })).toHaveText("Modèle de prédiction — issue binaire");
  await page.getByLabel("Paramètres prédicteurs candidats (P)").fill("30");
  await page.getByLabel("Proportion attendue de l'issue (φ)").fill("0.05");
  await page.getByRole("combobox", { name: "Performance anticipée du modèle" }).click();
  await page.getByRole("option", { name: "R² de Cox-Snell d'un modèle existant" }).click();
  await page.getByLabel("R² de Cox-Snell (R²cs)").fill("0.05");
  await page.getByRole("button", { name: "Calculer" }).click();

  await expect(page.getByText(/Taille minimale : 5 249 participants \(263 événements/)).toBeVisible();
  await expect(page.getByRole("row", { name: /B3/ })).toContainText("5 249");

  // Inserting goes back to the text tab, where the paragraph landed.
  await page.getByRole("button", { name: "Insérer le résultat" }).click();
  await expect(page.getByRole("tab", { name: "Texte" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("textbox", { name: "Justification et calcul de la taille d'échantillon" })).toHaveValue(/Riley RD, et al\. BMJ 2020;368:m441/);
});

test("concept sets: concepts in a table, edited in a dialog, columns shown or hidden", async ({ page }) => {
  await openApp(page);
  await page.getByRole("button", { name: "IMPACT", exact: true }).click();
  await page.locator("aside").first().getByRole("button", { name: "Jeux de concepts" }).click();
  await page.getByRole("row", { name: /Fréquence cardiaque/ }).click();

  const row = page.getByRole("row", { name: /3027018/ });
  await row.getByRole("button", { name: "Modifier le concept" }).click();
  const dialog = page.getByRole("dialog", { name: "Modifier le concept" });
  await expect(dialog.getByRole("button", { name: "Enregistrer" })).toBeDisabled();
  await dialog.getByLabel("Nom du concept").fill("Fréquence cardiaque (LOINC)");
  await dialog.getByRole("combobox", { name: "Domaine" }).click();
  await page.getByRole("option", { name: "Observation", exact: true }).click();
  await dialog.getByLabel("Inclure les descendants").check();
  await dialog.getByRole("button", { name: "Enregistrer" }).click();
  await expect(dialog).toBeHidden();
  await expect(row).toContainText("Fréquence cardiaque (LOINC)");
  await expect(row).toContainText("Observation");
  await expect(row.getByRole("img", { name: "Inclure les descendants" })).toBeVisible();

  const nameHeader = page.getByRole("columnheader", { name: "Nom du concept" });
  await nameHeader.getByRole("button").click();
  await expect(nameHeader).toHaveAttribute("aria-sort", "ascending");
  const nameFilter = page.getByRole("textbox", { name: "Filtrer Nom du concept" });
  await nameFilter.fill("resting");
  await expect(page.getByTestId("data-table-count")).toHaveText("1 / 6 résultats");
  await nameFilter.fill("");

  await expect(page.getByRole("columnheader", { name: "Vocabulaire" })).toBeVisible();
  await page.getByRole("button", { name: "Colonnes" }).click();
  await page.getByRole("menuitemcheckbox", { name: "Vocabulaire" }).click();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("columnheader", { name: "Vocabulaire" })).toHaveCount(0);

  // The choice of columns is kept in this browser.
  await page.reload();
  await waitForIsland(page, "StudyDesignerApp");
  await page.getByRole("row", { name: /Fréquence cardiaque/ }).click();
  await expect(page.getByRole("row", { name: /3027018/ })).toContainText("Fréquence cardiaque (LOINC)");
  await expect(page.getByRole("columnheader", { name: "Domaine" })).toBeVisible();
  await expect(page.getByRole("columnheader", { name: "Vocabulaire" })).toHaveCount(0);
});

test("concept sets: a table with category and subcategory, sorted, filtered, categories edited", async ({ page }) => {
  await openApp(page);
  await page.getByRole("button", { name: "IMPACT", exact: true }).click();
  await page.locator("aside").first().getByRole("button", { name: "Jeux de concepts" }).click();

  await expect(page.getByRole("columnheader", { name: "Catégorie", exact: true })).toBeVisible();
  await expect(page.getByRole("columnheader", { name: "Sous-catégorie", exact: true })).toBeVisible();
  const lactate = page.getByRole("row", { name: /Gaz du sang - Lactate/ });
  await expect(lactate).toContainText("Biologie");
  await expect(lactate).toContainText("Gaz du sang");

  // Category is filtered from a dropdown of its values, with a search inside, as in Linkr.
  const total = await page.getByRole("row").count();
  await page.getByRole("button", { name: "Filtrer Catégorie" }).click();
  await page.getByRole("textbox", { name: "Rechercher… Filtrer Catégorie" }).fill("biolo");
  await expect(page.getByRole("option")).toHaveCount(1);
  await page.getByRole("option", { name: "Biologie" }).getByRole("checkbox").click();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("row", { name: /Fréquence cardiaque/ })).toHaveCount(0);
  await expect(lactate).toBeVisible();
  await page.getByRole("columnheader", { name: "Filtrer Catégorie" }).getByRole("button", { name: "Aucun" }).click();
  await expect(page.getByRole("row")).toHaveCount(total);

  const nameHeader = page.getByRole("columnheader", { name: "Nom", exact: true });
  await nameHeader.getByRole("button").click();
  await expect(nameHeader).toHaveAttribute("aria-sort", "ascending");

  // A set created then left untouched is not kept.
  const rows = await page.getByRole("row").count();
  await page.getByRole("button", { name: "Créer manuellement" }).click();
  await expect(page.getByRole("heading", { name: "Nouveau jeu de concepts" })).toBeVisible();
  await page.getByRole("button", { name: "Retour à la liste" }).click();
  await expect(page.getByRole("row")).toHaveCount(rows);

  // A set created by hand opens on its page, the cursor in its name, its labels written per language.
  await page.getByRole("button", { name: "Créer manuellement" }).click();
  const name = page.getByLabel("Nom", { exact: true });
  await expect(name).toBeFocused();
  await name.fill("fréquence cardiaque");
  await expect(page.getByText("Un autre jeu de concepts du protocole porte déjà ce nom.")).toBeVisible();
  await expect(name).toHaveAttribute("aria-invalid", "true");
  await name.fill("Score local de sédation");
  await expect(page.getByText("Un autre jeu de concepts du protocole porte déjà ce nom.")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Score local de sédation" })).toBeVisible();
  await page.getByLabel("Catégorie", { exact: true }).fill("Neurologie");
  await page.getByLabel("Sous-catégorie").fill("Sédation");
  await page.getByRole("button", { name: "Retour à la liste" }).click();
  const created = page.getByRole("row", { name: /Score local de sédation/ });
  await expect(created).toContainText("Neurologie");
  await expect(created).toContainText("Sédation");

  // Opened again, on its concepts, its name can still be changed in its labels.
  await created.click();
  await expect(page.getByRole("tab", { name: "Concepts" })).toHaveAttribute("aria-selected", "true");
  await page.getByRole("tab", { name: "Libellés" }).click();
  await page.getByLabel("Nom", { exact: true }).fill("Score de sédation local");
  await page.getByRole("button", { name: "Retour à la liste" }).click();
  await expect(created).toHaveCount(0);
  const renamed = page.getByRole("row", { name: /Score de sédation local/ });
  await expect(renamed).toBeVisible();

  // A set written by hand says so in the Dictionary column.
  await expect(renamed.getByTestId("concept-set-source")).toHaveText("Manuel");

  // A set's page: its concepts, its labels, its unit and values, one tab each.
  await renamed.click();
  await page.getByRole("tab", { name: "Unité et valeurs" }).click();
  await expect(page.getByLabel("Valeur min retenue")).toBeVisible();
  await expect(page.getByLabel("Nom", { exact: true })).toHaveCount(0);
  await page.getByRole("tab", { name: "Libellés" }).click();
  await expect(page.getByLabel("Nom", { exact: true })).toHaveValue("Score de sédation local");
  await page.getByRole("button", { name: "Retour à la liste" }).click();

  // Deleting asks first, naming the set.
  await renamed.getByRole("button", { name: "Supprimer le jeu de concepts" }).click();
  await expect(page.getByRole("alertdialog")).toContainText("Score de sédation local");
  await page.getByRole("alertdialog").getByRole("button", { name: "Supprimer" }).click();
  await expect(renamed).toHaveCount(0);

  // Select: a checkbox starts each row, the header's picks every row, the picked sets are deleted together.
  await expect(page.getByTestId("data-table-count")).toHaveText("11 / 11 résultats");
  await page.getByRole("button", { name: "Sélectionner", exact: true }).click();
  await page.getByRole("checkbox", { name: "Tout sélectionner" }).click();
  await expect(page.getByRole("button", { name: "Supprimer la sélection (11)" })).toBeVisible();
  await page.getByRole("button", { name: "Tout désélectionner" }).click();
  await page.getByRole("checkbox", { name: "Sélectionner Gaz du sang - Lactate" }).click();
  await page.getByRole("row", { name: /Fréquence cardiaque/ }).click();
  await page.getByRole("button", { name: "Supprimer la sélection (2)" }).click();
  await expect(page.getByRole("alertdialog")).toContainText("2 jeu(x) de concepts");
  await page.getByRole("alertdialog").getByRole("button", { name: "Supprimer" }).click();
  await expect(page.getByTestId("data-table-count")).toHaveText("9 / 9 résultats");
  await expect(lactate).toHaveCount(0);
  await page.getByRole("button", { name: "Terminer" }).click();
  await expect(page.getByRole("checkbox", { name: "Tout sélectionner" })).toHaveCount(0);
});

test("concept sets: a local concept takes an id in the OMOP local band", async ({ page }) => {
  await openApp(page);
  await page.getByRole("button", { name: "IMPACT", exact: true }).click();
  await page.locator("aside").first().getByRole("button", { name: "Jeux de concepts" }).click();
  await page.getByRole("row", { name: /Fréquence cardiaque/ }).click();

  await page.getByRole("button", { name: "Ajouter un concept" }).click();
  const dialog = page.getByRole("dialog", { name: "Ajouter un concept" });
  // No vocabulary imported in this browser: the search says so and links to the Vocabularies page.
  await expect(dialog.getByText("Aucun vocabulaire OHDSI importé")).toBeVisible();
  await expect(dialog.getByRole("link", { name: /Ouvrir la page Vocabulaires/ })).toHaveAttribute("href", "/vocabularies?section=ohdsi&tab=manage");
  // In the same tab: a second one would hold its own copy of the protocols.
  await expect(dialog.getByRole("link", { name: /Ouvrir la page Vocabulaires/ })).not.toHaveAttribute("target", /.+/);

  await dialog.getByRole("tab", { name: "Concept local" }).click();
  const id = dialog.getByLabel("ID concept");
  await expect(id).toHaveValue("2000000000");
  // Only what a local concept has: no standard flag, class, descendants or mapped concepts.
  await expect(dialog.getByLabel("Inclure les descendants")).toHaveCount(0);
  await expect(dialog.getByLabel("Inclure les concepts mappés")).toHaveCount(0);
  await expect(dialog.getByRole("combobox", { name: "Standard" })).toHaveCount(0);

  await id.fill("1999999999");
  await expect(dialog.getByText("Un concept local a un identifiant d'au moins 2 000 000 000")).toBeVisible();
  await id.fill("2147483648");
  await expect(dialog.getByText("ne peut pas dépasser 2 147 483 647")).toBeVisible();
  await id.fill("2 000 000 005");
  await expect(dialog.getByText("ne peut pas dépasser")).toHaveCount(0);
  const add = dialog.getByRole("button", { name: "Ajouter", exact: true });
  await expect(add).toBeDisabled();
  await dialog.getByLabel("Nom du concept").fill("Fréquence cardiaque du scope local");
  await dialog.getByLabel("Vocabulaire", { exact: true }).fill("CHU");
  await add.click();
  await expect(dialog).toBeHidden();

  const row = page.getByRole("row", { name: /2000000005/ });
  await expect(row).toContainText("Fréquence cardiaque du scope local");
  await expect(row).toContainText("Local");

  // The next local concept is proposed one past the highest of the protocol.
  await page.getByRole("button", { name: "Ajouter un concept" }).click();
  await dialog.getByRole("tab", { name: "Concept local" }).click();
  await expect(dialog.getByLabel("ID concept")).toHaveValue("2000000006");
  await dialog.getByLabel("ID concept").fill("2000000005");
  await expect(dialog.getByText("Ce jeu contient déjà un concept avec cet identifiant.")).toBeVisible();
  await page.keyboard.press("Escape");

  // An existing local concept opens in the reduced form.
  await row.getByRole("button", { name: "Modifier le concept" }).click();
  const edit = page.getByRole("dialog", { name: "Modifier le concept local" });
  await expect(edit.getByLabel("ID concept")).toHaveValue("2000000005");
  await expect(edit.getByLabel("Inclure les descendants")).toHaveCount(0);
});

test("a section's description and a field's help sit behind info icons", async ({ page }) => {
  await openApp(page);
  await page.getByRole("button", { name: "IMPACT", exact: true }).click();
  await page.locator("aside").first().getByRole("button", { name: "Source de données" }).click();

  const description = "Décrivez la source de données utilisée pour l'étude.";
  await expect(page.getByText(description)).toHaveCount(0);
  await page.getByRole("button", { name: "À propos de cette section" }).hover();
  await expect(page.getByRole("tooltip")).toContainText(description);

  // Keyboard focus opens a field's help too.
  await page.getByRole("button", { name: "À propos de ce champ" }).first().focus();
  await expect(page.getByRole("tooltip").filter({ hasText: "Monocentrique" })).toBeVisible();
});

test("badges: added in the edit dialog, suggested on another protocol, filtered on", async ({ page }) => {
  await openApp(page);
  const impact = page.getByRole("button", { name: "IMPACT", exact: true });
  await expect(impact.getByTestId("badge-strip")).toContainText("ICU");

  // A second protocol: the example's badges are offered in one click, a new one is typed.
  await createProtocol(page);
  await page.getByRole("button", { name: "Retour aux protocoles" }).first().click();
  const fresh = page.getByRole("button", { name: "ESSAI", exact: true });
  await fresh.getByRole("button", { name: "Actions" }).click();
  await page.getByRole("menuitem", { name: "Modifier" }).click();
  const dialog = page.getByRole("dialog", { name: "Modifier le protocole" });
  // The badges are with the status and the version, in Metadata.
  await dialog.getByRole("tab", { name: "Métadonnées" }).click();
  await dialog.getByRole("button", { name: "Ajouter « ICU »" }).click();
  await dialog.getByLabel("Badges").fill("Sepsis");
  await dialog.getByLabel("Badges").press("Enter");
  await dialog.getByLabel("Badges").fill("sepsis");
  await expect(dialog.getByText("Ce protocole a déjà ce badge.")).toBeVisible();
  await dialog.getByLabel("Badges").fill("");
  await dialog.getByRole("button", { name: "Enregistrer" }).click();
  await expect(fresh.getByTestId("badge-strip")).toHaveText(/ICU\s*Sepsis/);

  // The filter button lists the badges in use.
  await page.getByRole("button", { name: "Filtres" }).click();
  await page.getByRole("menuitemcheckbox", { name: "Sepsis" }).click();
  await page.keyboard.press("Escape");
  await expect(fresh).toBeVisible();
  await expect(impact).toHaveCount(0);
});

test("badge categories: a category then a value, one value of an exclusive one, two-tone chips, grouped filter", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem(
      "linkr-sd-badge-categories",
      JSON.stringify({
        version: 1,
        categories: [
          { id: "c-phase", name: { fr: "Phase", en: "Phase" }, color: "violet", exclusive: true },
          { id: "c-specialty", name: { fr: "Spécialité", en: "Specialty" }, color: "green", exclusive: false },
        ],
      }),
    );
  });
  await openApp(page);
  const impact = page.getByRole("button", { name: "IMPACT", exact: true });
  await impact.getByRole("button", { name: "Actions" }).click();
  await page.getByRole("menuitem", { name: "Modifier" }).click();
  const dialog = page.getByRole("dialog", { name: "Modifier le protocole" });
  await dialog.getByRole("tab", { name: "Métadonnées" }).click();

  // Pick the category, type the value: the badge takes the category's prefix.
  await dialog.getByRole("combobox", { name: "Catégorie du badge" }).click();
  await page.getByRole("option", { name: "Phase" }).click();
  await expect(dialog.getByRole("button", { name: "Couleur du badge" })).toHaveCount(0);
  await dialog.getByLabel("Badges").fill("II");
  await dialog.getByLabel("Badges").press("Enter");
  const attached = dialog.getByTestId("badge-attached");
  await expect(attached.locator('[data-badge-category="Phase"]')).toContainText("II");

  // Phase is exclusive: a second value replaces the first, and says so before.
  await dialog.getByLabel("Badges").fill("III");
  await expect(dialog.getByText("Remplacera « II »")).toBeVisible();
  await dialog.getByLabel("Badges").press("Enter");
  await expect(attached.locator('[data-badge-category="Phase"]')).toHaveCount(1);
  await expect(attached.locator('[data-badge-category="Phase"]')).toContainText("III");

  // Free text still works, a prefix in the other language included.
  await dialog.getByRole("combobox", { name: "Catégorie du badge" }).click();
  await page.getByRole("option", { name: "Sans catégorie" }).click();
  await dialog.getByLabel("Badges").fill("Specialty::Cardiology");
  await dialog.getByLabel("Badges").press("Enter");
  await expect(attached.locator('[data-badge-category="Spécialité"]')).toContainText("Cardiology");
  await dialog.getByRole("button", { name: "Enregistrer" }).click();

  // The card shows them two-tone, in the page's language.
  const strip = impact.getByTestId("badge-strip");
  await expect(strip.locator('[data-badge-category="Phase"]')).toContainText("III");
  await expect(strip.locator('[data-badge-category="Spécialité"]')).toContainText("Cardiology");

  // The filter groups the values under their category, then the others.
  await createProtocol(page);
  await page.getByRole("button", { name: "Retour aux protocoles" }).first().click();
  await page.getByRole("button", { name: "Filtres" }).click();
  const filters = page.getByRole("dialog");
  await expect(filters.getByText("Phase", { exact: true })).toBeVisible();
  await expect(filters.getByText("Sans catégorie", { exact: true })).toBeVisible();
  await filters.getByRole("menuitemcheckbox", { name: "III" }).click();
  await page.keyboard.press("Escape");
  await expect(impact).toBeVisible();
  await expect(page.getByRole("button", { name: "ESSAI", exact: true })).toHaveCount(0);
});

test("version: major, minor and patch buttons show the version they give", async ({ page }) => {
  await openApp(page);
  await page.getByRole("button", { name: "IMPACT", exact: true }).click();
  await page.locator("aside").first().getByRole("button", { name: "Informations générales" }).click();
  await page.getByRole("button", { name: "Lecture" }).or(page.getByRole("button", { name: "Modifier" })).first().waitFor();
  const version = page.getByRole("textbox", { name: "Version" });
  if (!(await version.isVisible())) await page.getByRole("banner").getByRole("button", { name: "Modifier" }).click();
  await expect(version).toHaveValue("1.0.2");
  await page.getByRole("button", { name: /Mineur\s*1\.1\.0/ }).click();
  await expect(version).toHaveValue("1.1.0");
  await page.getByRole("button", { name: /Patch\s*1\.1\.1/ }).click();
  await page.getByRole("button", { name: /Majeur\s*2\.0\.0/ }).click();
  await expect(version).toHaveValue("2.0.0");
});

test("a protocol opens on its Summary: README and to-do list side by side, licence, tasks and notes", async ({ page }) => {
  await openApp(page);
  await page.getByRole("button", { name: "IMPACT", exact: true }).click();
  await expect(page).toHaveURL(/\/protocols\/[0-9a-f]+\/summary$/);
  const nav = page.locator("aside").first();
  await expect(nav.getByRole("button", { name: "Résumé" })).toHaveAttribute("aria-current", "page");
  // Its name and description on top, as a Linkr project's.
  await expect(page.getByRole("heading", { name: "IMPACT", level: 2 })).toBeVisible();
  await expect(page.getByText("Template par défaut · v1.1.1")).toBeVisible();

  // Tasks: added in edit mode, then ticked from the overview.
  await page.getByRole("tab", { name: "Tâches" }).click();
  await page.getByRole("textbox", { name: "Nouvelle tâche…" }).fill("Soumettre au CSE");
  await page.keyboard.press("Enter");
  await page.getByRole("textbox", { name: "Nouvelle tâche…" }).fill("Écrire le README");
  await page.getByRole("button", { name: "Ajouter", exact: true }).click();
  await page.getByRole("textbox", { name: "Notes" }).fill("Réunion du 12 décembre");
  // The README, as Linkr's: read by default; Edit shows the text beside its rendering, Save keeps it.
  await page.getByRole("tab", { name: "Readme" }).click();
  const readme = page.getByRole("region", { name: "Readme" });
  // In each language, as Linkr's: the app's one shown, the one written named while editing.
  await expect(readme).toContainText("Le protocole d'exemple de Study Designer");
  await readme.getByRole("button", { name: "Modifier" }).click();
  await expect(readme.getByText("Version française du README")).toBeVisible();
  await readme.getByRole("textbox", { name: "Readme" }).fill("## Pourquoi\n\nPrédire la mortalité.");
  await expect(readme.getByTestId("markdown-split-preview").getByRole("heading", { name: "Pourquoi" })).toBeVisible();
  await readme.getByRole("button", { name: "Enregistrer" }).click();
  await expect(readme.getByRole("textbox", { name: "Readme" })).toHaveCount(0);
  await expect(readme.getByRole("heading", { name: "Pourquoi" })).toBeVisible();

  await page.getByRole("tab", { name: "Vue d'ensemble" }).click();
  await expect(page.getByRole("heading", { name: "Pourquoi" })).toBeVisible();
  const todo = page.getByRole("region", { name: "À faire" });
  await todo.getByRole("checkbox", { name: "Soumettre au CSE" }).click();
  await expect(todo.getByRole("checkbox", { name: "Soumettre au CSE" })).toHaveAttribute("aria-checked", "true");
  await expect(todo).toContainText("1/2 (50 %)");

  // The licence, as Linkr's: chosen among cards, then read with Change and Remove.
  await page.getByRole("tab", { name: "Licence" }).click();
  await page.getByRole("button", { name: "Choisir une licence" }).click();
  await page.getByRole("radio", { name: /Creative Commons Attribution 4\.0/ }).click();
  // As Linkr: the chosen licence opens with its official text in the editor, kept on Save.
  const licenseText = page.getByRole("textbox", { name: "Texte de la licence" });
  await expect(licenseText).toHaveValue(/Attribution 4\.0 International/);
  await expect(page.getByLabel("Nom de la licence")).toBeDisabled();
  await licenseText.press("ControlOrMeta+End");
  await licenseText.pressSequentially("\n\nNote du CHU.");
  await page.getByRole("region", { name: "Licence" }).getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByText("Creative Commons Attribution 4.0", { exact: false }).first()).toBeVisible();
  await expect(page.getByText("Note du CHU.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Lire le texte de la licence" })).toHaveAttribute("href", "https://creativecommons.org/licenses/by/4.0/deed.fr");
  await expect(page.getByRole("region", { name: "Licence" }).getByRole("button", { name: "Changer", exact: true })).toBeVisible();
  // Edit reopens it.
  await page.getByRole("region", { name: "Licence" }).getByRole("button", { name: "Modifier", exact: true }).click();
  await expect(licenseText).toHaveValue(/Note du CHU\./);
  await page.getByRole("region", { name: "Licence" }).getByRole("button", { name: "Annuler" }).click();

  // Kept on reload.
  await page.reload();
  await page.getByRole("tab", { name: "Tâches" }).click();
  await expect(page.getByRole("textbox", { name: "Notes" })).toHaveValue("Réunion du 12 décembre");
});

test("settings: the Study Designer's one organization, users and roles waiting for the server mode", async ({ page }) => {
  await page.goto("/settings?tab=organization");
  await waitForIsland(page, "SettingsApp");
  await expect(page.getByText("Aucune organisation")).toBeVisible();
  await page.getByRole("button", { name: "Définir l'organisation" }).click();
  const dialog = page.getByRole("dialog", { name: "Organisation" });
  await dialog.getByRole("textbox", { name: "Nom", exact: true }).fill("CHU de Rennes");
  await dialog.getByRole("button", { name: "Créer" }).click();
  await expect(page.getByTestId("instance-organization")).toContainText("CHU de Rennes");
  // One only: no second one to add.
  await expect(page.getByRole("button", { name: "Définir l'organisation" })).toHaveCount(0);
  await page.reload();
  await waitForIsland(page, "SettingsApp");
  await expect(page.getByTestId("instance-organization")).toContainText("CHU de Rennes");

  for (const tab of ["Utilisateurs", "Rôles"]) {
    await page.getByRole("tab", { name: tab }).click();
    await expect(page.getByRole("note")).toContainText("Non disponible en mode client seul");
  }
});

test("the Summary page, above the protocols, as a Linkr workspace's", async ({ page }) => {
  // The protocols' page first: a new browser starts with the example protocol.
  await openApp(page);
  await page.goto("/summary");
  await waitForIsland(page, "SummaryApp");
  const nav = page.getByTestId("app-sidebar").getByRole("navigation").first();
  const links = await nav.getByRole("link").allTextContents();
  expect(links.indexOf("Résumé")).toBe(links.indexOf("Protocoles") - 1);
  await expect(page.getByRole("heading", { name: "Study Designer", level: 1 })).toBeVisible();
  // Named and described in its dialog.
  await page.getByRole("button", { name: "Modifier ce Study Designer" }).click();
  const dialog = page.getByRole("dialog", { name: "Modifier ce Study Designer" });
  await dialog.getByRole("textbox", { name: "Nom" }).fill("Recherche CHU");
  await dialog.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByRole("heading", { name: "Recherche CHU", level: 1 })).toBeVisible();
  // The latest items and their counts: the example protocol.
  await expect(page.getByRole("region", { name: "Derniers éléments" }).getByRole("link", { name: /IMPACT/ })).toBeVisible();
  await expect(page.getByTestId("summary-stat").first()).toContainText("2");
  // Its organization, from the settings.
  await expect(page.getByTestId("summary-organization")).toHaveAttribute("href", "/settings?tab=organization");
  await page.reload();
  await waitForIsland(page, "SummaryApp");
  await expect(page.getByRole("heading", { name: "Recherche CHU", level: 1 })).toBeVisible();

  // Its name in each language: the English page shows the French one until it has its own.
  await page.goto("/en/summary");
  await waitForIsland(page, "SummaryApp");
  await expect(page.getByRole("heading", { name: "Recherche CHU", level: 1 })).toBeVisible();
  await page.getByRole("button", { name: "Edit this Study Designer" }).click();
  const english = page.getByRole("dialog", { name: "Edit this Study Designer" });
  await expect(english.getByRole("textbox", { name: "Name" })).toHaveValue("");
  await english.getByRole("textbox", { name: "Name" }).fill("CHU research");
  await english.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("heading", { name: "CHU research", level: 1 })).toBeVisible();
  await page.goto("/summary");
  await waitForIsland(page, "SummaryApp");
  await expect(page.getByRole("heading", { name: "Recherche CHU", level: 1 })).toBeVisible();

  // A protocol renamed in another tab: the Summary follows.
  const other = await page.context().newPage();
  await other.goto("/settings");
  await other.evaluate(() => {
    const state = JSON.parse(localStorage.getItem("linkr-study-designer")!);
    state.projects.find((p: { generalInfo?: { acronym?: string } }) => p.generalInfo?.acronym === "IMPACT").generalInfo.acronym = "IMPACT-2";
    localStorage.setItem("linkr-study-designer", JSON.stringify(state));
  });
  await expect(page.getByRole("region", { name: "Derniers éléments" }).getByRole("link", { name: /IMPACT-2/ })).toBeVisible();
  await other.close();
});

test("settings: the organization card opens its dialog from the keyboard", async ({ page }) => {
  await page.goto("/settings?tab=organization");
  await waitForIsland(page, "SettingsApp");
  await page.getByRole("button", { name: "Définir l'organisation" }).click();
  const dialog = page.getByRole("dialog", { name: "Organisation" });
  await dialog.getByRole("textbox", { name: "Nom", exact: true }).fill("CHU fictif");
  await dialog.getByRole("button", { name: "Créer" }).click();
  await expect(dialog).toBeHidden();
  await page.getByRole("button", { name: "CHU fictif" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog", { name: "Organisation" })).toBeVisible();
});

test("a tab shows a focus ring when the keyboard reaches it, none after a click", async ({ page }) => {
  await page.goto("/settings");
  await waitForIsland(page, "SettingsApp");
  // Linkr's ring: a 3 px box shadow, drawn on a keyboard focus only (ui/tabs.tsx).
  const ring = (name: string) => page.getByRole("tab", { name }).evaluate((el) => / 3px$/.test(getComputedStyle(el).boxShadow.split(/,\s*(?=[a-z]+\()/).find((s) => !/ 0px 0px 0px 0px$/.test(s)) ?? ""));
  await page.getByRole("tab", { name: "Réinitialisation" }).click();
  await expect(page.getByRole("tab", { name: "Réinitialisation" })).toBeFocused();
  await page.waitForTimeout(300); // the trigger's transition
  expect(await ring("Réinitialisation")).toBe(false);
  await page.keyboard.press("ArrowLeft");
  await expect(page.getByRole("tab", { name: "Fonctions" })).toBeFocused();
  await expect.poll(() => ring("Fonctions")).toBe(true);
});
