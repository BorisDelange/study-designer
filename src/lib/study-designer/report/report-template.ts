/**
 * The protocol report's stylesheet and pagination script, taken from the A4
 * report template used for the Rennes CDC feasibility reports (the same design
 * Linkr's cohort and quality reports follow: lib/cohort-report/render-html.ts).
 *
 * Kept verbatim so a fix in the template can be carried over by diffing. Study
 * Designer's only changes:
 * - the logos: Linkr's mark (LINKR_LOGO_SVG, Linkr's own constant) instead of
 *   the CDC and CHU images, sized by the `.rpt-header svg` rule at the end;
 * - the footer line is read from `<body data-footer>` and set as text, not HTML;
 * - the pagination unfolds a rich-text field (`.md`) into its paragraphs, so a
 *   long text flows across pages instead of being one block taller than a page;
 * - `.keep-next` keeps a block with the one after it, like a heading;
 * - in a table, a group heading row (`tr.grp`) moves to the next page with the
 *   row that follows it, and a table or list starts on the next page rather than
 *   leave fewer than three rows at the foot of one (a row and its description
 *   row, `tr.detail`, count as one and are never parted);
 * - a block marked `data-landscape="<key>"` goes on landscape sheets
 *   (`.sheet.landscape`, the CSS named page `landscape`, A4 landscape when
 *   printed); each key starts its own sheet, and the blocks after it return to
 *   portrait on a new sheet;
 * - a block placed on a sheet keeps its section's colour (`--sec`);
 * - the styles after "Study Designer" at the end of REPORT_STYLE;
 * - TOOLTIP_SCRIPT, the anchor timeline's hover tooltip (screen only);
 * - the table of contents' page numbers are found by a selector escaped with
 *   `CSS.escape` (a section id comes from the export's template);
 * - PRINT_SCRIPT, the page's side of printing from a sandboxed frame (print.ts).
 *
 * The script paginates `#source` into A4 `.sheet`s (`#book`), repeats table
 * headers on each page, fills the table of contents' page numbers, then sets
 * `body[data-ready]`; printing waits for that (see print.ts). The exported page's
 * Content-Security-Policy runs these scripts by their hash (export-render.ts).
 */

/** The Linkr mark, inlined so the file stays self-contained (Linkr's LINKR_LOGO_SVG). */
export const LINKR_LOGO_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 88" width="40" height="35" aria-label="Linkr"><defs><linearGradient id="linkr-top" x1="0%" y1="0%" x2="100%" y2="0%"><stop offset="0%" stop-color="#00d4ff"/><stop offset="100%" stop-color="#2196F3"/></linearGradient></defs><polygon points="5.3,0.4 94.7,0.8 49.8,26.6" fill="url(#linkr-top)"/><polygon points="0.9,9.9 45.5,35.4 45.5,86.9" fill="#004578"/><polygon points="98.6,9.7 54.1,35.4 54.1,86.8" fill="#0084d8"/></svg>`;

