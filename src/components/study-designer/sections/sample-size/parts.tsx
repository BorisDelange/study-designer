import type { ReactNode } from "react";
import { Info } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import type { FieldKey } from "@/lib/study-designer/sample-size-methods";
import { cn } from "@/lib/utils";

const STEPS: Partial<Record<FieldKey, number | "any">> = {
  parameters: 1, lrN: 1, lr: "any", mean: "any", sd: "any", rate: 0.001, timepoint: 0.1, meanFollowUp: 0.1,
};

interface NumberFieldProps {
  field: FieldKey;
  label: string;
  value: string;
  onChange: (value: string) => void;
}

export function NumberField({ field, label, value, onChange }: NumberFieldProps) {
  const id = `sd-ss-${field}`;
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} type="number" inputMode="decimal" step={STEPS[field] ?? 0.01} value={value} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}

export function FieldGroup({ title, children, className }: { title: string; children: ReactNode; className?: string }) {
  return (
    <section className={cn("space-y-3", className)}>
      <h3 className="text-sm font-medium text-foreground">{title}</h3>
      {children}
    </section>
  );
}

export const fieldGrid = "grid grid-cols-1 items-end gap-3 sm:grid-cols-2 lg:grid-cols-4";

interface ReferencesInfoProps {
  t: (key: string) => string;
}

/** The info icon beside the calculator's title: the sources of its methods. */
export function ReferencesInfo({ t }: ReferencesInfoProps) {
  return (
    <TooltipProvider delayDuration={150}>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button variant="ghost" size="icon-xs" aria-label={t("sd.sampleSize.references")} className="text-muted-foreground">
            <Info />
          </Button>
        </TooltipTrigger>
        <TooltipContent variant="card" side="bottom" align="start" className="max-w-md space-y-2 text-left text-pretty">
          <p className="font-medium">{t("sd.sampleSize.references")}</p>
          <p>
            {t("sd.sampleSize.ref.riley")}{" "}
            <a href="https://doi.org/10.1136/bmj.m441" target="_blank" rel="noopener noreferrer" className="text-violet-600 underline underline-offset-2 dark:text-violet-400">
              doi:10.1136/bmj.m441
            </a>
          </p>
          <p className="text-muted-foreground">{t("sd.sampleSize.ref.rileyNote")}</p>
          <p className="text-muted-foreground">{t("sd.sampleSize.ref.classic")}</p>
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}
