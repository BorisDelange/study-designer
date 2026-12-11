import type {
  StudyProtocol,
  ConceptSet,
  ConceptSetItem,
  TemporalAnchor,
  VariableDefinition,
  AnalysisItem,
  CriteriaGroupNode,
  CriterionNode,
  ReferenceItem,
} from "./types";
import type { LabelTranslations } from "./localized-labels";
import { generateId, createDefaultSchema, createDefaultDataCollection } from "./defaults";

// ── Helpers ──

function cs(
  conceptId: string,
  conceptName: string,
  vocabularyId: string,
  domainId: string,
  conceptCode: string,
  opts?: { isExcluded?: boolean; includeDescendants?: boolean; includeMapped?: boolean },
): ConceptSetItem {
  return {
    concept: { conceptId, conceptName, domainId, vocabularyId, conceptCode, standardConcept: "S" },
    isExcluded: opts?.isExcluded ?? false,
    includeDescendants: opts?.includeDescendants ?? false,
    includeMapped: opts?.includeMapped ?? false,
  };
}

function conceptSet(
  id: string,
  name: string,
  items: ConceptSetItem[],
  translations: { en: { name: string; category: string; subcategory?: string }; fr: { name: string; category: string; subcategory?: string } },
): ConceptSet {
  return {
    id,
    name,
    expression: { items },
    metadata: {
      organization: "INDICATE",
      translations,
    },
  };
}

// ── Concept Sets (from INDICATE Data Dictionary) ──

const heartRate = conceptSet("327", "Heart rate", [
  cs("3027018", "Heart rate", "LOINC", "Measurement", "8867-4"),
  cs("4239408", "Heart rate", "SNOMED", "Measurement", "364075005"),
  cs("3040891", "Heart rate --resting", "LOINC", "Measurement", "40443-4"),
  cs("3001376", "Heart rate by Pulse oximetry", "LOINC", "Measurement", "8889-8"),
  cs("21490736", "Heart rate by Noninvasive", "LOINC", "Measurement", "76477-9"),
  cs("21490670", "Heart rate Intra arterial line by Invasive", "LOINC", "Measurement", "60978-4"),
], {
  en: { name: "Heart rate", category: "Vitals", subcategory: "Haemodynamics" },
  fr: { name: "Fréquence cardiaque", category: "Paramètres vitaux", subcategory: "Hémodynamique" },
});

const systolicBP = conceptSet("329", "Systolic arterial pressure", [
  cs("3004249", "Systolic blood pressure", "LOINC", "Measurement", "8480-6"),
  cs("4152194", "Systolic blood pressure", "SNOMED", "Measurement", "271649006"),
  cs("4217013", "Systolic arterial pressure", "SNOMED", "Measurement", "72313002"),
  cs("21490853", "Invasive Systolic blood pressure", "LOINC", "Measurement", "76215-3"),
  cs("4353843", "Invasive systolic arterial pressure", "SNOMED", "Measurement", "251071003"),
  cs("4354252", "Non-invasive systolic arterial pressure", "SNOMED", "Measurement", "251070002"),
  cs("21492239", "Systolic blood pressure by Noninvasive", "LOINC", "Measurement", "76534-7"),
], {
  en: { name: "Systolic arterial pressure", category: "Vitals", subcategory: "Haemodynamics" },
  fr: { name: "Pression artérielle systolique", category: "Paramètres vitaux", subcategory: "Hémodynamique" },
});

const meanAP = conceptSet("328", "Mean arterial pressure", [
  cs("3027598", "Mean blood pressure", "LOINC", "Measurement", "8478-0"),
  cs("4239021", "Mean blood pressure", "SNOMED", "Measurement", "6797001"),
  cs("37168599", "Mean arterial pressure", "SNOMED", "Measurement", "1285244000"),
  cs("21490852", "Invasive Mean blood pressure", "LOINC", "Measurement", "76214-6"),
  cs("4108290", "Invasive mean arterial pressure", "SNOMED", "Measurement", "251075007"),
  cs("4108289", "Non-invasive mean arterial pressure", "SNOMED", "Measurement", "251074006"),
  cs("21492241", "Mean blood pressure by Noninvasive", "LOINC", "Measurement", "76536-2"),
], {
  en: { name: "Mean arterial pressure", category: "Vitals", subcategory: "Haemodynamics" },
  fr: { name: "Pression artérielle moyenne", category: "Paramètres vitaux", subcategory: "Hémodynamique" },
});