export const REPORT_STYLE = `
/* ──────────────────────────────────────────────────────────────
   Rapport de faisabilité — feuille de style A4.

   Conçue pour deux sorties à partir du MÊME fichier : lecture à
   l'écran, et impression / export PDF (Cmd+P → Enregistrer en PDF).
   Tout est auto-porté : polices système, aucune requête réseau, le
   rapport doit s'ouvrir identique hors ligne comme pièce jointe.

   Inspirée du rapport de dénombrement du CDC de Brest.
   ────────────────────────────────────────────────────────────── */

:root {
  /* Bleus repris du logo du CDC de Rennes. */
  --blue-950:#0b2545; --blue-900:#123a63; --blue-800:#1a4c7c;
  --blue-700:#1f5e97; --blue-600:#2a72ac; --blue-500:#3d89c4;
  --blue-300:#8fb9d9; --blue-100:#d8e7f3; --blue-050:#eff5fa;
  --cyan-500:#3b8fb5;
  /* Vert du logo : réservé aux accents positifs, jamais au corps. */
  --green-500:#5fa97f; --green-100:#dcefe3;

  --ink:#0f1b2d; --slate-800:#1f2d40; --slate-700:#33445c;
  --slate-600:#47576f; --slate-500:#667892; --slate-400:#8b99ad;
  --slate-300:#cdd7e3; --slate-200:#dde4ec; --slate-100:#eef2f7;
  --slate-050:#f6f8fb;

  --text-primary:var(--ink); --text-secondary:var(--slate-700);
  --text-muted:var(--slate-500); --text-eyebrow-color:var(--cyan-500);
  --text-link:var(--blue-700);
  --surface-card:#fff; --surface-subtle:var(--slate-100);
  --border-default:var(--slate-300);

  --font-sans:'IBM Plex Sans',system-ui,-apple-system,'Segoe UI',
              Helvetica,Arial,sans-serif;
  --font-code:'IBM Plex Mono',ui-monospace,'SFMono-Regular',Menlo,
              Consolas,monospace;

  --fw-medium:500; --fw-semibold:600; --fw-bold:700;
  --lh-body:1.6;
  --ls-heading:-0.01em; --ls-eyebrow:0.14em;
  --fs-sm:14px; --fs-2xs:12px; --fs-lg:22px;
  --bw-thick:2px; --border-accent-w:3px;
  --shadow-sm:0 1px 3px rgba(15,27,45,.08),0 1px 2px rgba(15,27,45,.06);
  --shadow-lg:0 12px 32px rgba(15,27,45,.14);
}

/* ===== Mise en page A4 ===== */
* { margin:0; padding:0; box-sizing:border-box; }

body {
  background:var(--slate-200);
  font-family:var(--font-sans);
  color:var(--text-secondary);
}

/* La feuille : 210mm de large à l'écran, pleine page à l'impression. */
.page {
  width:210mm; min-height:297mm; margin:24px auto; padding:14mm;
  background:#fff; box-shadow:var(--shadow-lg);
}

a { color:var(--text-link); text-decoration:none; }
a:hover { text-decoration:underline; }

/* Chiffres alignés en colonne : indispensable dans les tableaux
   d'effectifs, où l'œil compare des ordres de grandeur. */
.num { font-variant-numeric:tabular-nums; letter-spacing:0.01em; }

/* ===== En-tête / pied de page ===== */
.rpt-header {
  display:flex; align-items:center; justify-content:space-between;
  padding-bottom:10px; margin-bottom:6px;
  border-bottom:2px solid var(--blue-800);
}
.rpt-header .logo-cdc { display:block; height:46px; width:auto; }
.rpt-header .logo-chu { display:block; height:44px; width:auto; }
.rpt-eyebrow {
  font-weight:var(--fw-semibold); font-size:10px;
  letter-spacing:var(--ls-eyebrow); text-transform:uppercase;
  color:var(--cyan-500);
}
.rpt-meta { font-size:9px; color:var(--text-muted); margin-top:2px; }

.rpt-footer {
  display:flex; align-items:center; justify-content:center;
  margin-top:26px; padding-top:8px;
  border-top:1px solid var(--border-default);
  font-size:9px; color:var(--text-muted);
}

/* ===== Contenu ===== */
.rpt h1 {
  font-weight:var(--fw-bold); font-size:26px; line-height:1.15;
  letter-spacing:var(--ls-heading); text-wrap:balance; color:var(--ink);
  margin:22px 0 10px;
}
.rpt h2 {
  font-weight:var(--fw-bold); font-size:var(--fs-lg); color:var(--blue-800);
  letter-spacing:var(--ls-heading); margin:0 0 10px; padding-bottom:8px;
  border-bottom:var(--bw-thick) solid var(--blue-100);
  break-after:avoid;
}
/* h3 = surtitre : petites capitales cyan, pas un titre de section. */
.rpt h3 {
  font-weight:var(--fw-semibold); font-size:var(--fs-2xs);
  color:var(--text-eyebrow-color); text-transform:uppercase;
  letter-spacing:var(--ls-eyebrow); margin:0 0 8px;
  break-after:avoid;
}
.rpt p {
  font-size:var(--fs-sm); line-height:var(--lh-body);
  color:var(--text-secondary); margin:0 0 10px;
  orphans:3; widows:3;
}
.rpt ul, .rpt ol { margin:0 0 10px; padding-left:20px; }
.rpt li {
  font-size:var(--fs-sm); line-height:var(--lh-body);
  color:var(--text-secondary); margin:3px 0;
}
/* Une section peut se couper entre deux pages : l'interdire créait
   de grandes zones blanches dès qu'une section ne tenait pas dans la
   place restante. On protège seulement ce qui perd son sens coupé :
   une figure, une ligne de tableau, un bloc de code, un encadré. */
.rpt section { margin-bottom:26px; }
.rpt .figure { break-inside:avoid; }
.rpt strong { color:var(--slate-800); font-weight:var(--fw-semibold); }

/* ===== Cartes de chiffres clés ===== */
.kpi-grid { display:grid; grid-template-columns:repeat(3,1fr); gap:12px; }
.kpi {
  border:1px solid var(--border-default);
  border-top:var(--border-accent-w) solid var(--blue-700);
  background:var(--surface-card); box-shadow:var(--shadow-sm);
  padding:14px 16px; text-align:center;
}
.kpi-value {
  font-size:26px; font-weight:var(--fw-semibold); color:var(--blue-800);
  line-height:1; letter-spacing:var(--ls-heading);
}
.kpi-value.muted { color:var(--text-muted); }
.kpi-label { font-size:11px; color:var(--text-muted); margin-top:6px; }

/* ===== Tableaux ===== */
/* table-layout:fixed — sans lui, le navigateur dimensionne les
   colonnes sur leur contenu : un libellé long ou un code sans espace
   (CEFE_OBR_CEFE) élargit sa colonne et le tableau déborde de la
   page. En fixed, la largeur est répartie d'après les en-têtes et le
   contenu s'enroule à l'intérieur. */
table.rpt-table {
  width:100%; border-collapse:collapse; table-layout:fixed;
}
/* Les codes et identifiants n'ont pas d'espace où couper : on les
   autorise à se couper n'importe où plutôt que de laisser un mot
   unique imposer sa largeur à toute la colonne. */
/* break-word, pas anywhere : un code ne se coupe que s'il ne rentre
   vraiment pas, et la colonne est dimensionnée pour qu'il rentre.
   \`anywhere\` le coupait dès que c'était possible, donnant
   "CEFE_OBR_CE / FE" sur deux lignes sans nécessité. */
table.rpt-table td { overflow-wrap:break-word; }
/* ...sauf les nombres. "1 180" doit rester "1 180" : son séparateur
   de milliers est une espace, et "34,8" contient une virgule — deux
   points de coupure que le navigateur saisit volontiers, donnant
   "1 1\n80" et "34,\n8". Une colonne numérique ne s'enroule jamais :
   sa largeur est calculée pour son contenu (voir rpt_table). */
table.rpt-table td.num {
  overflow-wrap:normal; word-break:keep-all; white-space:nowrap;
}
/* L'en-tête d'une colonne numérique peut passer à la ligne ENTRE
   deux mots ("LIGNES DE / DONNÉES"), jamais à l'intérieur d'un mot
   ("PATIENT / S"). La largeur de colonne est calculée sur le plus
   long mot de l'en-tête, pas sur l'en-tête entier. */
table.rpt-table th.num {
  overflow-wrap:normal; word-break:keep-all; white-space:normal;
  hyphens:none;
}
/* Filet de sécurité : rien ne dépasse du cadre du tableau, même si
   une colonne se révèle trop étroite pour son en-tête. */
table.rpt-table th, table.rpt-table td { overflow:hidden; }
table.rpt-table thead tr { background:var(--blue-050); }
/* Une ligne de total (un budget) : en gras, sous un filet. */
table.rpt-table tr.total td { font-weight:600; border-top:1.5px solid var(--blue-800); }
table.rpt-table th {
  text-align:left; font-size:10.5px; text-transform:uppercase;
  letter-spacing:0.08em; color:var(--blue-800);
  padding:9px 8px; border-bottom:2px solid var(--blue-300);
  font-weight:var(--fw-semibold); overflow-wrap:anywhere;
  /* Pas de white-space:nowrap : un en-tête insécable élargit sa
     colonne et fait déborder le tableau. Il s'enroule sur deux
     lignes, ce qui est sans conséquence sur une ligne d'en-tête. */
}
table.rpt-table.sortable th { cursor:pointer; user-select:none; }
table.rpt-table th.num, table.rpt-table td.num { text-align:right; }
table.rpt-table td {
  padding:8px 8px; font-size:12px; color:var(--slate-700);
  vertical-align:top;
}
/* Un tableau à nombreuses colonnes (l'inventaire des concepts)
   resserre sa typographie plutôt que de déborder. */
table.rpt-table.dense th { font-size:9.5px; padding:8px 6px; }
table.rpt-table.dense td { font-size:11px; padding:7px 6px; }
table.rpt-table tbody tr { border-bottom:1px solid var(--border-default); }
/* Première colonne = le libellé de la ligne : on l'appuie. */
table.rpt-table td:first-child {
  color:var(--slate-800); font-weight:var(--fw-medium);
}
table.rpt-table .arrow { font-size:9px; color:var(--blue-600); }
.rpt .table-note {
  font-size:11px; color:var(--text-muted); margin-bottom:8px;
}
/* Note de bas de figure : une précaution de lecture (grain retenu,
   seuil de masquage), pas un résultat. Plus petite et plus grise que
   la légende d'un tableau, pour qu'elle ne rivalise pas avec les
   chiffres qu'elle commente. Justification désactivée : sur deux
   lignes, elle ouvrirait des rivières de blanc. */
.rpt .figure-note {
  font-size:9.5px; line-height:1.5; color:var(--slate-400);
  margin:6px 0 0; text-align:left; hyphens:manual;
}
/* La légende ne doit pas être séparée de son tableau par un saut de
   page : on interdit la coupure juste après elle, et on garde les
   premières lignes du tableau avec elle. */
.rpt .table-note { break-after:avoid; }
.table-block { break-before:auto; }
.table-block > table { break-before:avoid; }

/* ===== Graphiques ===== */
.figure-grid {
  display:grid; grid-template-columns:1fr 1fr; gap:18px 22px;
  align-items:start;
}
.figure { break-inside:avoid; margin-bottom:14px; }
.figure svg { display:block; }

/* ===== Flowchart ===== */
.flowchart { margin:4px 0 6px; }
.flowchart svg { display:block; width:100%; height:auto; }

/* ===== Encadrés ===== */
.callout {
  background:var(--blue-050); border:1px solid var(--blue-100);
  padding:14px 16px; break-inside:avoid;
}
.callout p:last-child { margin-bottom:0; }
.callout.warn { background:#fdf6ec; border-color:#f2dcbb; }

/* ===== Blocs de code (SQL) ===== */
.code-block {
  margin:0 0 12px; border:1px solid var(--border-default);
  border-top:var(--border-accent-w) solid var(--blue-700);
  background:var(--slate-050); break-inside:avoid;
}
.code-lang {
  font-size:10px; text-transform:uppercase;
  letter-spacing:var(--ls-eyebrow); color:var(--text-muted);
  padding:5px 12px; border-bottom:1px solid var(--border-default);
}
.code-block pre { margin:0; padding:12px 14px; overflow-x:auto; }
.code-block code, .rpt :not(pre) > code { font-family:var(--font-code); }
.code-block code {
  font-size:12px; line-height:1.55; color:var(--slate-800);
  white-space:pre;
}
.rpt :not(pre) > code {
  font-size:0.9em; background:var(--slate-100);
  border:1px solid var(--border-default); padding:1px 5px;
}

/* ===== Ajouts propres à ce rapport ===== */

/* Bandeau de verdict : trois colonnes, une par question clinique.
   La couleur de la barre supérieure encode la place disponible,
   pas un jugement de valeur sur la question. */
.verdict-grid { display:grid; grid-template-columns:repeat(3,1fr); gap:12px; }
.verdict-card {
  border:1px solid var(--border-default);
  border-top:var(--border-accent-w) solid var(--blue-700);
  background:var(--surface-card); box-shadow:var(--shadow-sm);
  padding:13px 15px; break-inside:avoid;
}
.verdict-card.tight  { border-top-color:var(--slate-400); }
.verdict-card.open   { border-top-color:var(--green-500); }
.verdict-name {
  font-size:15px; font-weight:var(--fw-semibold);
  color:var(--blue-800); letter-spacing:var(--ls-heading);
}
.verdict-count {
  font-family:var(--font-code); font-size:10px; color:var(--text-muted);
  margin:3px 0 7px;
}
.verdict-card p { font-size:12px; line-height:1.55; margin:0; }

/* Étiquette d'état, réutilisée dans les tableaux et les cartes. */
.tag {
  display:inline-block; font-size:9.5px; font-weight:var(--fw-semibold);
  text-transform:uppercase; letter-spacing:0.07em;
  padding:2px 7px; border:1px solid transparent; white-space:nowrap;
}
.tag-open  { background:var(--green-100); color:#2f6b49; border-color:#bcdfc9; }
.tag-tight { background:var(--slate-100); color:var(--slate-600); border-color:var(--slate-300); }
.tag-watch { background:#fdf6ec; color:#8a6414; border-color:#f2dcbb; }

/* Barres de volumétrie bibliographique : comparaison d'ordres de
   grandeur, pas de valeurs exactes — d'où l'absence d'axe. */
.volbar { display:grid; grid-template-columns:150px 1fr 46px; gap:10px;
          align-items:center; margin-bottom:6px; font-size:12.5px; }
/* display:block indispensable : sur un <span> inline, ni la hauteur
   ni la largeur en pourcentage ne s'appliquent — seule la piste grise
   s'affichait, sans remplissage. */
.volbar-track { display:block; background:var(--slate-100);
                height:15px; width:100%; }
.volbar-fill  { display:block; height:15px; background:var(--blue-600);
                min-width:2px; }
.volbar-fill.low { background:var(--green-500); }
.volbar-num { font-family:var(--font-code); font-size:11.5px;
              text-align:right; color:var(--slate-600); }

/* Fiche de sujet : le bloc que le lecteur doit pouvoir détacher. */
.subject {
  border:1px solid var(--border-default);
  border-top:var(--border-accent-w) solid var(--blue-700);
  background:var(--surface-card); box-shadow:var(--shadow-sm);
  padding:16px 18px; margin-bottom:16px; break-inside:avoid;
}
.subject.secondary { border-top-color:var(--slate-400); }
.subject-head {
  display:flex; justify-content:space-between; align-items:baseline;
  gap:12px; margin-bottom:4px; flex-wrap:wrap;
}
.subject-kicker {
  font-family:var(--font-code); font-size:10px;
  letter-spacing:var(--ls-eyebrow); text-transform:uppercase;
  color:var(--cyan-500);
}
.subject h4 {
  font-size:15.5px; font-weight:var(--fw-semibold); color:var(--ink);
  letter-spacing:var(--ls-heading); margin:0 0 8px; line-height:1.3;
}
/* Les axes sont numérotés parce qu'ils se déroulent dans cet ordre :
   le phénotype conditionne la prédiction, pas l'inverse. */
.axis { display:grid; grid-template-columns:52px 1fr; gap:10px;
        padding:7px 0; border-top:1px solid var(--slate-200); }
.axis-n { font-family:var(--font-code); font-size:10px;
          color:var(--blue-600); padding-top:3px; }
.axis p { font-size:12.5px; line-height:1.55; margin:0; }

/* Deux colonnes appui / vigilance, sous une fiche de sujet. */
.twocol { display:grid; grid-template-columns:1fr 1fr; gap:12px; margin-top:12px; }
.minicard { border:1px solid var(--border-default); padding:11px 13px;
            background:var(--slate-050); }
.minicard-h { font-size:10px; text-transform:uppercase;
              letter-spacing:var(--ls-eyebrow); font-weight:var(--fw-semibold);
              margin-bottom:5px; }
.minicard p { font-size:12px; line-height:1.5; margin:0; }

/* Liste de décisions à prendre : libellé court à gauche, action à droite. */
.decision { display:grid; grid-template-columns:104px 1fr; gap:12px;
            padding:8px 0; border-bottom:1px solid var(--slate-200); }
.decision:last-child { border-bottom:none; }
.decision-k { font-size:10px; text-transform:uppercase; font-weight:var(--fw-semibold);
              letter-spacing:0.07em; color:var(--blue-700); padding-top:2px; }
.decision p { font-size:12.5px; line-height:1.55; margin:0; }

/* Références : le lien porte le titre, la revue reste en gris. */
.refs { list-style:none; padding-left:0; }
.refs li { font-size:11.5px; line-height:1.55; margin:0 0 7px;
           padding-left:14px; text-indent:-14px; }
.refs .src { color:var(--text-muted); }



/* ===== Respiration ===== */
/* La feuille d'origine est calibrée pour un rapport de dénombrement,
   dense en tableaux et pauvre en prose. Ce rapport-ci est un texte
   suivi : il lui faut plus d'air entre les blocs, et surtout une
   séparation nette entre un titre et ce qui le précède. */

.rpt h1 { margin:26px 0 16px; line-height:1.2; }

/* Le h2 ouvre une section : beaucoup d'air au-dessus, franchement
   moins en dessous — il doit adhérer à son propre texte, pas au
   paragraphe précédent. */
.rpt h2 { margin:34px 0 14px; padding-bottom:9px; }
.rpt section > h2:first-child { margin-top:0; }

/* Le h3 est un surtitre : même logique, à une échelle plus petite. */
.rpt h3 { margin:22px 0 7px; }
.rpt h2 + h3, .rpt h2 + div > h3:first-child { margin-top:14px; }

.rpt p  { margin:0 0 13px; }
.rpt ul, .rpt ol { margin:0 0 14px; padding-left:22px; }
.rpt li { margin:5px 0; }
.rpt li:last-child { margin-bottom:0; }

.rpt section { margin-bottom:34px; }

/* Les blocs encadrés ne doivent jamais toucher le texte courant. */
.callout      { margin:18px 0; padding:15px 17px; }
.table-block  { margin:16px 0 18px; }
.figure       { margin:16px 0; }
.kpi-grid     { margin:18px 0; }
.verdict-grid { margin:18px 0; }
.subject      { margin:18px 0; padding:18px 20px; }
.rpt .table-note { margin:0 0 9px; }

/* Une ligne de tableau dense reste lisible si elle respire un peu. */
table.rpt-table.dense td { padding:9px 8px; line-height:1.5; }
table.rpt-table.dense th { padding:9px 8px; }

/* ===== Justification ===== */
/* Le texte courant est justifié. La césure automatique est
   indispensable : sans elle, une colonne de 180 mm en français —
   langue à mots longs — ouvre des rivières de blanc entre les mots.
   \`lang="fr"\` sur <html> fournit le dictionnaire de césure. */
.rpt p,
.rpt li,
.callout p,
.subject > p,
.axis p,
.decision p,
.minicard p,
.verdict-card p {
  text-align:justify;
  hyphens:auto;
  -webkit-hyphens:auto;
  /* Garde-fou : on tolère au plus deux césures consécutives, et on
     n'en place pas à moins de 3 caractères d'un bord de ligne. */
  hyphenate-limit-chars:6 3 3;
  hyphenate-limit-lines:2;
}

/* Restent alignés à gauche : ce qui se lit en diagonale plutôt qu'en
   phrases — cellules de tableau, notes, libellés, et tout texte court
   où la justification créerait des espacements absurdes. */
.rpt .figure-note,
.rpt .table-note,
table.rpt-table th,
table.rpt-table td,
table.rpt-table td p,
.refs li,
.volbar,
.kpi-label,
.subject-kicker,
.minicard-h,
.decision-k,
.rpt-meta {
  text-align:left;
  hyphens:none;
  -webkit-hyphens:none;
}

/* ===== Ajouts divers ===== */
.flowchart svg text { font-family:var(--font-sans); }
.subject .axis ul li { font-size:12.5px; line-height:1.55; }
.ext { font-size:0.8em; margin-left:2px; color:var(--blue-500); }

/* ===== Pagination (version feuilletée) ===== */
@page { size:A4; margin:0; }
html, body { margin:0; padding:0; }
body { -webkit-print-color-adjust:exact; print-color-adjust:exact; }
/* Sans JavaScript (webmail, aperçu sécurisé) : le document reste lisible,
   en lecture continue sur une seule feuille. La pagination ne s'applique
   que si le script a pu s'exécuter jusqu'au bout (classe .paged). */
#source {
  width:210mm; max-width:calc(100% - 24px); margin:24px auto; padding:14mm;
  background:#fff; box-shadow:var(--shadow-lg);
}
#source .cover { padding:18mm 0 20mm; margin-bottom:10mm; border-bottom:2px solid var(--blue-100); }
#source .toc-dots, #source .toc-pg { display:none; }
#source .rpt-footer { margin-top:26px; }
body.paged #source { display:none; }
/* Pendant le calcul, les feuilles sont mises en page hors de l'écran
   (display:none empêcherait toute mesure de hauteur). */
body:not(.paged) #book { position:absolute; left:-10000px; top:0; visibility:hidden; }
#book { padding:18mm 0 12mm; }
.sheet {
  position:relative; width:210mm; height:297mm; margin:0 auto 10mm;
  padding:12mm 14mm 0; background:#fff; box-shadow:var(--shadow-lg);
  display:flex; flex-direction:column; overflow:hidden; overflow-anchor:none;
}
.sheet > .rpt-header { flex:none; }
.sheet-body { flex:1; min-height:0; overflow:hidden; overflow-anchor:none;
  display:flow-root; padding-top:4mm; padding-bottom:2mm; }
.sheet-body > :first-child { margin-top:0 !important; }
.sheet-body > .sec-start:not(:first-child) { margin-top:10mm; }
.sheet-foot {
  flex:none; height:12mm; display:flex; align-items:center; justify-content:space-between;
  border-top:1px solid var(--border-default); font-size:8.5px; color:var(--text-muted);
}
.sheet-foot .pg {
  display:inline-flex; align-items:center; justify-content:center;
  height:5.5mm; min-width:5.5mm; padding:0 2mm; border-radius:999px;
  background:var(--blue-800); color:#fff; font-weight:600; font-size:8.5px;
  font-variant-numeric:tabular-nums;
}
/* Page de garde : titre et sommaire centrés, seuls sur la première feuille. */
.sheet-body > .cover { height:100%; }
.cover {
  display:flex; flex-direction:column; align-items:center; justify-content:center;
  text-align:center; padding:0 10mm;
}
.cover-eyebrow {
  font-size:11px; font-weight:var(--fw-semibold); letter-spacing:var(--ls-eyebrow);
  text-transform:uppercase; color:var(--cyan-500); margin-bottom:14px;
}
.rpt .cover h1 { font-size:34px; line-height:1.15; margin:0 0 10px; text-wrap:balance; }
.rpt .cover .cover-sub { font-size:19px; color:var(--blue-800); font-weight:var(--fw-medium);
  margin:0 0 14px; text-align:center; }
.rpt .cover .cover-who { font-size:13px; color:var(--text-muted); margin:0; text-align:center; }
.rpt .cover .cover-desc { font-size:13.5px; line-height:1.55; color:var(--text); max-width:130mm;
  margin:0 0 14px; text-align:center; white-space:pre-line; text-wrap:pretty; }
.cover-rule { width:60px; height:3px; background:var(--blue-700); margin:30px 0 34px; }
.toc { width:100%; max-width:150mm; text-align:left; }
.toc-title {
  font-size:11px; font-weight:var(--fw-semibold); letter-spacing:var(--ls-eyebrow);
  text-transform:uppercase; color:var(--cyan-500); text-align:center; margin-bottom:12px;
}
.toc ol { list-style:none; padding:0; margin:0; border-top:1px solid var(--slate-300); }
.toc li { margin:0; border-bottom:1px solid var(--slate-200); }
.toc a { display:flex; align-items:baseline; gap:12px; padding:11px 4px; color:var(--slate-800); font-size:14px; }
.toc a:hover { text-decoration:none; background:var(--blue-050); }
.toc .toc-n { font-family:var(--font-code); font-size:12px; color:var(--blue-600); width:16px; flex:none; }
.toc .toc-t { font-weight:var(--fw-medium); }
.toc .toc-dots { flex:1; min-width:12px; border-bottom:1px dotted var(--slate-300); transform:translateY(-4px); }
.toc .toc-pg { font-variant-numeric:tabular-nums; color:var(--blue-800); font-weight:var(--fw-semibold); font-size:13px; }
.rpt .cover .cover-meta { margin:40px 0 0; font-size:10.5px; line-height:1.7; color:var(--text-muted); text-align:center; }
/* Suite d'un tableau ou d'une liste coupé : pas de marge au-dessus. */
.sheet-body > .cont { margin-top:0; }

@media print {
  body { background:#fff; }
  #book { padding:0; zoom:1 !important; }
  #source { box-shadow:none; margin:0; padding:12mm 14mm; width:auto; max-width:none; }
  .sheet { margin:0; box-shadow:none; break-after:page; }
  .sheet:last-child { break-after:auto; }
  .verdict-card, .subject, .minicard, .kpi { box-shadow:none; }
}

/* ===== Study Designer ===== */
.rpt-header svg { display:block; height:40px; width:auto; }
.rpt-brand { display:flex; align-items:center; gap:10px; }
.rpt-brand-name { font-weight:var(--fw-semibold); font-size:13px; color:var(--blue-800); letter-spacing:var(--ls-heading); }
.field-grid { display:grid; grid-template-columns:1fr 1fr; gap:0 22px; margin:14px 0 18px; }
.field { display:grid; grid-template-columns:118px 1fr; gap:10px; padding:7px 0; border-bottom:1px solid var(--slate-200); }
.field-k { font-size:10px; text-transform:uppercase; font-weight:var(--fw-semibold); letter-spacing:0.07em; color:var(--blue-700); padding-top:2px; }
.field-v { font-size:12.5px; line-height:1.5; color:var(--slate-800); }
.crit-tree, .crit-tree ul { list-style:none; padding-left:0; }
.crit-tree ul { padding-left:18px; border-left:2px solid var(--blue-100); margin:4px 0 6px 4px; }
.crit-tree li { margin:4px 0; }
.crit-op { display:inline-block; font-family:var(--font-code); font-size:9.5px; font-weight:var(--fw-semibold); color:var(--blue-700); background:var(--blue-050); border:1px solid var(--blue-100); padding:0 5px; margin-right:6px; }
.crit-not { color:#8a1c1c; background:#fdecec; border-color:#f3c7c7; }
.crit-off { color:var(--slate-400); text-decoration:line-through; }
.md > :last-child { margin-bottom:0; }
.gantt { margin:14px 0 18px; }
.gantt-row { display:grid; grid-template-columns:150px 1fr; gap:10px; align-items:center; margin-bottom:6px; font-size:12px; color:var(--slate-800); }
.gantt-name { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.gantt-track { position:relative; height:14px; background:var(--slate-100); border-radius:3px; }
.gantt-bar { position:absolute; top:0; height:14px; min-width:3px; border-radius:3px; }
.gantt-axis { display:grid; grid-template-columns:150px 1fr; gap:10px; margin-top:4px; }
.gantt-ticks { position:relative; height:14px; border-top:1px solid var(--slate-300); }
.gantt-tick { position:absolute; top:0; height:4px; border-left:1px solid var(--slate-400); }
.gantt-tick span { position:absolute; top:4px; transform:translateX(-50%); font-size:9px; color:var(--text-muted); white-space:nowrap; }

/* Section headings: the section's icon in a square of its sidebar group's colour (--sec). */
.rpt h2 { display:flex; align-items:center; gap:10px; border-bottom-color:color-mix(in srgb, var(--sec, var(--blue-700)) 25%, white); }
.h2-ic { display:inline-flex; align-items:center; justify-content:center; flex:none; width:30px; height:30px; border-radius:8px;
  color:var(--sec, var(--blue-700)); background:color-mix(in srgb, var(--sec, var(--blue-700)) 12%, white); }
.rpt section h3 { color:color-mix(in srgb, var(--sec, var(--cyan-500)) 80%, black); }
.toc .toc-ic { display:inline-flex; width:16px; flex:none; transform:translateY(2px); }
.toc a { gap:10px; padding:8px 4px; font-size:13.5px; }
/* A long table of contents tightens so the cover stays one page. */
.toc.toc-long a { padding:5px 4px; font-size:12.5px; }
.toc.toc-long .toc-pg { font-size:12px; }
.toc.toc-xlong a { padding:3px 4px; font-size:11.5px; }
.rpt .cover:has(.toc-long) .cover-rule { margin:20px 0 22px; }
.rpt .cover:has(.toc-long) .cover-meta { margin-top:18px; }

/* The study at a glance, after the cover. */
.identity { margin:0 0 30px; padding:16px 18px 6px; border:1px solid var(--slate-200); border-radius:10px; background:var(--slate-050); }
.identity-title { font-size:11px; font-weight:var(--fw-semibold); letter-spacing:var(--ls-eyebrow); text-transform:uppercase; color:var(--cyan-500); margin-bottom:10px; }
.fact-grid { display:grid; grid-template-columns:1fr 1fr; gap:0 22px; }
.fact { display:flex; gap:10px; align-items:flex-start; padding:8px 0 10px; border-top:1px solid var(--slate-200); }
.fact-grid .fact:nth-child(-n+2) { border-top:none; }
.fact-ic { display:inline-flex; align-items:center; justify-content:center; flex:none; width:26px; height:26px; border-radius:7px; background:var(--blue-050); color:var(--blue-700); }
.fact-k { font-size:9.5px; text-transform:uppercase; font-weight:var(--fw-semibold); letter-spacing:0.07em; color:var(--slate-500); }
.fact-v { font-size:12.5px; line-height:1.45; color:var(--slate-800); margin-top:1px; }

/* Cover badges, in the app's badge colours. */
.cover-badges { display:flex; flex-wrap:wrap; justify-content:center; gap:6px; margin:0 0 14px; }
.badge { display:inline-block; font-size:10.5px; font-weight:var(--fw-medium); padding:2px 9px; border-radius:999px; border:1px solid; }
.badge-blue { color:#1d4ed8; background:#eff6ff; border-color:#bfdbfe; }
.badge-red { color:#b91c1c; background:#fef2f2; border-color:#fecaca; }
.badge-green { color:#15803d; background:#f0fdf4; border-color:#bbf7d0; }
.badge-violet { color:#6d28d9; background:#f5f3ff; border-color:#ddd6fe; }
.badge-amber { color:#b45309; background:#fffbeb; border-color:#fde68a; }
.badge-rose { color:#be123c; background:#fff1f2; border-color:#fecdd3; }
.badge-cyan { color:#0e7490; background:#ecfeff; border-color:#a5f3fc; }
.badge-slate { color:#334155; background:#f8fafc; border-color:#e2e8f0; }
/* A badge of a category (Phase::III): the category in the colour's tint, the value on white. */
.badge-scoped { display:inline-flex; padding:0; overflow:hidden; }
.badge-scoped > span { padding:2px 9px; }
.badge-scoped .badge-value { background:#fff; border-left:1px solid; border-color:inherit; }

/* Authors: cards, two a row. */
.author-grid { display:grid; grid-template-columns:1fr 1fr; gap:10px; margin:14px 0 10px; break-inside:avoid; }
.author { border:1px solid var(--slate-200); border-left:3px solid var(--sec, var(--blue-700)); border-radius:6px; padding:10px 12px; background:#fff; }
.author-name { font-size:13.5px; font-weight:var(--fw-semibold); color:var(--ink); }
.author-role { font-size:11px; font-weight:var(--fw-medium); color:var(--sec, var(--blue-700)); margin-top:1px; }
.author-sub { font-size:11.5px; color:var(--slate-600); margin-top:3px; line-height:1.4; }
.author-affiliation { font-size:11px; color:var(--slate-500); margin-top:2px; line-height:1.35; }
.author-contact { font-size:10.5px; color:var(--slate-500); margin-top:5px; line-height:1.5; }
.author-contact svg { display:inline; vertical-align:-1px; }
.orcid { font-size:8.5px; font-weight:var(--fw-semibold); color:#5a8a1f; letter-spacing:0.04em; }

/* Primary objective. */
.callout-primary { border:1px solid color-mix(in srgb, var(--sec) 30%, white); border-left:4px solid var(--sec); background:color-mix(in srgb, var(--sec) 6%, white); border-radius:6px; }
.callout-k { display:flex; align-items:center; gap:6px; font-size:10.5px; font-weight:var(--fw-semibold); text-transform:uppercase; letter-spacing:0.1em; color:color-mix(in srgb, var(--sec) 80%, black); margin:0 0 5px; }
.callout-k svg { flex:none; }
.field { margin:0 0 14px; }
.field-k { font-size:11.5px; font-weight:var(--fw-semibold); color:color-mix(in srgb, var(--sec) 80%, black); margin:0 0 4px; }
.field p { margin:0; }
/* Study Designer: a table takes the page's width, its label above it. */
.field.field-table { display:block; }
.md-compact + .callout-k { margin-top:12px; }
.md-compact > * { margin-bottom:6px !important; }
.md-compact > :last-child { margin-bottom:0 !important; }
.md-compact p, .md-compact li { font-size:12.5px; line-height:1.55; }
.num-list li::marker { color:var(--sec); font-weight:var(--fw-semibold); }

/* Criteria: a sentence per group, its criteria below, inclusion and exclusion tinted. */
.crit-root { font-size:13px; color:var(--slate-700); margin:6px 0 8px !important; }
.crit-head { font-size:13px; margin:14px 0 6px !important; padding:6px 10px; border-radius:6px; background:color-mix(in srgb, var(--sec) 8%, white); border-left:3px solid var(--sec); }
.crit-head.crit-block-out { background:#fdf2f2; border-left-color:#e05252; }
.crit-how { color:var(--slate-500); font-size:12px; }
.crit-tree.crit-block { margin-left:14px; padding-left:12px; border-left:2px solid color-mix(in srgb, var(--sec) 25%, white); }
.crit-tree.crit-block.crit-block-out { border-left-color:#f3c7c7; }
.crit-tree li { font-size:12.5px; position:relative; padding-left:14px; }
.crit-tree li::before { content:""; position:absolute; left:2px; top:0.62em; width:5px; height:5px; border-radius:50%; background:var(--sec, var(--blue-600)); }

/* Cells: a second, smaller line, and codes. */
.cell-sub { font-size:10px; line-height:1.4; color:var(--slate-500); font-weight:400; margin-top:2px; }
.cell-sub-inline { font-size:10px; color:var(--slate-500); font-weight:400; }
table.rpt-table code, .cell-sub code { font-family:var(--font-code); font-size:9.5px; background:var(--slate-100); border:none; padding:0 3px; }
.nowrap { white-space:nowrap; }
table.rpt-table td .md-compact p { font-size:11px; }

/* Time anchors: the figures, then the anchors with their colour. */
.tl-figure { margin:10px 0 6px; padding:10px 10px 6px; border:1px solid var(--slate-200); border-radius:8px; }
.tl-figure svg text { font-family:var(--font-sans); }
.anchor-list { list-style:none; padding-left:0 !important; display:grid; grid-template-columns:1fr 1fr; gap:4px 20px; margin-top:10px !important; }
.anchor-list li { display:flex; gap:8px; align-items:flex-start; font-size:12px; margin:2px 0; }
.anchor-list .dot { flex:none; width:10px; height:10px; border-radius:3px; margin-top:4px; }
.anchor-kind { font-size:10px; color:var(--slate-500); }

/* Phases: a card each, in its colour. */
.phase { border-left:4px solid var(--phase); background:color-mix(in srgb, var(--phase) 6%, white); border-radius:0 6px 6px 0; padding:8px 12px; margin:8px 0; break-inside:avoid; }
.phase-head { display:flex; justify-content:space-between; align-items:baseline; gap:12px; font-size:13px; color:var(--ink); }
.phase-dates { font-size:11px; color:var(--slate-500); white-space:nowrap; }
.phase .md-compact { margin-top:4px; }

/* Analyses: the kicker in the section's colour. */
.subject { border-top-color:var(--sec); border-radius:6px; }
.subject.secondary { border-top-color:color-mix(in srgb, var(--sec) 45%, white); }
.subject-kicker { color:color-mix(in srgb, var(--sec) 80%, black); }

/* Variables: one row each, as compact as stays readable (a protocol may have a hundred). */
.vars table.rpt-table.dense td { padding:5px 6px; font-size:10.5px; line-height:1.35; }
.vars table.rpt-table.dense th { padding:6px 6px; font-size:8.5px; }
.vars .cell-sub { font-size:9.5px; margin-top:1px; }

/* The anchor timeline's names cut short, in full under their figure. */
.rpt .tl-notes { list-style:none; padding:6px 4px 0 !important; margin:4px 0 0 !important; border-top:1px solid var(--slate-200);
  columns:2; column-gap:20px; }
.rpt .tl-notes li { font-size:9.5px; line-height:1.4; color:var(--slate-600); margin:0 0 2px; break-inside:avoid; text-align:left; hyphens:none; }
.sheet.landscape .tl-notes { columns:3; }
.tl-ref { display:inline-block; min-width:16px; margin-right:6px; font-weight:var(--fw-semibold); color:var(--slate-800); font-variant-numeric:tabular-nums; }

/* A row's description on a full-width row under it, so the other columns stay narrow. */
table.rpt-table tbody tr.has-detail { border-bottom:none; }
table.rpt-table tr.detail td, table.rpt-table tr.detail td:first-child {
  padding-top:0 !important; padding-left:14px !important; font-size:9.5px !important; line-height:1.4 !important;
  font-weight:400; color:var(--slate-500); }
.annex tr.detail td { padding-left:10px !important; }

/* Landscape sheets: a wide element on A4 landscape pages of its own (the named page
   "landscape", which Chromium prints at its own size). */
@page landscape { size:A4 landscape; margin:0; }
.sheet.landscape { width:297mm; height:210mm; page:landscape; }

/* The anchor timeline's tooltip, on screen only. */
.tl-figure [data-tip] { cursor:default; }
.tl-figure .tl-row:hover .tl-bar { filter:brightness(0.88); }
.rpt-tip { position:fixed; z-index:20; pointer-events:none; max-width:320px; padding:7px 10px;
  background:#0f172a; color:#fff; border-radius:8px; box-shadow:0 8px 24px rgba(15,23,42,.28);
  font:11px/1.45 var(--font-sans); }
.rpt-tip table { border-collapse:collapse; }
.rpt-tip td { padding:1px 0; vertical-align:top; }
.rpt-tip td:first-child { padding-right:10px; color:#cbd5e1; white-space:nowrap; }
.rpt-tip td:last-child { font-weight:500; overflow-wrap:anywhere; }
@media print { .rpt-tip { display:none !important; } }

/* Appendix: compact, a heading row per set. */
.annex table.rpt-table.dense th { font-size:8.5px; padding:5px 5px; }
.annex table.rpt-table.dense td { font-size:9.5px; padding:3px 5px; line-height:1.35; }
.annex table.rpt-table td:first-child { font-weight:400; color:var(--slate-600); }
.annex tr.grp td { background:var(--slate-100); padding:5px 6px !important; font-size:10.5px !important; color:var(--ink) !important; }
.flag { display:inline-block; font-size:8.5px; padding:0 4px; margin:0 2px 1px 0; border-radius:3px; background:var(--blue-050); color:var(--blue-700); white-space:nowrap; }
.flag-out { background:#fdecec; color:#a32020; }
`;

