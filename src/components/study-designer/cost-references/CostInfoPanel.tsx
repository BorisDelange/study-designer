import { useId } from "react";
import { ExternalLink, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { TEXTAREA_CLASS } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { generateId } from "@/lib/study-designer/defaults";
import { CURRENCIES, type CostSource, type CostTable, type Currency } from "@/lib/study-designer/cost-references";
import { organizationName, type Organization } from "@/lib/study-designer/organization-library";
import { localizedText } from "@/lib/study-designer/protocol-template";
import { VersionField } from "@/components/ui/version-field";
import { withText } from "@/lib/study-designer/template-edit";
import { FieldLabel } from "../ui/FormField";
import { useConfirmDelete } from "../ui/useConfirmDelete";

type T = (key: string) => string;

/**
 * What a table is, a part per tab of its dialog: General (its name and description in each
 * language, edited in the page's, its currency, the employer or funder it is for, an organisation
 * of the directory), Sources (the documents it comes from), Metadata (its version, set by hand,
 * and its validity).
 */
export default function CostInfoPanel({ table, onChange, organizations, t, locale, part }: { table: CostTable; onChange: (table: CostTable) => void; organizations: Organization[]; t: T; locale: string; part: "general" | "metadata" | "sources" }) {
  const lang = locale === "en" ? "en" : "fr";
  const other = lang === "fr" ? "en" : "fr";
  const ids = { name: useId(), description: useId(), currency: useId(), from: useId(), to: useId(), org: useId(), version: useId() };
  const set = (patch: Partial<CostTable>) => onChange({ ...table, ...patch });
  const { confirmDelete, dialog } = useConfirmDelete(t);
  const orgValue = table.organization?.lineageId ?? (table.organization ? "__kept" : "");

  function setSource(id: string, patch: Partial<CostSource>) {
    set({ sources: table.sources.map((s) => (s.id === id ? { ...s, ...patch } : s)) });
  }

  function removeSource(s: CostSource) {
    // Rows citing it no longer do.
    const unlink = <R extends { sourceId?: string }>(rows: R[] | undefined) => rows?.map((r) => (r.sourceId === s.id ? (({ sourceId: _s, ...rest }) => rest as R)(r) : r));
    const run = () =>
      set({
        sources: table.sources.filter((x) => x.id !== s.id),
        ...(table.salary ? { salary: { ...table.salary, rows: unlink(table.salary.rows)! } } : {}),
        ...(table.units ? { units: unlink(table.units) } : {}),
        ...(table.rates ? { rates: unlink(table.rates) } : {}),
      });
    if (s.title.trim() || s.url) confirmDelete(s.title, run);
    else run();
  }

  if (part === "metadata") {
    return (
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5 sm:col-span-2">
          <FieldLabel label={t("sd.ptpl.version")} htmlFor={ids.version} info={t("sd.cost.versionInfo")} />
          <VersionField id={ids.version} value={table.version} onChange={(version) => set({ version })} labels={{ major: t("sd.version.major"), minor: t("sd.version.minor"), patch: t("sd.version.patch") }} placeholder="0.1.0" />
        </div>
        <div className="space-y-1.5">
          <FieldLabel label={t("sd.cost.validFrom")} htmlFor={ids.from} />
          <Input id={ids.from} type="date" value={table.validFrom ?? ""} onChange={(e) => set({ validFrom: e.target.value || undefined })} />
        </div>
        <div className="space-y-1.5">
          <FieldLabel label={t("sd.cost.validTo")} htmlFor={ids.to} />
          <Input id={ids.to} type="date" value={table.validTo ?? ""} onChange={(e) => set({ validTo: e.target.value || undefined })} />
        </div>
      </div>
    );
  }

  if (part === "general") return (
    <div className="grid gap-4 sm:grid-cols-[1fr_9rem]">
      <div className="space-y-1.5">
        <FieldLabel label={t("sd.cost.name")} htmlFor={ids.name} info={t("sd.labels.inPageLanguage")} required />
        <Input id={ids.name} value={table.name[lang] ?? ""} placeholder={localizedText(table.name, other)} onChange={(e) => set({ name: withText(table.name, lang, e.target.value) })} />
      </div>
      <div className="space-y-1.5">
        <FieldLabel label={t("sd.cost.currency")} htmlFor={ids.currency} />
        <select id={ids.currency} value={table.currency} onChange={(e) => set({ currency: e.target.value as Currency })} className="h-9 w-full rounded-md border bg-transparent px-2 text-sm">
          {CURRENCIES.map((c) => (
            <option key={c} value={c}>
              {t(`sd.cost.currency.${c}`)}
            </option>
          ))}
        </select>
      </div>
      <div className="space-y-1.5 sm:col-span-2">
        <FieldLabel label={t("sd.cost.descriptionField")} htmlFor={ids.description} info={t("sd.labels.inPageLanguage")} />
        <Input id={ids.description} value={table.description?.[lang] ?? ""} placeholder={localizedText(table.description, other)} onChange={(e) => set({ description: withText(table.description, lang, e.target.value) })} />
      </div>
      <div className="space-y-1.5 sm:col-span-2">
        <FieldLabel label={t("sd.cost.organization")} htmlFor={ids.org} info={t("sd.cost.organizationInfo")} />
        <select
          id={ids.org}
          value={orgValue}
          onChange={(e) => {
            const org = organizations.find((o) => o.lineageId === e.target.value);
            if (e.target.value === "__kept") return;
            set({ organization: org ? { lineageId: org.lineageId, name: org.name } : undefined });
          }}
          className="h-9 w-full rounded-md border bg-transparent px-2 text-sm"
        >
          <option value="">—</option>
          {/* An organisation named in a table read from elsewhere, not in this directory: kept by name. */}
          {orgValue === "__kept" && <option value="__kept">{localizedText(table.organization?.name, locale)}</option>}
          {table.organization?.lineageId && !organizations.some((o) => o.lineageId === table.organization?.lineageId) && (
            <option value={table.organization.lineageId}>{localizedText(table.organization.name, locale)}</option>
          )}
          {organizations.map((o) => (
            <option key={o.lineageId} value={o.lineageId}>
              {organizationName(o, locale)}
            </option>
          ))}
        </select>
      </div>
    </div>
  );

  return (
    <div>
      {dialog}
      <section aria-label={t("sd.cost.sources")} className="space-y-2">
        <FieldLabel label={t("sd.cost.sources")} info={t("sd.cost.sourcesInfo")} />
        {table.sources.length === 0 && <p className="text-sm text-muted-foreground">{t("sd.cost.noSource")}</p>}
        <ol className="space-y-2">
          {table.sources.map((s, i) => {
            const n = String(i + 1);
            return (
              <li key={s.id} className="grid grid-cols-[1fr_auto] gap-2 rounded-md border p-2">
                <Input value={s.title} onChange={(e) => setSource(s.id, { title: e.target.value })} aria-label={t("sd.cost.sourceTitleN").replace("{n}", n)} placeholder={t("sd.cost.sourceTitlePlaceholder")} className="h-8" />
                <div className="flex items-center gap-1">
                  <Input value={s.url ?? ""} onChange={(e) => setSource(s.id, { url: e.target.value || undefined })} aria-label={t("sd.cost.sourceUrlN").replace("{n}", n)} placeholder="https://…" type="url" className="h-8" />
                  {s.url && /^https?:\/\//.test(s.url) && (
                    <Button variant="ghost" size="icon-sm" asChild>
                      <a href={s.url} target="_blank" rel="noopener noreferrer" aria-label={t("sd.cost.openSource")}>
                        <ExternalLink size={14} />
                      </a>
                    </Button>
                  )}
                </div>
                <Input value={s.date ?? ""} onChange={(e) => setSource(s.id, { date: e.target.value || undefined })} type="date" aria-label={t("sd.cost.sourceDateN").replace("{n}", n)} className="h-8" />
                <Button variant="ghost" size="icon-sm" className="text-muted-foreground hover:text-destructive" aria-label={t("sd.cost.removeSourceN").replace("{n}", n)} onClick={() => removeSource(s)}>
                  <Trash2 size={14} />
                </Button>
              </li>
            );
          })}
        </ol>
        <Button variant="outline" size="sm" className="gap-1.5" onClick={() => set({ sources: [...table.sources, { id: generateId(), title: "" }] })}>
          <Plus size={14} />
          {t("sd.cost.addSource")}
        </Button>
      </section>
    </div>
  );
}
