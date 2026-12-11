import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { FieldInfo } from "../../ui/FormField";
export { STATUS_STYLE, StatusPill } from "../../ui/StatusPill";

/**
 * Hues of the General information page: one per field, so a glance tells
 * the fields apart. Tinted squares as on Linkr's cards (docs/ui-patterns.md).
 */
export const HUE = {
  violet: { square: "bg-violet-500/10 text-violet-600 dark:text-violet-400", chip: "bg-violet-100 text-violet-700 dark:bg-violet-950 dark:text-violet-300" },
  blue: { square: "bg-blue-500/10 text-blue-600 dark:text-blue-400", chip: "bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300" },
  amber: { square: "bg-amber-500/10 text-amber-600 dark:text-amber-400", chip: "bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300" },
  emerald: { square: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400", chip: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300" },
  slate: { square: "bg-slate-500/10 text-slate-600 dark:text-slate-400", chip: "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300" },
  rose: { square: "bg-rose-500/10 text-rose-600 dark:text-rose-400", chip: "bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300" },
} as const;
export type Hue = keyof typeof HUE;

export function IconSquare({ icon: Icon, hue, size = "md" }: { icon: LucideIcon; hue: Hue; size?: "sm" | "md" }) {
  return (
    <span className={cn("flex shrink-0 items-center justify-center rounded-lg", size === "md" ? "size-10" : "size-8", HUE[hue].square)}>
      <Icon size={size === "md" ? 20 : 16} />
    </span>
  );
}

/** A value shown as a coloured chip: a category reads faster as a badge than as plain text. */
export function ValueChip({ hue, children }: { hue: Hue; children: ReactNode }) {
  return <span className={cn("inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium", HUE[hue].chip)}>{children}</span>;
}

/**
 * One field of the page as a tile: its icon and hue, its name, then its
 * value (read mode) or its control (edit mode). `htmlFor` ties the name to
 * the control.
 */
export function FactTile({
  icon,
  hue,
  label,
  htmlFor,
  info,
  children,
  className,
}: {
  icon: LucideIcon;
  hue: Hue;
  label: string;
  htmlFor?: string;
  /** What the field expects, in a tooltip beside its name. */
  info?: string;
  children: ReactNode;
  className?: string;
}) {
  const Name = htmlFor ? "label" : "p";
  return (
    <div className={cn("flex items-start gap-3 rounded-xl border bg-card p-4 shadow-sm", className)}>
      <IconSquare icon={icon} hue={hue} />
      <div className="min-w-0 flex-1 space-y-1.5">
        <div className="flex items-center gap-1">
          <Name {...(htmlFor ? { htmlFor } : {})} className="block text-sm font-medium text-foreground/80">
            {label}
          </Name>
          {info && <FieldInfo text={info} />}
        </div>
        <div className="min-w-0 text-sm text-foreground">{children}</div>
      </div>
    </div>
  );
}

export function EmptyValue() {
  return <span className="text-sm text-muted-foreground/50 italic">—</span>;
}