const bodyTemp = conceptSet("330", "Body temperature", [
  cs("3020891", "Body temperature", "LOINC", "Measurement", "8310-5"),
  cs("4174894", "Core body temperature", "SNOMED", "Measurement", "276885007"),
  cs("3025926", "Core body temperature", "LOINC", "Measurement", "8329-5"),
  cs("3006322", "Body temperature - oral", "LOINC", "Measurement", "8331-1"),
  cs("3023653", "Body temperature - rectal", "LOINC", "Measurement", "8332-9"),
  cs("3019502", "Body temperature - axillary", "LOINC", "Measurement", "8328-7"),
  cs("3034424", "Body temperature - tympanic membrane", "LOINC", "Measurement", "8333-7"),
], {
  en: { name: "Body temperature", category: "Vitals", subcategory: "Other vitals" },
  fr: { name: "Température corporelle", category: "Paramètres vitaux", subcategory: "Autres paramètres vitaux" },
});

const respRate = conceptSet("332", "Respiratory rate", [
  cs("3024171", "Respiratory rate", "LOINC", "Measurement", "9279-1"),
  cs("4313591", "Respiratory rate", "SNOMED", "Measurement", "86290005"),
  cs("3016502", "Respiratory rate --resting", "LOINC", "Measurement", "9281-7"),
  cs("4138848", "Rate of spontaneous respiration", "SNOMED", "Measurement", "250810003"),
  cs("21490881", "Respiratory rate by Acoustic measurement", "LOINC", "Measurement", "76172-6"),
  cs("21490874", "Respiratory rate by Pulse oximetry.plethysmograph", "LOINC", "Measurement", "76270-8"),
], {
  en: { name: "Respiratory rate", category: "Vitals", subcategory: "Ventilatory" },
  fr: { name: "Fréquence respiratoire", category: "Paramètres vitaux", subcategory: "Ventilatoire" },
});

const lactate = conceptSet("159", "ABG lactate", [
  cs("3035561", "Lactate [Mass/volume] in Arterial blood", "LOINC", "Measurement", "30242-2"),
  cs("3018405", "Lactate [Moles/volume] in Arterial blood", "LOINC", "Measurement", "2518-9"),
], {
  en: { name: "ABG lactate", category: "Labs", subcategory: "Arterial blood gases" },
  fr: { name: "Gaz du sang - Lactate", category: "Biologie", subcategory: "Gaz du sang" },
});

const creatinine = conceptSet("206", "Plasma creatinine", [
  cs("3016723", "Creatinine [Mass/volume] in Serum or Plasma", "LOINC", "Measurement", "2160-0"),
  cs("3020564", "Creatinine [Moles/volume] in Serum or Plasma", "LOINC", "Measurement", "14682-9"),
  cs("3051825", "Creatinine [Mass/volume] in Blood", "LOINC", "Measurement", "38483-4"),
  cs("40762887", "Creatinine [Moles/volume] in Blood", "LOINC", "Measurement", "59826-8"),
  cs("46235076", "Creatinine [Moles/volume] in Serum, Plasma or Blood", "LOINC", "Measurement", "77140-2"),
  cs("3964702", "Creatinine [Moles/volume] in Venous blood", "LOINC", "Measurement", "101475-2"),
], {
  en: { name: "Plasma creatinine", category: "Labs", subcategory: "Plasma ionogram" },
  fr: { name: "Créatinine plasmatique", category: "Biologie", subcategory: "Ionogramme plasmatique" },
});

