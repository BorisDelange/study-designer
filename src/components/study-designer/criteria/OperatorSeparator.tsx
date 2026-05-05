import { cn } from "@/lib/utils";
import type { CriteriaOperator } from "@/lib/study-designer/types";

interface OperatorSeparatorProps {
  operator: CriteriaOperator;
  onToggle: () => void;
  t: (key: string) => string;
}

export function OperatorSeparator({ operator, onToggle, t }: OperatorSeparatorProps) {
  const isAnd = operator === "AND";
  const label = isAnd ? t("sd.criteria.operatorAnd") : t("sd.criteria.operatorOr");

  return (
    <div className="flex items-center justify-center py-1">
      <div className={cn("h-px flex-1", isAnd ? "bg-blue-500/20" : "bg-orange-500/20")} />
      <button
        type="button"
        onClick={onToggle}
        className={cn(
          "mx-2 rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide transition-colors select-none",
          isAnd
            ? "bg-blue-500/10 text-blue-500 hover:bg-blue-500/20 dark:text-blue-400"
            : "bg-orange-500/10 text-orange-500 hover:bg-orange-500/20 dark:text-orange-400",
        )}
      >
        {label}
      </button>
      <div className={cn("h-px flex-1", isAnd ? "bg-blue-500/20" : "bg-orange-500/20")} />
    </div>
  );
}
