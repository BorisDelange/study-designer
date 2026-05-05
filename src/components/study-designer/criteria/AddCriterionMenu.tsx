import { useState, useRef, useEffect } from "react";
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

interface AddCriterionMenuProps {
  onAddCriterion: (type: CriterionType) => void;
  onAddGroup: () => void;
  t: (key: string) => string;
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

export function AddCriterionMenu({ onAddCriterion, onAddGroup, t }: AddCriterionMenuProps) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function handleClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-center justify-center gap-1.5 rounded-md border border-dashed border-border px-3 py-2 text-xs text-muted-foreground hover:text-foreground hover:border-foreground/30 hover:bg-accent/50 transition-colors"
      >
        <Plus className="h-3 w-3" />
        {t("sd.criteria.addCriterion")}
      </button>

      {open && (
        <div className="absolute left-0 right-0 z-50 mt-1 rounded-md border border-border bg-popover shadow-lg py-1">
          <div className="px-2 py-1 text-[10px] font-semibold uppercase text-muted-foreground tracking-wide">
            {t("sd.criteria.sectionCriteria")}
          </div>
          {criteriaItems.map(({ type, labelKey, icon: Icon }) => (
            <button
              key={type}
              type="button"
              onClick={() => { onAddCriterion(type); setOpen(false); }}
              className="w-full flex items-center gap-2 px-3 py-1.5 text-xs text-foreground hover:bg-accent transition-colors"
            >
              <Icon className="h-3.5 w-3.5" />
              {t(labelKey)}
            </button>
          ))}
          <div className="my-1 h-px bg-border" />
          <div className="px-2 py-1 text-[10px] font-semibold uppercase text-muted-foreground tracking-wide">
            {t("sd.criteria.sectionLogic")}
          </div>
          <button
            type="button"
            onClick={() => { onAddGroup(); setOpen(false); }}
            className="w-full flex items-center gap-2 px-3 py-1.5 text-xs text-foreground hover:bg-accent transition-colors"
          >
            <FolderTree className="h-3.5 w-3.5" />
            {t("sd.criteria.addGroup")}
          </button>
        </div>
      )}
    </div>
  );
}