const glucose = conceptSet("207", "Plasma glucose", [
  cs("3000483", "Glucose [Mass/volume] in Blood", "LOINC", "Measurement", "2339-0"),
  cs("3031266", "Glucose [Mass/volume] in Arterial blood", "LOINC", "Measurement", "41651-1"),
  cs("3033408", "Glucose [Mass/volume] in Venous blood", "LOINC", "Measurement", "41652-9"),
  cs("3004077", "Glucose [Mass/volume] in Capillary blood", "LOINC", "Measurement", "32016-8"),
  cs("3020491", "Glucose [Moles/volume] in Blood", "LOINC", "Measurement", "15074-8"),
  cs("3013826", "Glucose [Moles/volume] in Serum or Plasma", "LOINC", "Measurement", "14749-6"),
  cs("3038515", "Glucose [Moles/volume] in Venous blood", "LOINC", "Measurement", "39480-9"),
  cs("3001501", "Glucose [Moles/volume] in Capillary blood by Glucometer", "LOINC", "Measurement", "14743-9"),
  cs("1761753", "Glucose [Moles/volume] in Mixed venous blood", "LOINC", "Measurement", "100746-7"),
], {
  en: { name: "Plasma glucose", category: "Labs", subcategory: "Plasma ionogram" },
  fr: { name: "Glucose plasmatique", category: "Biologie", subcategory: "Ionogramme plasmatique" },
});

const hemoglobin = conceptSet("158", "ABG hemoglobin", [
  cs("3002173", "Hemoglobin [Mass/volume] in Arterial blood", "LOINC", "Measurement", "30313-1"),
  cs("3006239", "Hemoglobin [Mass/volume] in Arterial blood by Oximetry", "LOINC", "Measurement", "14775-1"),
  cs("21490721", "Hemoglobin [Moles/volume] in Arterial blood", "LOINC", "Measurement", "75928-2"),
], {
  en: { name: "ABG hemoglobin", category: "Labs", subcategory: "Arterial blood gases" },
  fr: { name: "Gaz du sang - Hémoglobine", category: "Biologie", subcategory: "Gaz du sang" },
});

const fio2 = conceptSet("301", "Fraction of inspired oxygen (FiO2)", [
  cs("3020716", "Inhaled oxygen concentration", "LOINC", "Measurement", "3150-0"),
  cs("4353936", "Inspired oxygen concentration", "SNOMED", "Measurement", "250774007"),
  cs("3026238", "Oxygen/Inspired gas Respiratory system --on ventilator", "LOINC", "Measurement", "19996-8"),
  cs("3025408", "Oxygen/Inspired gas Respiratory system by O2 Analyzer --on ventilator", "LOINC", "Measurement", "19995-0"),
  cs("3024882", "Oxygen/Total gas setting [Volume Fraction] Ventilator", "LOINC", "Measurement", "19994-3"),
], {
  en: { name: "Fraction of inspired oxygen (FiO2)", category: "Ventilation", subcategory: "Oxygenation" },
  fr: { name: "Fraction inspirée en oxygène (FiO2)", category: "Ventilation", subcategory: "Oxygénation" },
});

const pao2 = conceptSet("152", "ABG PaO2", [
  cs("3027801", "Oxygen [Partial pressure] in Arterial blood", "LOINC", "Measurement", "2703-7"),
  cs("3022803", "Oxygen [Partial pressure] adjusted to patient's actual temperature in Arterial blood", "LOINC", "Measurement", "19255-9"),
  cs("3021706", "Oxygen [Partial pressure] in Arterial cord blood", "LOINC", "Measurement", "28648-4"),
], {
  en: { name: "ABG PaO2", category: "Labs", subcategory: "Arterial blood gases" },
  fr: { name: "PaO2", category: "Biologie", subcategory: "Gaz du sang" },
});

const exampleConceptSets: ConceptSet[] = [
  heartRate, systolicBP, meanAP, bodyTemp, respRate,
  lactate, creatinine, glucose, hemoglobin, fio2, pao2,
];

// ── Temporal Anchors ──

/**
 * A name and description in both languages (a variable's, an anchor's, an analysis's, a
 * phase's); the item's own fields keep the English.
 */
