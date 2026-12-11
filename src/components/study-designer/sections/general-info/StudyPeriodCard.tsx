import { CalendarRange } from "lucide-react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { formatDuration, studyPeriod } from "@/lib/study-designer/study-period";
import { IconSquare } from "./parts";
import { FieldInfo } from "../../ui/FormField";

type T = (key: string) => string;

function longDate(iso: string, locale: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return "";
  return new Date(+m[1], +m[2] - 1, +m[3]).toLocaleDateString(locale, { day: "numeric", month: "long", year: "numeric" });
}

const STATE_STYLE = {
  upcoming: "bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300",
  ongoing: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300",
  past: "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300",
  invalid: "bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300",
} as const;

/**
 * The study period as a timeline: start and end on a bar, the duration, and
 * where today falls (upcoming, ongoing with how far along, over). In edit mode
 * the two dates are fields at the ends of the bar.
 */
export function StudyPeriodCard({
  startDate,
  endDate,
  onChange,
  readOnly,
  locale,
  t,
}: {
  startDate: string;
  endDate: string;
  onChange: (changes: { startDate?: string; endDate?: string }) => void;
  readOnly: boolean;
  locale: string;
  t: T;
}) {
  const period = studyPeriod(startDate, endDate);
  const duration =
    period.days != null
      ? formatDuration(period.days, {
          day: [t("sd.period.day"), t("sd.period.days")],
          month: [t("sd.period.month"), t("sd.period.months")],
          year: [t("sd.period.year"), t("sd.period.years")],
        })
      : "";
  const progress = period.state === "past" ? 1 : period.progress ?? 0;
  const showBar = period.state === "upcoming" || period.state === "ongoing" || period.state === "past";

  const end = (which: "start" | "end") => {
    const value = which === "start" ? startDate : endDate;
    const label = t(which === "start" ? "sd.generalInfo.startDate" : "sd.generalInfo.endDate");
    const id = `sd-period-${which}`;
    return (
      <div className={cn("min-w-0 space-y-1", which === "end" && "text-right")}>
        <div className={cn("flex items-center gap-1", which === "end" && "justify-end")}>
          <label htmlFor={readOnly ? undefined : id} className="block text-sm font-medium text-foreground/80">
            {label}
          </label>
          <FieldInfo text={t(which === "start" ? "sd.generalInfo.startDateInfo" : "sd.generalInfo.endDateInfo")} />
        </div>
        {readOnly ? (
          <p className="text-sm font-medium text-foreground">{longDate(value, locale) || <span className="font-normal text-muted-foreground/50 italic">—</span>}</p>
        ) : (
          <Input
            id={id}
            type="date"
            value={value}
            onChange={(e) => onChange(which === "start" ? { startDate: e.target.value } : { endDate: e.target.value })}
            className={cn("w-40", which === "end" && "ml-auto")}
          />
        )}
      </div>
    );
  };

  return (
    <div className="rounded-xl border bg-card p-4 shadow-sm">
      <div className="flex items-center gap-3">
        <IconSquare icon={CalendarRange} hue="emerald" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium text-foreground/80">{t("sd.report.period")}</p>
          <p className="text-sm font-medium text-foreground">{duration || <span className="font-normal text-muted-foreground/50 italic">{t("sd.period.notSet")}</span>}</p>
        </div>
        {period.state !== "empty" && (
          <span className={cn("rounded-full px-2 py-0.5 text-[10px] font-medium", STATE_STYLE[period.state])}>
            {t(`sd.period.state.${period.state}`)}
            {period.state === "ongoing" && ` · ${Math.round(progress * 100)} %`}
          </span>
        )}
      </div>

      <div className="mt-4 grid grid-cols-[auto_1fr_auto] items-end gap-4">
        {end("start")}
        <div className="pb-2.5" aria-hidden>
          <div className="relative h-2 rounded-full bg-muted">
            {showBar && (
              <div
                className={cn("absolute inset-y-0 left-0 rounded-full", period.state === "past" ? "bg-slate-400" : "bg-emerald-500")}
                style={{ width: `${Math.max(progress * 100, period.state === "upcoming" ? 0 : 2)}%` }}
              />
            )}
            <span className="absolute -left-1 top-1/2 size-3 -translate-y-1/2 rounded-full border-2 border-background bg-emerald-600" />
            <span className="absolute -right-1 top-1/2 size-3 -translate-y-1/2 rounded-full border-2 border-background bg-emerald-600" />
            {period.state === "ongoing" && (
              <span
                className="absolute top-1/2 h-4 w-0.5 -translate-y-1/2 rounded bg-foreground"
                style={{ left: `${progress * 100}%` }}
              />
            )}
          </div>
          {period.state === "ongoing" && (
            <div className="relative mt-1 h-3 text-[10px] text-muted-foreground">
              <span className="absolute -translate-x-1/2" style={{ left: `${progress * 100}%` }}>
                {t("sd.period.today")}
              </span>
            </div>
          )}
        </div>
        {end("end")}
      </div>
      {period.state === "invalid" && <p className="mt-2 text-xs text-destructive">{t("sd.period.invalidHint")}</p>}
    </div>
  );
}
