import type { StudyProtocol } from "./types";
import { generateId } from "./defaults";
import { defaultProtocolFile } from "./default-content";

/**
 * IMPACT, the example study: a retrospective ICU cohort on MIMIC-IV Demo mapped to OMOP,
 * predicting in-hospital mortality from the first 24 hours. Not written here: it is the protocol
 * of its repository (`linkr-public-content/protocols/demo-impact`), installed with the default content
 * (`scripts/fetch-default-content.mjs`), as a new protocol of this browser has it. The templates'
 * previews fill their exports with it; the tests read it.
 */
export const EXAMPLE_LINEAGE_ID = "example-impact";

/** IMPACT as its repository has it, under a new local id. */
export function createExampleProtocol(): StudyProtocol {
  const protocol = structuredClone((defaultProtocolFile("demo-impact") as { projects: StudyProtocol[] }).projects[0]);
  return { ...protocol, id: generateId() };
}