function bilingual(en: [string, string], fr: [string, string]): { name: string; description: string; translations: LabelTranslations<"name" | "description"> } {
  return {
    name: en[0],
    description: en[1],
    translations: { en: { name: en[0], description: en[1] }, fr: { name: fr[0], description: fr[1] } },
  };
}

const ADMISSION = "anchor-admission";
const DISCHARGE = "anchor-discharge";
const FIRST_LACTATE = "anchor-first-lactate";

function createExampleAnchors(): TemporalAnchor[] {
  return [
    {
      id: ADMISSION,
      ...bilingual(
        ["Hospital admission", "Start of the hospital visit (visit_start_datetime)"],
        ["Admission à l'hôpital", "Début du séjour hospitalier (visit_start_datetime)"],
      ),
      type: "admission",
      visitConfig: { occurrence: "first" },
      order: 0,
    },
    {
      id: DISCHARGE,
      ...bilingual(
        ["Hospital discharge", "End of the hospital visit (visit_end_datetime)"],
        ["Sortie de l'hôpital", "Fin du séjour hospitalier (visit_end_datetime)"],
      ),
      type: "discharge",
      visitConfig: { occurrence: "first" },
      order: 1,
    },
    {
      id: FIRST_LACTATE,
      ...bilingual(
        ["First arterial lactate", "First arterial blood gas lactate measured during the stay"],
        ["Premier lactate artériel", "Premier lactate mesuré aux gaz du sang artériels pendant le séjour"],
      ),
      type: "variable_event",
      variableEventConfig: { conceptSetId: "159", conceptSetName: "ABG lactate", occurrence: "first" },
      order: 2,
    },
  ];
}

// ── Criteria ──

function createExampleCriteria(): CriteriaGroupNode {
  const ageCriterion: CriterionNode = {
    kind: "criterion",
    id: generateId(),
    type: "age",
    config: { ageReference: "admission", min: 18 },
    operator: "AND",
    exclude: false,
    enabled: true,
  };

  const durationCriterion: CriterionNode = {
    kind: "criterion",
    id: generateId(),
    type: "duration",
    config: { durationLevel: "visit", minDays: 1 },
    operator: "AND",
    exclude: false,
    enabled: true,
  };

  const measurementCriterion: CriterionNode = {
    kind: "criterion",
    id: generateId(),
    type: "text",
    config: { description: "At least one numeric measurement recorded during the first 24 hours of admission (H0–H24)" },
    operator: "AND",
    exclude: false,
    enabled: true,
  };

  return {
    id: generateId(),
    kind: "group",
    operator: "AND",
    children: [ageCriterion, durationCriterion, measurementCriterion],
    exclude: false,
    enabled: true,
  };
}

// ── Variables ──

