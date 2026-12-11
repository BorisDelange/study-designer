import type { Authored } from "@/lib/user-profile";
import { inspectDocx, type DocxInspection } from "./template-inspect";
import { isDocxName, isZipName, newTemplate, unpackTemplateLibrary, type DocxTemplate } from "./template-library";

/** A file the user chose to import, read into memory. */
export interface PickedFile {
  name: string;
  data: ArrayBuffer;
}

export type TemplateImportProblem =
  | "unsupported" // neither a .docx nor a .zip
  | "unreadable" // not a Word document, or a damaged one
  | "bad-placeholders" // a malformed [[…]]
  | "missing" // named by a library's manifest but absent from it
  | "empty-library"; // a ZIP with no template in it

export interface TemplateImportError {
  /** The file, or for a template inside a library, its name. */
  name: string;
  problem: TemplateImportProblem;
}

function problemOf(inspection: Exclude<DocxInspection, { ok: true }>): TemplateImportProblem {
  return inspection.reason === "bad-placeholders" ? "bad-placeholders" : "unreadable";
}

/**
 * Turns the files a user picked into templates: each `.docx` becomes one, each ZIP
 * (a library exported from the templates page, or a plain ZIP of `.docx`) gives its
 * templates. Every document is checked as the export will read it; the ones that
 * cannot be used are reported, not imported.
 */
export async function readTemplateFiles(
  files: PickedFile[],
  now = new Date(),
  authored?: Authored,
): Promise<{ templates: DocxTemplate[]; errors: TemplateImportError[] }> {
  const templates: DocxTemplate[] = [];
  const errors: TemplateImportError[] = [];

  for (const file of files) {
    if (isDocxName(file.name)) {
      const inspection = inspectDocx(file.data);
      if (inspection.ok) templates.push(newTemplate(file.data, file.name, { now, authored }));
      else errors.push({ name: file.name, problem: problemOf(inspection) });
      continue;
    }
    if (!isZipName(file.name)) {
      errors.push({ name: file.name, problem: "unsupported" });
      continue;
    }
    let unpacked: Awaited<ReturnType<typeof unpackTemplateLibrary>>;
    try {
      unpacked = await unpackTemplateLibrary(file.data, now);
    } catch {
      errors.push({ name: file.name, problem: "unreadable" });
      continue;
    }
    for (const name of unpacked.missing) errors.push({ name, problem: "missing" });
    if (unpacked.templates.length === 0 && unpacked.missing.length === 0) {
      errors.push({ name: file.name, problem: "empty-library" });
    }
    for (const t of unpacked.templates) {
      const inspection = inspectDocx(t.data);
      if (inspection.ok) templates.push(t);
      else errors.push({ name: t.name, problem: problemOf(inspection) });
    }
  }
  return { templates, errors };
}
