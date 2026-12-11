import {
  Building2,
  Cake,
  Calendar,
  Clock,
  HeartOff,
  Plus,
  Beaker,
  User,
  FolderTree,
  FileText,
} from "lucide-react";
import type { CriterionType } from "@/lib/study-designer/types";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

interface AddCriterionMenuProps {
  onAddCriterion: (type: CriterionType) => void;
  onAddGroup: () => void;
  t: (key: string) => string;
  /**
   * `primary`: the panel's main button, filled, at the top of the list. `inline`: the dashed
   * full-width button at the end of a nested group (Linkr's "add item under a list").
   */
  variant?: "primary" | "inline";
}

const criteriaItems: { type: CriterionType; labelKey: string; icon: typeof User }[] = [
  { type: "age", labelKey: "sd.criteria.type.age", icon: Cake },
  { type: "sex", labelKey: "sd.criteria.type.sex", icon: User },
  { type: "death", labelKey: "sd.criteria.type.death", icon: HeartOff },
  { type: "period", labelKey: "sd.criteria.type.period", icon: Calendar },
  { type: "duration", labelKey: "sd.criteria.type.duration", icon: Clock },
  { type: "care_site", labelKey: "sd.criteria.type.care_site", icon: Building2 },
  { type: "concept", labelKey: "sd.criteria.type.concept", icon: Beaker },
  { type: "text", labelKey: "sd.criteria.type.text", icon: FileText },
];

export function AddCriterionMenu({ onAddCriterion, onAddGroup, t, variant = "inline" }: AddCriterionMenuProps) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        {variant === "primary" ? (
          <Button size="sm" className="gap-1 text-xs">
            <Plus size={14} />
            {t("sd.criteria.addCriterion")}
          </Button>
        ) : (
          <Button variant="outline" size="sm" className="w-full gap-1.5 border-dashed text-xs text-muted-foreground">
            <Plus size={12} />
            {t("sd.criteria.addCriterion")}
          </Button>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent align={variant === "primary" ? "end" : "start"} className="min-w-56">
        <DropdownMenuLabel className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
          {t("sd.criteria.sectionCriteria")}
        </DropdownMenuLabel>
        {criteriaItems.map(({ type, labelKey, icon: Icon }) => (
          <DropdownMenuItem key={type} onClick={() => onAddCriterion(type)}>
            <Icon size={14} />
            {t(labelKey)}
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuLabel className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
          {t("sd.criteria.sectionLogic")}
        </DropdownMenuLabel>
        <DropdownMenuItem onClick={onAddGroup}>
          <FolderTree size={14} />
          {t("sd.criteria.addGroup")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