export const PAGINATE_SCRIPT = `/* Study Designer: the footer line comes from the report, not a constant; in an export, its footer's text. */
const FOOTER_TEXT = document.body.dataset.footer || (document.querySelector("#source .rpt-footer")?.textContent || "").trim();
/* Study Designer: an export asked with its sections on new pages says so on its body. */
const SECTION_BREAK = document.body.dataset.sectionBreak === "1";

/* Study Designer: the orientation of the sheets newSheet makes, set by the blocks placed. */
let landscapeNow = false;

function newSheet(book) {
  const s = document.createElement("section");
  s.className = landscapeNow ? "sheet landscape" : "sheet";
  /* Study Designer: an export without the report's header has none on its sheets. */
  const header = document.querySelector("#source .rpt-header");
  if (header) s.appendChild(header.cloneNode(true));
  const body = document.createElement("div");
  body.className = "sheet-body rpt";
  s.appendChild(body);
  const foot = document.createElement("div");
  foot.className = "sheet-foot";
  const label = document.createElement("span");
  label.textContent = FOOTER_TEXT;
  const pg = document.createElement("span");
  pg.className = "pg";
  foot.append(label, pg);
  s.appendChild(foot);
  book.appendChild(s);
  return body;
}

/* Blocs à ne jamais séparer de ce qui les suit : titres, légendes,
   et phrases d'introduction terminées par « : ». */
const keepNext = n =>
  n.matches("h1, h2, h3, .table-note, .keep-next") ||
  (n.tagName === "P" && /:\\s*$/.test(n.textContent.trim()));

/* Blocs sécables : listes (par élément) et tableaux (par ligne,
   en-tête répété sur chaque page). */
function splitter(el) {
  if (el.matches("ul, ol")) {
    return {
      units: [...el.children].map(c => [c]),
      make: first => { const c = el.cloneNode(false); if (!first) c.classList.add("cont"); return [c, c]; },
      tail: null,
    };
  }
  if (el.matches(".table-block") && el.querySelector("tbody tr")) {
    /* Study Designer: a unit is a row with its description row (tr.detail), never parted. */
    const units = [];
    el.querySelectorAll("tbody tr").forEach(r => {
      if (r.classList.contains("detail") && units.length) units[units.length - 1].push(r);
      else units.push([r]);
    });
    const note = el.querySelector(":scope > .figure-note");
    return {
      units,
      make: first => {
        const c = el.cloneNode(true);
        c.querySelectorAll("tbody tr").forEach(r => r.remove());
        c.querySelector(":scope > .figure-note")?.remove();
        if (!first) { c.querySelector(":scope > .table-note")?.remove(); c.classList.add("cont"); }
        return [c, c.querySelector("tbody")];
      },
      tail: note,
    };
  }
  return null;
}

async function paginate() {
  if (document.fonts) await document.fonts.ready;
  const book = document.getElementById("book");
  book.innerHTML = "";
  let body = newSheet(book);
  const overflows = () => body.scrollHeight > body.clientHeight + 1;

  // Liste à plat des blocs : les sections et les conteneurs sans classe
  // sont dépliés ; le premier bloc d'une section la marque.
  const blocks = [];
  const walk = (parent, sec) => {
    [...parent.children].forEach((n, i) => {
      if (n.tagName === "SECTION" || (n.tagName === "DIV" && (!n.className || n.classList.contains("md")))) {
        const b0 = blocks.length;
        walk(n, n.tagName === "SECTION" ? n : sec);
        if (blocks[b0] && n.tagName === "SECTION") {
          blocks[b0].secStart = true;
          blocks[b0].newPage = n.classList.contains("new") || (SECTION_BREAK && !!n.querySelector(":scope > h2"));
        }
      } else blocks.push({ node: n, sec });
    });
  };
  walk(document.querySelector("#source main") || document.getElementById("source"), null);

  const groups = [];
  let cur = [];
  for (const b of blocks) {
    cur.push(b);
    if (!keepNext(b.node)) { groups.push(cur); cur = []; }
  }
  if (cur.length) groups.push(cur);

  const place = nodes => nodes.forEach(n => body.appendChild(n));
  let landscapeKey = null;
  for (const g of groups) {
    /* Study Designer: a group holding a block marked data-landscape goes on landscape
       sheets; a new key, or the return to portrait, starts a new sheet. */
    const key = g.map(b => b.node.getAttribute("data-landscape")).find(Boolean) || null;
    const turn = key !== landscapeKey;
    landscapeKey = key;
    landscapeNow = !!key;
    if ((g[0].newPage || turn || body.querySelector(":scope > .cover")) && body.children.length) body = newSheet(book);
    else if (!body.children.length) body.parentElement.classList.toggle("landscape", landscapeNow);
    const nodes = g.map(b => {
      const c = b.node.cloneNode(true);
      if (b.secStart) c.classList.add("sec-start");
      /* Study Designer: a block keeps its section's colour (--sec) once out of its <section>. */
      const sec = b.sec && b.sec.style.getPropertyValue("--sec");
      if (sec) c.style.setProperty("--sec", sec);
      return c;
    });
    const last = nodes[nodes.length - 1];
    const sp = splitter(last);
    if (sp) {
      const lead = nodes.slice(0, -1);
      place(lead);
      let [box, target] = sp.make(true);
      body.appendChild(box);
      let placed = 0;
      let firstBox = true;
      for (const u of sp.units) {
        u.forEach(n => target.appendChild(n));
        if (overflows()) {
          u.forEach(n => n.remove());
          /* Study Designer: a table or list starts on the next page rather than
             leave fewer than three of its rows (or items) at the foot of this one. */
          if (firstBox && placed < 3 && body.children.length > lead.length + 1) {
            lead.forEach(n => n.remove()); box.remove();
            body = newSheet(book);
            place(lead); body.appendChild(box);
          } else if (placed > 0) {
            /* Study Designer: a group heading row goes along with its first row. */
            const prev = target.lastElementChild;
            const carry = prev && prev.classList.contains("grp") && target.children.length > 1 ? prev : null;
            if (carry) carry.remove();
            body = newSheet(book);
            [box, target] = sp.make(false);
            body.appendChild(box);
            if (carry) target.appendChild(carry);
            firstBox = false;
          }
          u.forEach(n => target.appendChild(n));
        }
        placed++;
      }
      if (sp.tail) {
        box.appendChild(sp.tail);
        if (overflows()) { sp.tail.remove(); body = newSheet(book); body.appendChild(sp.tail); }
      }
      continue;
    }
    place(nodes);
    if (overflows() && body.children.length > nodes.length) {
      nodes.forEach(n => n.remove());
      body = newSheet(book);
      place(nodes);
    }
    if (overflows()) console.warn("Bloc trop haut pour une page :", last);
  }
  const sheets = book.querySelectorAll(".sheet");
  sheets.forEach((s, i) => s.querySelector(".sheet-foot .pg").textContent = \`\${i + 1} / \${sheets.length}\`);
  // Sommaire : ancres sur les titres paginés, numéros de page calculés.
  sheets.forEach((s, i) => s.querySelectorAll("[data-toc]").forEach(h => {
    h.id = h.dataset.toc;
    book.querySelectorAll(\`.toc-pg[data-for="\${CSS.escape(h.dataset.toc)}"]\`).forEach(p => p.textContent = i + 1);
  }));
  book.querySelectorAll(".sheet, .sheet-body").forEach(el => { el.scrollTop = 0; });
  fitToScreen();
  document.body.dataset.ready = "1";
}

/* Sur petit écran, on réduit les feuilles plutôt que de les déformer. */
function fitToScreen() {
  const book = document.getElementById("book");
  const sheetPx = (book.querySelector(".sheet.landscape") ? 297 : 210) * 96 / 25.4;
  const z = Math.min(1, (window.innerWidth - 24) / sheetPx);
  book.style.zoom = z < 1 ? z : "";
}
window.addEventListener("resize", fitToScreen);

paginate().then(() => {
  // Les ancres du sommaire pointent désormais vers les feuilles paginées.
  document.querySelectorAll("#source [id]").forEach(e => e.removeAttribute("id"));
  document.body.classList.add("paged");
}).catch(e => {
  // En cas d'échec, on garde la lecture continue plutôt qu'une page blanche.
  console.error(e);
  document.getElementById("book").innerHTML = "";
  /* Study Designer: printed as it is, rather than never. */
  document.body.dataset.ready = "1";
});
`;

