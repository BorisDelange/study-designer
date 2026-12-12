import { authorAsCopy, authorAsReplacement, partitionAuthorImport, type LibraryAuthor } from "./author-library";
import { organizationAsCopy, organizationAsReplacement, partitionOrganizationImport, type Organization } from "./organization-library";
import { ARCHIVE_KINDS, archiveItemName, emptyContents, type ArchiveContents, type ArchiveKind } from "./archive";
import { categoryAsCopy, categoryAsReplacement, partitionCategoryImport, type BadgeCategory } from "./badge-categories";
import { generateId } from "./defaults";
import { asCopy, asReplacement, partitionImport } from "./import-merge";
import { partitionPresetImport, presetAsCopy, presetAsReplacement } from "./schema-presets";
import { partitionTemplateImport, templateAsCopy, templateAsReplacement } from "./protocol-template-library";
import { archivedTemplate, archivedCostTable, type ArchivedCostTable, type ArchivedTemplate } from "./archive";
import { costTableAsCopy, costTableAsReplacement, partitionCostImport } from "./cost-references";
import type { SchemaPresetSaved, StudyProtocol } from "./types";

/**
 * Importing a file on the versioning page: every kind at once, with each kind's own
 * rule for "already here" (the lineage, as on its page). The conflicts are listed with
 * the file and each is decided before the import (`resolveImport`), which then writes
 * everything at once.
 */

export type ArchiveConflict =
  | { kind: "protocols"; incoming: StudyProtocol; existing: StudyProtocol }
  | { kind: "authors"; incoming: LibraryAuthor; existing: LibraryAuthor }
  | { kind: "organizations"; incoming: Organization; existing: Organization }
  | { kind: "templates"; incoming: ArchivedTemplate; existing: ArchivedTemplate }
  | { kind: "schemas"; incoming: SchemaPresetSaved; existing: SchemaPresetSaved }
  | { kind: "costReferences"; incoming: ArchivedCostTable; existing: ArchivedCostTable }
  | { kind: "badgeCategories"; incoming: BadgeCategory; existing: BadgeCategory };

/** What is added as it is, and the conflicts to ask about, in the order of the kinds. */
export function planArchiveImport(local: ArchiveContents, incoming: ArchiveContents): { fresh: ArchiveContents; conflicts: ArchiveConflict[] } {
  const protocols = partitionImport(local.protocols, incoming.protocols);
  const authors = partitionAuthorImport(local.authors, incoming.authors);
  const organizations = partitionOrganizationImport(local.organizations, incoming.organizations);
  const split = partitionTemplateImport(local.templates, incoming.templates);
  const templates = {
    fresh: split.fresh.map(archivedTemplate),
    conflicts: split.conflicts.map((c) => ({ incoming: archivedTemplate(c.incoming), existing: archivedTemplate(c.existing) })),
  };
  const schemas = partitionPresetImport(local.schemas, incoming.schemas);
  const costSplit = partitionCostImport(local.costReferences, incoming.costReferences);
  const costReferences = {
    fresh: costSplit.fresh.map(archivedCostTable),
    conflicts: costSplit.conflicts.map((c) => ({ incoming: archivedCostTable(c.incoming), existing: archivedCostTable(c.existing) })),
  };
  const badgeCategories = partitionCategoryImport(local.badgeCategories, incoming.badgeCategories);
  return {
    fresh: { protocols: protocols.fresh, authors: authors.fresh, organizations: organizations.fresh, templates: templates.fresh, schemas: schemas.fresh, costReferences: costReferences.fresh, badgeCategories: badgeCategories.fresh },
    conflicts: [
      ...protocols.conflicts.map((c) => ({ kind: "protocols" as const, ...c })),
      ...authors.conflicts.map((c) => ({ kind: "authors" as const, ...c })),
      ...organizations.conflicts.map((c) => ({ kind: "organizations" as const, ...c })),
      ...templates.conflicts.map((c) => ({ kind: "templates" as const, ...c })),
      ...schemas.conflicts.map((c) => ({ kind: "schemas" as const, ...c })),
      ...costReferences.conflicts.map((c) => ({ kind: "costReferences" as const, ...c })),
      ...badgeCategories.conflicts.map((c) => ({ kind: "badgeCategories" as const, ...c })),
    ],
  };
}

export type ConflictChoice = "replace" | "keep-both";

/**
 * The element a settled conflict writes, as a one-element `ArchiveContents`:
 * "replace" puts the file's version under the local id, "keep-both" adds a copy with
 * an identity and a name of its own. `local` is what is stored now (copy names avoid it).
 */
