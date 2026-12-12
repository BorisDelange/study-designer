import { History, Upload } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { bumpVersion } from "@/lib/study-designer/protocol-template-library";
import { hasUnpublishedCostChanges, type LibraryCostTable } from "@/lib/study-designer/cost-references";

/**
 * A table's versions, as a template's: the draft is published as a version (patch, minor or major
 * after the last one), the one budgets take; the versions published, newest first.
 */
export default function CostVersionsPanel({ entry, onPublish, t, locale }: { entry: LibraryCostTable; onPublish: (version: string) => void; t: (key: string) => string; locale: string }) {
  const last = entry.versions.at(-1)?.version;
  const pending = hasUnpublishedCostChanges(entry);
  const options = last ? (["patch", "minor", "major"] as const).map((part) => bumpVersion(last, part)) : ["1.0.0"];
  const date = (iso: string) => (iso ? new Date(iso).toLocaleDateString(locale === "en" ? "en-GB" : "fr-FR", { dateStyle: "long" }) : "");
  return (
    <div className="max-w-3xl space-y-6">
      <section aria-label={t("sd.cost.publishTitle")} className="space-y-2 rounded-lg border p-4">
        <h3 className="text-sm font-medium">{t("sd.cost.publishTitle")}</h3>
        <p className="text-sm text-muted-foreground">{pending ? t("sd.cost.publishInfo") : t("sd.cost.upToDate")}</p>
        <div className="flex flex-wrap gap-2">
          {options.map((v) => (
            <Button key={v} variant="outline" size="sm" className="gap-1.5" disabled={!pending} onClick={() => onPublish(v)}>
              <Upload size={14} />
              {t("sd.cost.publishVersion").replace("{version}", v)}
            </Button>
          ))}
        </div>
      </section>
      <section aria-label={t("sd.cost.versionsTitle")} className="space-y-2">
        <h3 className="text-sm font-medium">{t("sd.cost.versionsTitle")}</h3>
        {entry.versions.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("sd.cost.noVersion")}</p>
        ) : (
          <ul className="divide-y rounded-md border">
            {[...entry.versions].reverse().map((v, i) => (
              <li key={v.version} className="flex items-center gap-3 px-3 py-2 text-sm">
                <History size={14} className="text-muted-foreground" />
                <span className="font-medium">v{v.version}</span>
                {i === 0 && <Badge variant="secondary">{t("sd.cost.current")}</Badge>}
                <span className="ml-auto text-xs text-muted-foreground">{date(v.publishedAt)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
