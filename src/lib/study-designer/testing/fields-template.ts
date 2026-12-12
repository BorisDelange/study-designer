import { DEFAULT_TEMPLATE, type ProtocolTemplate } from "../protocol-template";

/**
 * A template for tests: the default template plus a page of its own, "Funding application",
 * after the objectives, in two tabs holding one field of each type. Generic content: no
 * clinical facts.
 */
export const FIELDS_TEMPLATE_JSON = {
  id: "funding",
  lineageId: "funding",
  version: "1.0.0",
  name: { fr: "Dossier de financement", en: "Funding application" },
  description: {},
  groups: DEFAULT_TEMPLATE.groups,
  sections: [
    ...DEFAULT_TEMPLATE.sections.slice(0, 3),
    {
      kind: "fields",
      id: "funding",
      group: "study",
      label: { fr: "Dossier de financement", en: "Funding application" },
      help: { fr: "Ce que l'appel demande.", en: "What the call asks for." },
      icon: "Euro",
      tabs: [
        {
          id: "project",
          label: { fr: "Projet", en: "Project" },
          fields: [
            { id: "summary", type: "markdown", label: { fr: "Résumé", en: "Summary" }, maxWords: 5, required: true },
            { id: "acronym-long", type: "text", label: { fr: "Titre court", en: "Short title" }, maxLength: 20, width: "half" },
            { id: "duration", type: "number", label: { fr: "Durée", en: "Duration" }, unit: "mo", min: 1, max: 60, width: "half" },
            { id: "start", type: "date", label: { fr: "Début", en: "Start" }, width: "half" },
            { id: "period", type: "date-range", label: { fr: "Période", en: "Period" }, width: "half" },
            {
              id: "call",
              type: "choice",
              label: { fr: "Appel", en: "Call" },
              options: [
                { id: "national", label: { fr: "National", en: "National" } },
                { id: "regional", label: { fr: "Régional", en: "Regional" } },
              ],
            },
            {
              id: "partners",
              type: "multi-choice",
              label: { fr: "Partenaires", en: "Partners" },
              options: [
                { id: "hospital", label: { fr: "Hôpital", en: "Hospital" } },
                { id: "university", label: { fr: "Université", en: "University" } },
                { id: "company", label: { fr: "Entreprise", en: "Company" } },
              ],
            },
            { id: "multicentre", type: "yes-no", label: { fr: "Multicentrique", en: "Multicentre" } },
            { id: "keywords", type: "list", label: { fr: "Mots-clés", en: "Keywords" } },
            {
              id: "team",
              type: "people",
              label: { fr: "Équipe", en: "Team" },
              options: [{ id: "pi", label: { fr: "Investigateur principal", en: "Principal investigator" } }],
              minRows: 1,
            },
          ],
        },
        {
          id: "budget",
          label: { fr: "Budget", en: "Budget" },
          fields: [
            {
              id: "costs",
              type: "table",
              label: { fr: "Dépenses", en: "Costs" },
              columns: [
                { id: "item", label: { fr: "Poste", en: "Item" }, type: "text" },
                { id: "amount", label: { fr: "Montant (€)", en: "Amount (€)" }, type: "number" },
              ],
            },
            { id: "quote", type: "file", label: { fr: "Devis", en: "Quote" }, accept: ".pdf", maxFiles: 2 },
          ],
        },
      ],
    },
    ...DEFAULT_TEMPLATE.sections.slice(3),
  ],
};

export const FIELDS_TEMPLATE = FIELDS_TEMPLATE_JSON as unknown as ProtocolTemplate;

/** Values for every field of the page. */
export const FIELDS_VALUES: Record<string, unknown> = {
  summary: "Un **résumé** court.",
  "acronym-long": "ESSAI",
  duration: 24,
  start: "2027-01-15",
  period: { start: "2027-01-01", end: "2028-12-31" },
  call: "national",
  partners: ["university", "hospital"],
  multicentre: true,
  keywords: ["données", "", "OMOP"],
  costs: [
    { id: "r1", cells: { item: "Ingénieur", amount: "45000" } },
    { id: "r2", cells: { item: "", amount: "" } },
  ],
};
