import type { ComponentType } from "react";
import { Banknote, Percent, UserRoundCog } from "lucide-react";
import type { CostKind } from "@/lib/study-designer/cost-references";

/** Each kind of row's icon and tint, its label key (a section's heading) and what it holds. */
export const COST_KIND_LOOK: Record<CostKind, { icon: ComponentType<{ size?: number; className?: string }>; tint: string; label: string; desc: string }> = {
  salary: { icon: UserRoundCog, tint: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400", label: "sd.cost.kind.salary", desc: "sd.cost.kindDesc.salary" },
  unit: { icon: Banknote, tint: "bg-sky-500/10 text-sky-600 dark:text-sky-400", label: "sd.cost.kind.unit", desc: "sd.cost.kindDesc.unit" },
  rate: { icon: Percent, tint: "bg-amber-500/10 text-amber-600 dark:text-amber-400", label: "sd.cost.kind.rate", desc: "sd.cost.kindDesc.rate" },
};