export function resolveArchiveConflict(
  conflict: ArchiveConflict,
  choice: ConflictChoice,
  local: ArchiveContents,
  copyLabel: string,
): ArchiveContents {
  const out = emptyContents();
  const replace = choice === "replace";
  switch (conflict.kind) {
    case "protocols":
      out.protocols = [replace ? asReplacement(conflict.incoming, conflict.existing) : asCopy(conflict.incoming, local.protocols, copyLabel)];
      break;
    case "authors":
      out.authors = [replace ? authorAsReplacement(conflict.incoming, conflict.existing) : authorAsCopy(conflict.incoming)];
      break;
    case "organizations":
      out.organizations = [replace ? organizationAsReplacement(conflict.incoming, conflict.existing) : organizationAsCopy(conflict.incoming)];
      break;
    case "templates":
      out.templates = [archivedTemplate(replace ? templateAsReplacement(conflict.incoming, conflict.existing) : templateAsCopy(conflict.incoming, local.templates, { fr: copyLabel, en: copyLabel }))];
      break;
    case "schemas":
      out.schemas = [replace ? presetAsReplacement(conflict.incoming, conflict.existing) : presetAsCopy(conflict.incoming, local.schemas, copyLabel)];
      break;
    case "costReferences":
      out.costReferences = [archivedCostTable(replace ? costTableAsReplacement(conflict.incoming, conflict.existing) : costTableAsCopy(conflict.incoming, { fr: copyLabel, en: copyLabel }))];
      break;
    case "badgeCategories":
      out.badgeCategories = [
        replace ? categoryAsReplacement(conflict.incoming, conflict.existing) : categoryAsCopy(conflict.incoming, local.badgeCategories, copyLabel, generateId()),
      ];
      break;
  }
  return out;
}

/** `local` with `changes` written in: an element of the same id is replaced, any other added. */
export function upsertContents(local: ArchiveContents, changes: ArchiveContents): ArchiveContents {
  const merge = <T extends { id: string }>(items: T[], incoming: T[]): T[] => {
    const byId = new Map(incoming.map((i) => [i.id, i]));
    const kept = items.map((i) => byId.get(i.id) ?? i);
    const known = new Set(items.map((i) => i.id));
    return [...kept, ...incoming.filter((i) => !known.has(i.id))];
  };
  return {
    protocols: merge(local.protocols, changes.protocols),
    authors: merge(local.authors, changes.authors),
    organizations: merge(local.organizations, changes.organizations),
    templates: merge(local.templates, changes.templates),
    schemas: merge(local.schemas, changes.schemas),
    costReferences: merge(local.costReferences, changes.costReferences),
    badgeCategories: merge(local.badgeCategories, changes.badgeCategories),
  };
}

/** A conflict's key in the choices made on the list: its kind and the element of the file. */
export function conflictKey(conflict: { kind: ArchiveKind; incoming: { id: string } }): string {
  return `${conflict.kind}:${conflict.incoming.id}`;
}

/** What to do with an element already here, chosen before the import. */
export type ImportChoice = ConflictChoice | "skip";

/**
 * The whole import, decided up front: the new elements, and each element already here
 * as chosen (`choices`, by `conflictKey`). A conflict with no choice is left as it is.
 * Returns what to write, in one set (copies named against what is written before them),
 * and the tally for the summary.
 */
export function resolveImport(
  current: ArchiveContents,
  incoming: ArchiveContents,
  choices: Record<string, ImportChoice>,
  copyLabel: (kind: ArchiveKind) => string,
): { changes: ArchiveContents; tally: ImportTally } {
  const plan = planArchiveImport(current, incoming);
  let changes = plan.fresh;
  let working = upsertContents(current, plan.fresh);
  let tally = newTally(plan.fresh, plan.conflicts);
  for (const c of plan.conflicts) {
    const choice = choices[conflictKey(c)];
    if (!choice || choice === "skip") continue;
    const resolved = resolveArchiveConflict(c, choice, working, copyLabel(c.kind));
    working = upsertContents(working, resolved);
    changes = upsertContents(changes, resolved);
    tally = tallyConflict(tally, c.kind, choice);
  }
  return { changes, tally };
}

/** The conflict's names: the element in the file, and the local one when it goes by another name. */
export function conflictNames(conflict: ArchiveConflict, untitled: string): { incoming: string; existing: string } {
  return {
    incoming: archiveItemName(conflict.kind, conflict.incoming, untitled),
    existing: archiveItemName(conflict.kind, conflict.existing, untitled),
  };
}

/** What an import did, kind by kind. */
export interface ImportTally {
  added: Record<ArchiveKind, number>;
  replaced: Record<ArchiveKind, number>;
  copied: Record<ArchiveKind, number>;
  /** Conflicts not settled (cancelled): left as they were. */
  skipped: Record<ArchiveKind, number>;
}

const zeros = (): Record<ArchiveKind, number> => ({ protocols: 0, authors: 0, organizations: 0, templates: 0, schemas: 0, costReferences: 0, badgeCategories: 0 });

/** The tally of an import just planned: the fresh elements added, every conflict still unsettled. */
export function newTally(fresh: ArchiveContents, conflicts: ArchiveConflict[]): ImportTally {
  const added = zeros();
  const skipped = zeros();
  for (const k of ARCHIVE_KINDS) added[k] = fresh[k].length;
  for (const c of conflicts) skipped[c.kind] += 1;
  return { added, replaced: zeros(), copied: zeros(), skipped };
}

/** The tally once a conflict of `kind` is settled; a cancelled one stays counted as skipped. */
export function tallyConflict(tally: ImportTally, kind: ArchiveKind, choice: ConflictChoice): ImportTally {
  const field = choice === "replace" ? "replaced" : "copied";
  return {
    ...tally,
    [field]: { ...tally[field], [kind]: tally[field][kind] + 1 },
    skipped: { ...tally.skipped, [kind]: Math.max(0, tally.skipped[kind] - 1) },
  };
}

/** Elements written per kind (added, replaced or copied). */
export function importedCounts(tally: ImportTally): Record<ArchiveKind, number> {
  const out = zeros();
  for (const k of ARCHIVE_KINDS) out[k] = tally.added[k] + tally.replaced[k] + tally.copied[k];
  return out;
}
