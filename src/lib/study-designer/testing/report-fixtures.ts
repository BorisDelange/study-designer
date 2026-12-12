/**
 * Protocols of every size for the report's layout tests (unit tests of
 * report/render-html.ts, and e2e/report.spec.ts, which paginates them in Chromium):
 * an empty one, a short one, the example study, and a long one that stresses each
 * kind of block (long texts, many authors, deep criteria, a hundred variables,
 * large concept sets, many phases and references). All content is made up.
 */
import { createDefaultProtocol } from "../defaults";
import { createExampleProtocol } from "../example-study";
import type { AnalysisItem, Author, ConceptSet, CriteriaTreeNode, ReferenceItem, StudyProtocol, TemporalAnchor, TimelinePhase, VariableDefinition } from "../types";

const LOREM =
  "The cohort is drawn from routine care data. Each sentence here only fills space, so that the report's layout can be checked with paragraphs of realistic length, written in plain words and with **bold** and *italic* parts.";

function paragraphs(n: number): string {
  return Array.from({ length: n }, (_, i) => `${i + 1}. ${LOREM} ${LOREM}`).join("\n\n");
}

function author(i: number): Author {
  return {
    id: `author-${i}`,
    firstName: `Firstname${i}`,
    lastName: `Lastname${i}`,
    role: i === 0 ? "Principal investigator" : i % 3 === 0 ? "Statistician" : "Co-investigator",
    profession: i % 2 ? "clinician" : "data_scientist",
    affiliations: [{ id: `affiliation-${i}`, text: `Department of intensive care medicine, Hospital number ${i}` }],
    email: `author${i}@example.org`,
    orcid: `0000-0000-0000-${String(1000 + i)}`,
  };
}

function textCriterion(id: string, description: string, exclude = false): CriteriaTreeNode {
  return { kind: "criterion", id, type: "text", config: { description }, operator: "AND", exclude, enabled: true };
}

function conceptSet(i: number, size: number): ConceptSet {
  return {
    id: `set-${i}`,
    name: `Concept set ${i}`,
    expression: {
      items: Array.from({ length: size }, (_, j) => ({
        concept: { conceptId: String(3000000 + i * 1000 + j), conceptName: `Measurement ${i}.${j} in serum or plasma by an automated method`, domainId: "Measurement", vocabularyId: j % 2 ? "LOINC" : "SNOMED", conceptCode: `${1000 + j}-${i % 10}` },
        isExcluded: j % 11 === 10,
        includeDescendants: j % 3 === 0,
        includeMapped: j % 4 === 0,
      })),
    },
    ...(i % 3 === 0 ? { metadata: { description: `Concept set ${i}: ${LOREM.slice(0, 40 + (i % 4) * 40)}` } } : {}),
    retainedUnit: "mmol/L",
    retainedValueMin: 0,
    retainedValueMax: 100,
  };
}

export function emptyReportProtocol(): StudyProtocol {
  return createDefaultProtocol();
}

export function shortReportProtocol(): StudyProtocol {
  const p = createDefaultProtocol();
  p.generalInfo.acronym = "SHORT";
  p.generalInfo.title = "A short protocol";
  p.context.content = "One paragraph of context.";
  p.objectives.primaryObjective = "Describe the cohort.";
  return p;
}

export function exampleReportProtocol(): StudyProtocol {
  return createExampleProtocol();
}