function createExampleVariables(): VariableDefinition[] {
  const anchorId = ADMISSION;
  let order = 0;

  // Computed demographics
  const age: VariableDefinition = {
    id: generateId(), ...bilingual(["Age", "Age at hospital admission"], ["Âge", "Âge à l'admission à l'hôpital"]), sqlId: "age", role: "covariate",
    dataType: "continuous", variableType: "computed",
    excludedConceptIds: [], computedKind: "age", temporalAnchor: anchorId,
    timeWindowUnit: "hours", aggregateFunction: "", unit: "years", order: order++,
  };

  const sex: VariableDefinition = {
    id: generateId(), ...bilingual(["Sex", "Biological sex"], ["Sexe", "Sexe biologique"]), sqlId: "sex", role: "covariate",
    dataType: "categorical", variableType: "computed",
    excludedConceptIds: [], computedKind: "sex", temporalAnchor: anchorId,
    timeWindowUnit: "hours", aggregateFunction: "", unit: "", order: order++,
  };

  const los: VariableDefinition = {
    id: generateId(), ...bilingual(["Length of stay", "Hospital length of stay"], ["Durée de séjour", "Durée du séjour hospitalier"]), sqlId: "length_of_stay", role: "descriptor",
    dataType: "continuous", variableType: "computed",
    excludedConceptIds: [], computedKind: "visit_duration", temporalAnchor: DISCHARGE,
    timeWindowUnit: "days", aggregateFunction: "", unit: "days", order: order++,
  };

  // Primary outcome
  const death: VariableDefinition = {
    id: generateId(), ...bilingual(["In-hospital mortality", "Death during hospital stay"], ["Mortalité hospitalière", "Décès au cours du séjour hospitalier"]), sqlId: "in_hospital_mortality", role: "primary_outcome",
    dataType: "binary", variableType: "computed",
    excludedConceptIds: [], temporalAnchor: DISCHARGE,
    timeWindowUnit: "hours", aggregateFunction: "", unit: "", order: order++,
  };

  // Helper for concept-set based variables (H0–H24 window)
  function toSqlId(s: string): string {
    return s
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_|_$/g, "");
  }

  function measVar(
    name: string, description: string, setId: string, setName: string,
    agg: VariableDefinition["aggregateFunction"], unit: string,
    fr: [string, string],
    role: VariableDefinition["role"] = "covariate",
  ): VariableDefinition {
    return {
      id: generateId(), ...bilingual([name, description], fr), sqlId: toSqlId(name), role, dataType: "continuous",
      variableType: "concept_set",
      conceptSetId: setId, conceptSetName: setName,
      excludedConceptIds: [], temporalAnchor: anchorId,
      timeWindowStart: 0, timeWindowEnd: 24, timeWindowUnit: "hours",
      aggregateFunction: agg, unit, order: order++,
    };
  }

  return [
    age, sex, los, death,
    // Vital signs — mean over first 24h
    measVar("Heart rate (mean)", "Mean heart rate in H0–H24", "327", "Heart rate", "mean", "bpm", ["Fréquence cardiaque (moyenne)", "Fréquence cardiaque moyenne entre H0 et H24"]),
    measVar("Systolic BP (mean)", "Mean systolic blood pressure in H0–H24", "329", "Systolic arterial pressure", "mean", "mmHg", ["PA systolique (moyenne)", "Pression artérielle systolique moyenne entre H0 et H24"]),
    measVar("Mean arterial pressure (mean)", "Mean MAP in H0–H24", "328", "Mean arterial pressure", "mean", "mmHg", ["Pression artérielle moyenne (moyenne)", "PAM moyenne entre H0 et H24"]),
    measVar("Temperature (mean)", "Mean body temperature in H0–H24", "330", "Body temperature", "mean", "°C", ["Température (moyenne)", "Température corporelle moyenne entre H0 et H24"]),
    measVar("Respiratory rate (mean)", "Mean respiratory rate in H0–H24", "332", "Respiratory rate", "mean", "/min", ["Fréquence respiratoire (moyenne)", "Fréquence respiratoire moyenne entre H0 et H24"]),
    // Vital signs — min
    measVar("Heart rate (min)", "Minimum heart rate in H0–H24", "327", "Heart rate", "min", "bpm", ["Fréquence cardiaque (min)", "Fréquence cardiaque minimale entre H0 et H24"]),
    measVar("Systolic BP (min)", "Minimum systolic BP in H0–H24", "329", "Systolic arterial pressure", "min", "mmHg", ["PA systolique (min)", "Pression artérielle systolique minimale entre H0 et H24"]),
    // Vital signs — max
    measVar("Heart rate (max)", "Maximum heart rate in H0–H24", "327", "Heart rate", "max", "bpm", ["Fréquence cardiaque (max)", "Fréquence cardiaque maximale entre H0 et H24"]),
    measVar("Temperature (max)", "Maximum body temperature in H0–H24", "330", "Body temperature", "max", "°C", ["Température (max)", "Température corporelle maximale entre H0 et H24"]),
    // Labs — first value
    measVar("Lactate (first)", "First arterial lactate in H0–H24", "159", "ABG lactate", "first", "mmol/L", ["Lactate (premier)", "Premier lactate artériel entre H0 et H24"]),
    measVar("Creatinine (first)", "First plasma creatinine in H0–H24", "206", "Plasma creatinine", "first", "mg/dL", ["Créatinine (première)", "Première créatinine plasmatique entre H0 et H24"]),
    measVar("Glucose (first)", "First plasma glucose in H0–H24", "207", "Plasma glucose", "first", "mg/dL", ["Glycémie (première)", "Première glycémie plasmatique entre H0 et H24"]),
    measVar("Hemoglobin (first)", "First arterial hemoglobin in H0–H24", "158", "ABG hemoglobin", "first", "g/dL", ["Hémoglobine (première)", "Première hémoglobine artérielle entre H0 et H24"]),
    // Respiratory parameters — first value
    measVar("FiO2 (max)", "Maximum FiO2 in H0–H24", "301", "Fraction of inspired oxygen (FiO2)", "max", "%", ["FiO2 (max)", "FiO2 maximale entre H0 et H24"]),
    measVar("PaO2 (first)", "First arterial PaO2 in H0–H24", "152", "ABG PaO2", "first", "mmHg", ["PaO2 (première)", "Première PaO2 artérielle entre H0 et H24"]),
    // Lactate in the 6 hours after the first measurement, whenever it was taken
    {
      ...measVar("Lactate (max, H0–H6 after first)", "Maximum arterial lactate in the 6 hours after the first lactate measurement", "159", "ABG lactate", "max", "mmol/L", ["Lactate (max, H0–H6 après le premier)", "Lactate artériel maximal dans les 6 heures suivant le premier dosage de lactate"]),
      temporalAnchor: FIRST_LACTATE,
      timeWindowEnd: 6,
    },
  ];
}

