import { createContext, useContext } from "react";
import type { LabelLanguage } from "@/lib/study-designer/localized-labels";
import type { ProtocolTemplate } from "@/lib/study-designer/protocol-template";
import type { LibraryTemplate } from "@/lib/study-designer/protocol-template-library";
import type { TemplateProblem } from "@/lib/study-designer/template-edit";

/** What the settings panel at the right shows: the element of the page clicked. */
export type Selection = { kind: "tab"; page: string; id: string } | { kind: "field"; id: string };

/** A page or a group, created or edited in a dialog (the sidebar's *+* menu, its right click). */
export type StructureDialog =
  /** `builtin`: one of the app's pages, copied from the default template. */
  | { kind: "new-page"; builtin?: string; group?: string }
  | { kind: "edit-page"; id: string }
  | { kind: "new-group" }
  | { kind: "edit-group"; id: string };

export interface TemplateWorkspace {
  entry: LibraryTemplate;
  /** The draft (the default template: itself). */
  template: ProtocolTemplate;
  /** Design mode: the structure is edited in place. Off, the pages show as a protocol's. */
  design: boolean;
  pageId: string;
  selection: Selection | null;
  select: (s: Selection | null) => void;
  /** Opens the dialog that creates or edits a page or a group. */
  openDialog: (d: StructureDialog) => void;
  /** Asks before deleting what is named; `run` on confirm. */
  confirmDelete: (name: string | undefined, run: () => void, message?: string) => void;
  /** Saves the draft as changed. */
  change: (next: ProtocolTemplate) => void;
  /** Saves the entry (a version published). */
  changeEntry: (next: LibraryTemplate) => void;
  goToPage: (pageId: string) => void;
  /** Opens an HTML or Markdown export in its editor over the page; null closes it. */
  editExport: (id: string | null) => void;
  problems: TemplateProblem[];
  /** The language the labels are written in: the page's. */
  lang: LabelLanguage;
  t: (key: string) => string;
  locale: string;
}

export const TemplateWorkspaceContext = createContext<TemplateWorkspace | null>(null);

export function useWorkspace(): TemplateWorkspace {
  const ws = useContext(TemplateWorkspaceContext);
  if (!ws) throw new Error("useWorkspace outside a template workspace");
  return ws;
}

/** The problems that point at a page (its own, its tabs', its fields'). */
export function pageProblems(problems: TemplateProblem[], pageId: string): TemplateProblem[] {
  return problems.filter((p) => ("page" in p && p.page === pageId) || (p.kind === "missing-text" && p.target === "page" && p.id === pageId));
}
