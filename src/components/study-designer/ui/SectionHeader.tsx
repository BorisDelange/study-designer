import { useLabels } from "../context/StudyDesignerContext";
import { InfoTip } from "./InfoTip";
import { cn } from "@/lib/utils";

interface SectionHeaderProps {
  title: string;
  /** What the section is for: shown in the info tooltip beside the title, not as a line under it. */
  description?: string;
}

/** A section page's title, with its description behind an info icon. */
export function SectionHeader({ title, description }: SectionHeaderProps) {
  const t = useLabels();
  return (
    <div className="flex items-center gap-1.5">
      <h2 className="text-xl font-bold text-foreground">{title}</h2>
      {description && (
        <InfoTip label={t("sd.info.section")} side="bottom" align="start">
          {description}
        </InfoTip>
      )}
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
