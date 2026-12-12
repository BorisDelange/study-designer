import { Scale } from "lucide-react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { licenseName, licenseUrl, STANDARD_LICENSES } from "@/lib/study-designer/protocol-summary";
import type { ProtocolLicense } from "@/lib/study-designer/types";
import { MarkdownEditor } from "./MarkdownEditor";

/** The licence: read, it names it and links its text; edited, one card per choice. */
export function LicensePanel({
  license,
  onChange,
  editable,
  t,
  locale,
}: {
  license: ProtocolLicense | undefined;
  onChange: (l: ProtocolLicense | undefined) => void;
  editable: boolean;
  t: (key: string) => string;
  locale: string;
}) {
  const url = licenseUrl(license, locale);

  if (!editable) {
    if (!license) return <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">{t("sd.summary.noLicenseLong")}</p>;
    return (
      <div className="max-w-3xl space-y-3 rounded-xl border bg-card p-5 shadow-sm">
        <div className="flex items-center gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
            <Scale size={20} />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-medium text-foreground">{licenseName(license)}</p>
            {license.id !== "custom" && <p className="text-xs text-muted-foreground">{t(`sd.summary.license.${license.id}`)}</p>}
          </div>
        </div>
        {url && (
          <a href={url} target="_blank" rel="noopener noreferrer" className="text-sm underline">
            {t("sd.summary.licenseText")}
          </a>
        )}
        {license.id === "custom" && license.text?.trim() && <MarkdownEditor label={licenseName(license)} hideLabel value={license.text} onChange={() => {}} readOnly />}
      </div>
    );
  }

  const choices: { id: ProtocolLicense["id"] | "none"; name: string; desc: string }[] = [
    ...STANDARD_LICENSES.map((l) => ({ id: l.id, name: l.name, desc: t(`sd.summary.license.${l.id}`) })),
    { id: "custom", name: t("sd.summary.licenseCustom"), desc: t("sd.summary.licenseCustomDesc") },
    { id: "none", name: t("sd.summary.licenseNone"), desc: t("sd.summary.noLicenseLong") },
  ];
  const current = license?.id ?? "none";

  return (
    <div className="max-w-5xl space-y-4">
      <div role="radiogroup" aria-label={t("sd.summary.tabLicense")} className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {choices.map((c) => (
          <button
            key={c.id}
            type="button"
            role="radio"
            aria-checked={current === c.id}
            onClick={() =>
              onChange(c.id === "none" ? undefined : c.id === "custom" ? { id: "custom", name: license?.id === "custom" ? license.name : "", text: license?.id === "custom" ? license.text : "" } : { id: c.id })
            }
            className={cn("rounded-xl border bg-card p-4 text-left shadow-sm transition-colors hover:bg-accent", current === c.id && "border-primary ring-1 ring-primary")}
          >
            <span className="block text-sm font-medium text-foreground">{c.name}</span>
            <span className="mt-0.5 block text-xs text-muted-foreground">{c.desc}</span>
          </button>
        ))}
      </div>
      {license?.id === "custom" && (
        <div className="space-y-4 rounded-xl border bg-card p-5 shadow-sm">
          <div className="space-y-2">
            <label htmlFor="sd-license-name" className="text-sm font-medium text-foreground/80">
              {t("sd.summary.licenseName")}
            </label>
            <Input id="sd-license-name" value={license.name ?? ""} onChange={(e) => onChange({ ...license, name: e.target.value })} />
          </div>
          <MarkdownEditor label={t("sd.summary.licenseTextLabel")} value={license.text ?? ""} onChange={(text) => onChange({ ...license, text })} minRows={8} />
        </div>
      )}
      {url && (
        <a href={url} target="_blank" rel="noopener noreferrer" className="text-sm underline">
          {t("sd.summary.licenseText")}
        </a>
      )}
    </div>
  );
}