// ── Analyses ──

function createExampleAnalyses(variables: VariableDefinition[]): AnalysisItem[] {
  const findVar = (name: string) => variables.find((v) => v.name === name)?.id ?? "";
  const allVarIds = variables.map((v) => v.id);
  const covariateIds = variables.filter((v) => v.role === "covariate").map((v) => v.id);

  return [
    {
      id: generateId(), type: "table_1",
      ...bilingual(
        ["Baseline characteristics", "Summary of demographic and clinical characteristics at admission, stratified by in-hospital mortality"],
        ["Caractéristiques à l'inclusion", "Synthèse des caractéristiques démographiques et cliniques à l'admission, stratifiée selon la mortalité hospitalière"],
      ),
      outcomeVariableId: "", exposureVariableIds: [], covariateVariableIds: [],
      groupVariableId: findVar("In-hospital mortality"),
      variableIds: allVarIds,
      endpointType: "primary", order: 0,
    },
    {
      id: generateId(), type: "logistic_regression",
      ...bilingual(
        ["Mortality prediction model", "Multivariable logistic regression predicting in-hospital mortality from first 24h physiological measurements"],
        ["Modèle de prédiction de la mortalité", "Régression logistique multivariée prédisant la mortalité hospitalière à partir des mesures physiologiques des 24 premières heures"],
      ),
      outcomeVariableId: findVar("In-hospital mortality"),
      exposureVariableIds: [],
      covariateVariableIds: covariateIds,
      endpointType: "primary", order: 1,
    },
  ];
}

// ── References ──

function createExampleReferences(): ReferenceItem[] {
  return [
    {
      id: generateId(), type: "article",
      authors: "Johnson AEW, Bulgarelli L, Shen L, et al.",
      title: "MIMIC-IV, a freely accessible electronic health record dataset",
      journal: "Scientific Data", year: "2023", volume: "10", issue: "1", pages: "1",
      doi: "10.1038/s41597-022-01899-x", url: "", text: "", order: 0,
    },
    {
      id: generateId(), type: "article",
      authors: "Hyland SL, Faltys M, Hüser M, et al.",
      title: "Early prediction of circulatory failure in the intensive care unit using machine learning",
      journal: "Nature Medicine", year: "2020", volume: "26", issue: "3", pages: "364-373",
      doi: "10.1038/s41591-020-0789-4", url: "", text: "", order: 1,
    },
    {
      id: generateId(), type: "article",
      authors: "Pirracchio R, Petersen ML, Carone M, et al.",
      title: "Mortality prediction in intensive care units with the Super ICU Learner Algorithm (SICULA): a population-based study",
      journal: "The Lancet Respiratory Medicine", year: "2015", volume: "3", issue: "1", pages: "42-52",
      doi: "10.1016/S2213-2600(14)70239-5", url: "", text: "", order: 2,
    },
  ];
}

