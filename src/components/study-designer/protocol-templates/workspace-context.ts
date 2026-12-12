import { createContext, useContext } from "react";
import type { LabelLanguage } from "@/lib/study-designer/localized-labels";
import type { ProtocolTemplate } from "@/lib/study-designer/protocol-template";
import type { LibraryTemplate } from "@/lib/study-designer/protocol-template-library";
import type { TemplateProblem } from "@/lib/study-designer/template-edit";

/** What the settings panel shows: the item clicked in the outline or on the page. */
export type Selection =
  | { kind: "group"; id: string }
  | { kind: "page"; id: string }
  | { kind: "tab"; page: string; id: string }
  | { kind: "field"; id: string };

export interface TemplateWorkspace {
  entry: LibraryTemplate;
  /** The draft (the default template: itself). */
  template: ProtocolTemplate;
  /** The default template, built in: shown, never changed. */
  readOnly: boolean;
  /** Design mode: the structure is edited in place. Off, the pages show as a protocol's. */
  design: boolean;
  pageId: string;
  selection: Selection | null;
  select: (s: Selection | null) => void;
  /** Saves the draft as changed. */
  change: (next: ProtocolTemplate) => void;
  /** Saves the entry (a version published). */
  changeEntry: (next: LibraryTemplate) => void;
  goToPage: (pageId: string) => void;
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