export function longReportProtocol(): StudyProtocol {
  const p = createExampleProtocol();
  p.generalInfo.acronym = "LONG";
  p.generalInfo.title = "A long protocol, with every section filled well beyond a page, to check how the report is laid out";
  p.generalInfo.authors = Array.from({ length: 11 }, (_, i) => author(i));
  p.context.content = paragraphs(14);
  p.objectives.primaryObjective = paragraphs(2);
  p.objectives.secondaryObjectives = Array.from({ length: 9 }, (_, i) => `Secondary objective ${i + 1}: ${LOREM}`);
  p.objectives.secondaryEndpoints = Array.from({ length: 9 }, (_, i) => `Secondary endpoint ${i + 1}`);
  p.dataSources.description = paragraphs(4) + "\n\n" + Array.from({ length: 12 }, (_, i) => `- Source table ${i + 1}`).join("\n");

  p.conceptSets = Array.from({ length: 14 }, (_, i) => conceptSet(i, 8 + ((i * 7) % 45)));

  const inclusion: CriteriaTreeNode = {
    kind: "group",
    id: "inc",
    label: "Inclusion criteria",
    operator: "AND",
    exclude: false,
    enabled: true,
    children: [
      ...Array.from({ length: 16 }, (_, i) => textCriterion(`inc-${i}`, `Inclusion criterion ${i + 1}: ${LOREM}`)),
      { kind: "group", id: "inc-any", label: "Any of", operator: "OR", exclude: false, enabled: true, children: Array.from({ length: 6 }, (_, i) => textCriterion(`inc-any-${i}`, `Alternative ${i + 1}`)) },
    ],
  };
  const exclusion: CriteriaTreeNode = {
    kind: "group",
    id: "exc",
    label: "Exclusion criteria",
    operator: "OR",
    exclude: true,
    enabled: true,
    children: Array.from({ length: 18 }, (_, i) => textCriterion(`exc-${i}`, `Exclusion criterion ${i + 1}: ${LOREM.slice(0, 80)}`)),
  };
  p.criteria = { ...p.criteria, children: [inclusion, exclusion] };

  const anchors: TemporalAnchor[] = Array.from({ length: 7 }, (_, i) => ({
    id: `anchor-${i}`,
    name: i === 0 ? "Hospital admission" : `Day ${i} after a long-named event of interest`,
    description: `Anchor ${i}: ${LOREM.slice(0, 90)}`,
    type: i === 0 ? "admission" : "text",
    order: i,
  }));
  p.anchors = anchors;
  const units: VariableDefinition["timeWindowUnit"][] = ["hours", "days", "weeks", "months"];
  p.variables = Array.from({ length: 96 }, (_, i): VariableDefinition => ({
    id: `var-${i}`,
    name: i % 9 === 0 ? `Variable ${i} with a rather long descriptive name that wraps` : `Variable ${i}`,
    sqlId: `variable_${i}_value`,
    description: i % 12 === 0 ? `Description of variable ${i}. ${LOREM} ${LOREM}` : i % 4 === 0 ? `Description of variable ${i}. ${LOREM.slice(0, 70)}` : "",
    role: i === 0 ? "primary_outcome" : "covariate",
    dataType: i % 5 === 0 ? "categorical" : "continuous",
    variableType: "concept_set",
    conceptSetId: `set-${i % 14}`,
    conceptSetName: `Concept set ${i % 14}`,
    excludedConceptIds: [],
    temporalAnchor: i % 13 === 12 ? "" : `anchor-${i % 7}`,
    timeWindowStart: i % 6 === 0 ? undefined : i % 3,
    timeWindowEnd: i % 8 === 0 ? undefined : 1 + (i % 5) * 6,
    timeWindowUnit: units[i % 4],
    aggregateFunction: i % 2 ? "first" : "max",
    unit: "mmol/L",
    order: i,
  }));

  p.sampleSize.content = paragraphs(3);
  p.missingData.content = paragraphs(5);
  p.analysis = {
    software: "**R** (≥ 4.3) and **Python** (≥ 3.10)",
    analyses: Array.from({ length: 9 }, (_, i): AnalysisItem => ({
      id: `an-${i}`,
      type: i % 2 ? "logistic_regression" : "cox_regression",
      name: `Analysis ${i + 1}`,
      description: `${LOREM}`,
      outcomeVariableId: "var-0",
      exposureVariableIds: ["var-1"],
      covariateVariableIds: p.variables.slice(2, 2 + 12 + i).map((v) => v.id),
      groupVariableId: i % 3 ? undefined : "var-2",
      timeVariableId: i % 2 ? undefined : "var-3",
      endpointType: i === 0 ? "primary" : "secondary",
      order: i,
    })),
  };
  p.timeline.phases = Array.from({ length: 14 }, (_, i): TimelinePhase => ({
    id: `phase-${i}`,
    name: `Phase ${i + 1}`,
    startDate: `2026-${String((i % 12) + 1).padStart(2, "0")}-01`,
    endDate: `${i % 12 === 11 ? 2027 : 2026}-${String(((i + 1) % 12) + 1).padStart(2, "0")}-15`,
    description: i % 2 ? `**Step ${i + 1}**: ${LOREM}` : "",
    color: ["#3b82f6", "#06b6d4", "#10b981", "#f59e0b"][i % 4],
    order: i,
  }));
  p.regulatory.regulatoryProcedures = paragraphs(3);
  p.references = Array.from({ length: 34 }, (_, i): ReferenceItem => ({
    id: `ref-${i}`,
    type: "article",
    authors: "Doe J, Roe R, Poe P",
    title: `A made-up article number ${i + 1} on intensive care data`,
    journal: "Journal of Examples",
    year: "2024",
    volume: "12",
    issue: "3",
    pages: "100-110",
    doi: `10.0000/example.${i}`,
    url: "",
    text: "",
    order: i,
  }));
  p.customSections = [
    { id: "cs-1", title: "Data management plan", content: paragraphs(4), order: 0 },
    { id: "cs-2", title: "Dissemination", content: paragraphs(1), order: 1 },
  ];
  return p;
}

/** Every fixture, by name. */
export const REPORT_FIXTURES: Record<string, () => StudyProtocol> = {
  empty: emptyReportProtocol,
  short: shortReportProtocol,
  example: exampleReportProtocol,
  long: longReportProtocol,
};