// ── Main factory ──

/**
 * The example's lineage, the same in every browser and after every reset: an archive or a
 * backup holding the example is then recognized as a version of the one here (a conflict to
 * settle), not added beside it as a second IMPACT.
 */
export const EXAMPLE_LINEAGE_ID = "example-impact";

export function createExampleProtocol(): StudyProtocol {
  const now = new Date().toISOString();
  const anchors = createExampleAnchors();
  const variables = createExampleVariables();
  const analyses = createExampleAnalyses(variables);

  return {
    id: generateId(),
    lineageId: EXAMPLE_LINEAGE_ID,
    badges: [
      { id: "badge-icu", label: "ICU", color: "violet" },
      { id: "badge-prediction", label: "Prediction", color: "blue" },
    ],
    name: "IMPACT — ICU Mortality Prediction",
    createdAt: now,
    updatedAt: now,

    generalInfo: {
      acronym: "IMPACT",
      title: "ICU Mortality Prediction And Clinical Trajectories",
      description:
        "Retrospective ICU cohort: predict in-hospital mortality from the demographic and " +
        "physiological data collected during the first 24 hours of admission.",
      authors: [],
      studyType: "retrospective_cohort",
      studyTypeOther: "",
      studyObjective: "predictive",
      studyObjectiveOther: "",
      startDate: "2026-09-01",
      endDate: "2027-06-30",
      version: "1.0.0",
      status: "draft",
    },

    context: {
      content:
        "In-hospital mortality remains a major challenge in intensive care units (ICUs). " +
        "Early identification of patients at high risk of death could enable timely interventions " +
        "and improve resource allocation. The MIMIC-IV database [1] provides de-identified clinical data " +
        "from Beth Israel Deaconess Medical Center (Boston, USA), mapped to the OMOP Common Data Model v5.4, " +
        "enabling standardized and reproducible research.\n\n" +
        "Numerous scoring systems (APACHE, SAPS, SOFA) have been developed, " +
        "but machine learning approaches using routinely collected electronic health record data " +
        "may offer improved predictive performance [2][3].\n\n" +
        "This study uses the MIMIC-IV Demo dataset [1] as a proof-of-concept to build " +
        "a mortality prediction model from the first 24 hours of ICU admission data. " +
        "By focusing on measurements available early in the ICU stay, the model aims to support " +
        "clinical decision-making at a time when interventions can have the greatest impact [2].\n\n" +
        "Previous work has demonstrated that machine learning models can outperform traditional " +
        "severity scores for ICU mortality prediction [3]. " +
        "Using standardized OMOP concept sets from the INDICATE data dictionary ensures " +
        "that the approach is reproducible across different OMOP-compliant data sources.",
    },

    objectives: {
      primaryObjective:
        "Develop and evaluate a predictive model for **in-hospital mortality** among ICU patients " +
        "using demographic and physiological data collected during the **first 24 hours** of hospital admission.",
      secondaryObjectives: [
        "Compare the performance of logistic regression and machine learning approaches (decision tree, random forest)",
        "Identify the most important predictive features among vital signs and laboratory measurements",
        "Assess model calibration and discrimination (ROC-AUC, Brier score)",
      ],
      primaryEndpoint:
        "**In-hospital mortality**: binary outcome defined as death occurring between hospital admission and discharge + 1 day, " +
        "identified via the OMOP `death` table linked to `visit_occurrence` date ranges.",
      secondaryEndpoints: [
        "Model discrimination (area under the ROC curve)",
        "Model calibration (Hosmer-Lemeshow test, calibration plot)",
        "Feature importance ranking",
      ],
    },

    dataSources: {
      studyDesign: "monocentric",
      description:
        "**MIMIC-IV Demo** (v2.2) — a freely accessible subset of 100 patients from the MIMIC-IV database, " +
        "Beth Israel Deaconess Medical Center, Boston, USA.\n\n" +
        "The data is mapped to the **OMOP Common Data Model v5.4** and includes the following tables: " +
        "`person`, `visit_occurrence`, `measurement`, `death`, `concept`, `care_site`.\n\n" +
        "Concept sets are sourced from the **INDICATE Data Dictionary**, " +
        "a standardized ICU variable catalog developed by the INDICATE consortium (EU-funded federated ICU data infrastructure).",
    },

    schema: createDefaultSchema(),
    conceptSets: exampleConceptSets,
    criteria: createExampleCriteria(),
    anchors,
    variables,
    statisticalUnit: "visit",
    eventDescription: "",

    analysis: {
      software:
        "**R** (≥ 4.3) with tidyverse, DuckDB, glm\n\n" +
        "**Python** (≥ 3.10) with scikit-learn, pandas, matplotlib",
      analyses,
    },

    timeline: {
      projectStartDate: "2026-09-01",
      projectEndDate: "2027-06-30",
      phases: [
        { id: "phase-approvals", ...bilingual(["Protocol and approvals", "Protocol finalisation, data protection and ethics committee review."], ["Protocole et autorisations", "Finalisation du protocole, protection des données et avis du comité d'éthique."]), startDate: "2026-09-01", endDate: "2026-10-31", color: "#3b82f6", order: 0 },
        { id: "phase-extraction", ...bilingual(["Data extraction and quality control", "Cohort selection, variable extraction from the warehouse and data quality checks."], ["Extraction des données et contrôle qualité", "Sélection de la cohorte, extraction des variables depuis l'entrepôt et contrôles de qualité des données."]), startDate: "2026-11-01", endDate: "2027-01-31", color: "#06b6d4", order: 1 },
        { id: "phase-analysis", ...bilingual(["Statistical analysis", "Descriptive analysis, model development and internal validation."], ["Analyse statistique", "Analyse descriptive, développement du modèle et validation interne."]), startDate: "2027-02-01", endDate: "2027-04-30", color: "#10b981", order: 2 },
        { id: "phase-writing", ...bilingual(["Writing and dissemination", "Manuscript, report to the data warehouse committee and release of the code."], ["Rédaction et diffusion", "Manuscrit, rapport au comité de l'entrepôt de données et publication du code."]), startDate: "2027-05-01", endDate: "2027-06-30", color: "#f59e0b", order: 3 },
      ],
    },

    regulatory: {
      regulatoryProcedures:
        "This study uses the **MIMIC-IV Demo** dataset, which contains de-identified data and is publicly available " +
        "under the PhysioNet Credentialed Health Data Use Agreement.\n\n" +
        "No ethics committee approval is required for research using this de-identified, publicly available dataset. " +
        "The original MIMIC-IV study was approved by the IRB of Beth Israel Deaconess Medical Center.",
    },

    sampleSize: {
      content:
        "The MIMIC-IV Demo dataset contains **100 unique patients** and **242 ICU visits**. " +
        "The observed mortality rate is approximately **5.4%** (13 deaths).\n\n" +
        "This sample size is sufficient for a demonstration project but would need to be expanded " +
        "for a production model. The full MIMIC-IV database (~70,000 ICU stays) could be used for validation.",
    },

    missingData: {
      content:
        "Missing data is expected for laboratory values not routinely measured in all patients. " +
        "The analysis will:\n\n" +
        "1. Report the proportion of missing values for each variable\n" +
        "2. Assess whether missingness is associated with the outcome (MNAR analysis)\n" +
        "3. Use **multiple imputation** (MICE) as the primary strategy for handling missing data\n" +
        "4. Perform a **complete case analysis** as sensitivity analysis",
    },

    references: createExampleReferences(),
    citationStyle: "vancouver",
    customSections: [],
    dataCollection: createDefaultDataCollection(),
  };
}