/**
 * The anchor timeline's tooltip in the HTML report: what the app's overview shows on
 * hover, read from the figure's data-tip attribute (JSON pairs of label and value), in a
 * dark box that follows the pointer. Set as text, never as HTML. Hidden in print.
 */
export const TOOLTIP_SCRIPT = `(() => {
  let tip = null, current = null;
  const hide = () => { current = null; if (tip) tip.style.display = "none"; };
  const show = (el, x, y) => {
    if (el !== current) fill(el);
    if (!current) return;
    const w = tip.offsetWidth, h = tip.offsetHeight;
    const left = x + 14 + w > window.innerWidth - 8 ? Math.max(8, x - 14 - w) : x + 14;
    const top = Math.min(Math.max(8, y + 14), window.innerHeight - h - 8);
    tip.style.left = left + "px";
    tip.style.top = top + "px";
  };
  const fill = el => {
    let rows;
    try { rows = JSON.parse(el.getAttribute("data-tip") || "[]"); } catch { rows = []; }
    if (!rows.length) return hide();
    if (!tip) { tip = document.createElement("div"); tip.className = "rpt-tip"; tip.setAttribute("role", "tooltip"); document.body.appendChild(tip); }
    const table = document.createElement("table");
    for (const [k, v] of rows) {
      const tr = table.insertRow();
      tr.insertCell().textContent = k;
      tr.insertCell().textContent = v;
    }
    tip.replaceChildren(table);
    tip.style.display = "block";
    current = el;
  };
  document.addEventListener("mousemove", e => {
    const el = e.target instanceof Element ? e.target.closest(".tl-figure [data-tip]") : null;
    if (el) show(el, e.clientX, e.clientY); else hide();
  });
  document.addEventListener("scroll", hide, true);
  window.addEventListener("beforeprint", hide);
})();
`;

/**
 * The page's side of printing (`print.ts`): the page is printed from a sandboxed frame of no
 * origin, which the app cannot reach into. It tells the app when it is laid out
 * (`body[data-ready]`), prints when the app asks (taking the title the app gives, the file name
 * "Save as PDF" suggests), and says when the print dialog is closed.
 */
export const PRINT_SCRIPT = `(() => {
  const tell = sd => parent.postMessage({ sd }, "*");
  const wait = () => document.body.dataset.ready === "1" ? tell("ready") : setTimeout(wait, 50);
  window.addEventListener("message", e => {
    if (e.source !== parent || !e.data || e.data.sd !== "print") return;
    if (typeof e.data.title === "string" && e.data.title) document.title = e.data.title;
    window.print();
  });
  window.addEventListener("afterprint", () => tell("afterprint"));
  wait();
})();
`;
