import { createContext, useContext } from "react";
import { Languages } from "lucide-react";
import { useLabels } from "../context/StudyDesignerContext";
import { InfoTip } from "./InfoTip";
import { cn } from "@/lib/utils";

interface SectionHeaderProps {
  title: string;
  /** What the section is for: shown in the info tooltip beside the title, not as a line under it. */
  description?: string;
  /** A line under the title: which of the page's texts show the other language (`protocol-texts.ts`). */
  note?: string;
}

/**
 * What a page of the protocol's template gives the app's tool it holds (the criteria, the
 * variables…): its own name and help for the tool's title, or "hidden" when the page draws its
 * title itself above the tool.
 */
export const PageHeaderContext = createContext<{ title: string; description?: string; note?: string } | "hidden" | null>(null);

/**
 * What a page of the protocol gives the blocks it holds: showing the tab where a tied field is
 * (the calculator, a result inserted, shows the text it went into).
 */
export const PageTabsContext = createContext<{ showTarget: (target: string) => void } | null>(null);

/** A section page's title, with its description behind an info icon. */
export function SectionHeader(props: SectionHeaderProps) {
  const t = useLabels();
  const page = useContext(PageHeaderContext);
  if (page === "hidden") return null;
  const { title, description, note } = page ? { title: page.title, description: page.description, note: page.note } : props;
  const heading = (
    <div className="flex items-center gap-1.5">
      <h2 className="text-xl font-bold text-foreground">{title}</h2>
      {description && (
        <InfoTip label={t("sd.info.section")} side="bottom" align="start">
          {description}
        </InfoTip>
      )}
    </div>
  );
  if (!note) return heading;
  return (
    <div className="space-y-1">
      {heading}
      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <Languages size={12} className="shrink-0" />
        {note}
      </p>
    </div>
  );
}

interface SubsectionHeaderProps extends SectionHeaderProps {
  id?: string;
  className?: string;
}

/** A heading inside a section page (a card's or a group's title), its description behind an info icon. */
export function SubsectionHeader({ title, description, id, className }: SubsectionHeaderProps) {
  const t = useLabels();
  return (
    <div className="flex items-center gap-1">
      <h3 id={id} className={cn("text-sm font-semibold text-foreground", className)}>{title}</h3>
      {description && (
        <InfoTip label={t("sd.info.section")} side="bottom" align="start">
          {description}
        </InfoTip>
      )}
    </div>
  );
}
