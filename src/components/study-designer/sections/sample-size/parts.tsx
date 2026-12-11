import type { ComponentType, ReactNode } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { InfoTip } from "../../ui/InfoTip";
import { FieldInfo } from "../../ui/FormField";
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
  /** What the field expects, behind an info icon beside its label. */
  info?: string;
  className?: string;
}

export function NumberField({ field, label, value, onChange, info, className }: NumberFieldProps) {
  const id = `sd-ss-${field}`;
  return (
    <div className={cn("space-y-2", className)}>
      {/* min-h-5: a label with an info icon and one without sit on the same line. */}
      <div className="flex min-h-5 items-center gap-1">
        <Label htmlFor={id} className="whitespace-nowrap">{label}</Label>
        {info && <FieldInfo text={info} />}
      </div>
      <Input id={id} type="number" inputMode="decimal" step={STEPS[field] ?? 0.01} value={value} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}

type GroupIcon = ComponentType<{ size?: number; className?: string; "aria-hidden"?: boolean }>;

/** A group's heading: an icon and a semibold title, so it reads apart from the fields' labels. */
export function GroupHeading({ icon: Icon, children }: { icon: GroupIcon; children: ReactNode }) {
  return (
    <span className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
      <Icon size={15} aria-hidden className="shrink-0 text-violet-500" />
      {children}
    </span>
  );
}

export function FieldGroup({ title, icon, info, children, className }: { title: string; icon: GroupIcon; info?: string; children: ReactNode; className?: string }) {
  return (
    <section className={cn("space-y-3", className)}>
      <div className="flex items-center gap-1">
        <h3><GroupHeading icon={icon}>{title}</GroupHeading></h3>
        {info && <FieldInfo text={info} />}
      </div>
      {children}
    </section>
  );
}

/** Columns wide enough for the longest label on one line ("Erreur absolue moyenne de prédiction"). */
export const fieldGrid = "grid grid-cols-1 items-end gap-3 sm:grid-cols-[repeat(auto-fill,minmax(19rem,1fr))]";

interface ReferencesInfoProps {
  t: (key: string) => string;
}

/** The info icon beside the calculator's title: the sources of its methods. */
export function ReferencesInfo({ t }: ReferencesInfoProps) {
  return (
    <InfoTip label={t("sd.sampleSize.references")} variant="card" side="bottom" align="start" contentClassName="max-w-md space-y-2 whitespace-normal">
      <p className="font-medium">{t("sd.sampleSize.references")}</p>
      <p>
        {t("sd.sampleSize.ref.riley")}{" "}
        <a href="https://doi.org/10.1136/bmj.m441" target="_blank" rel="noopener noreferrer" className="text-violet-600 underline underline-offset-2 dark:text-violet-400">
          doi:10.1136/bmj.m441
        </a>
      </p>
      <p className="text-muted-foreground">{t("sd.sampleSize.ref.rileyNote")}</p>
      <p className="text-muted-foreground">{t("sd.sampleSize.ref.classic")}</p>
    </InfoTip>
  );
}
