import { getStudyDesignerLabels } from "@/lib/i18n";
import { useCallback, useEffect, useMemo, useState, type ComponentType } from "react";
import { ArrowRight, ArrowUpRight, Building2, ClipboardList, Coins, Database, FileText, Globe, Mail, MapPin, Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { DialogShell } from "@/components/ui/dialog-shell";
import { ErrorDialog } from "@/components/ui/error-dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useUrlTab } from "@/hooks/use-url-tab";
import { useProtocolTemplates } from "@/hooks/use-protocol-templates";
import { useCostReferences } from "@/hooks/use-cost-references";
import { useDataModelLibrary } from "@/hooks/use-data-model-library";
import { cn } from "@/lib/utils";
import { readStoredProtocols, STORAGE_KEY as PROTOCOLS_KEY } from "@/lib/study-designer/persistence";
import { protocolView } from "@/lib/study-designer/protocol-texts";
import { projectDisplayName } from "@/lib/study-designer/project-names";
import { localeBase, protocolPath } from "@/lib/study-designer/routes";
import { localizedText } from "@/lib/study-designer/protocol-template";
import { costTableName } from "@/lib/study-designer/cost-references";
import { costTableHref } from "@/lib/study-designer/cost-reference-routes";
import { dataModelHref } from "@/lib/study-designer/data-model-routes";
import { INSTANCE_INFO_KEY, loadInstanceInfo, saveInstanceInfo, type InstanceInfo } from "@/lib/study-designer/instance-info";
import { INSTANCE_ORGANIZATION_KEY, loadInstanceOrganization } from "@/lib/study-designer/instance-organization";
import type { OrganizationFields } from "@/lib/study-designer/organization-library";
import type { StudyProtocol } from "@/lib/study-designer/types";
import { STATUS_STYLE } from "@/components/study-designer/ui/StatusPill";
import { EntityReadmePanel } from "@/components/study-designer/ui/EntityReadmePanel";
import { EntityLicensePanel } from "@/components/study-designer/ui/EntityLicensePanel";
import { MarkdownPreview } from "@/components/study-designer/ui/MarkdownEditor";
import { FormField } from "@/components/study-designer/ui/FormField";
import { readmeText } from "@/lib/study-designer/readme";
import { withText } from "@/lib/study-designer/template-edit";

const TABS = ["overview", "readme", "license"] as const;
type Tab = (typeof TABS)[number];
const MAX_RECENT = 3;

interface Row {
  id: string;
  name: string;
  href: string;
  badge?: { label: string; className: string; dot: string };
}

interface Group {
  key: string;
  title: string;
  icon: ComponentType<{ size?: number; className?: string }>;
  color: string;
  total: number;
  listHref: string;
  rows: Row[];
}

const byUpdated = <T,>(list: T[], at: (x: T) => string | undefined) => [...list].sort((a, b) => (at(b) ?? "").localeCompare(at(a) ?? ""));

/** The stored protocols as a page in `locale` shows them: each free text in its language, else in the other. */
function protocolsIn(locale: string): StudyProtocol[] {
  return readStoredProtocols().map((p) => {
    try {
      return protocolView(p, locale);
    } catch {
      return p;
    }
  });
}

/**
 * Study Designer's Summary, above the protocols, as a Linkr workspace's: a card with its name and
 * what it is for, its organisation at the right (Settings); then Overview (its README beside the
 * latest protocols, templates, cost tables and data models, and a count of each), README and
 * Licence. Study Designer stands where a workspace does, with no level above.
 */
export default function SummaryApp({ locale }: { locale: string }) {
  const labels = getStudyDesignerLabels(locale);
  const t = useCallback((key: string) => labels[key] || key, [labels]);
  const prefix = localeBase(locale);
  const [tab, setTab] = useUrlTab<Tab>({ key: "summary", tabs: TABS, defaultTab: "overview" });
  const [info, setInfo] = useState<InstanceInfo | null>(null);
  const [org, setOrg] = useState<OrganizationFields | null>(null);
  const [protocols, setProtocols] = useState<StudyProtocol[]>([]);
  const [editing, setEditing] = useState(false);
  const [storageError, setStorageError] = useState(false);
  const { templates } = useProtocolTemplates();
  const { tables } = useCostReferences(locale);
  const { models } = useDataModelLibrary();

  // Read once, then again when another tab changes them (a protocol renamed, this page edited there).
  useEffect(() => {
    setInfo(loadInstanceInfo());
    setOrg(loadInstanceOrganization());
    setProtocols(protocolsIn(locale));
    const onStorage = (e: StorageEvent) => {
      if (e.key === null || e.key === PROTOCOLS_KEY) setProtocols(protocolsIn(locale));
      if (e.key === null || e.key === INSTANCE_INFO_KEY) setInfo(loadInstanceInfo());
      if (e.key === null || e.key === INSTANCE_ORGANIZATION_KEY) setOrg(loadInstanceOrganization());
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [locale]);

  // A browser that refuses to store (private browsing, quota): the edit is not lost silently.
  const change = (next: InstanceInfo) => {
    try {
      saveInstanceInfo(next);
      setInfo(loadInstanceInfo());
    } catch (err) {
      console.error("Saving this Study Designer's information failed:", err);
      setStorageError(true);
    }
  };

  const groups: Group[] = useMemo(
    () => [
      {
        key: "protocols",
        title: t("sd.nav.protocols"),
        icon: ClipboardList,
        color: "text-violet-500",
        total: protocols.length,
        listHref: `${prefix}/`,
        rows: byUpdated(protocols, (p) => p.updatedAt)
          .slice(0, MAX_RECENT)
          .map((p) => {
            const status = p.generalInfo?.status || "draft";
            return { id: p.id, name: projectDisplayName(p, t("sd.project.untitled")), href: protocolPath(prefix, p, protocols, "summary"), badge: { label: t(`sd.status.${status}`), className: STATUS_STYLE[status]?.pill ?? "", dot: STATUS_STYLE[status]?.dot ?? "" } };
          }),
      },
      {
        key: "templates",
        title: t("sd.nav.templates"),
        icon: FileText,
        color: "text-blue-500",
        total: templates.length,
        listHref: `${prefix}/templates`,
        rows: byUpdated(templates, (e) => e.template.updatedAt)
          .slice(0, MAX_RECENT)
          .map((e) => ({ id: e.template.id, name: localizedText(e.template.name, locale) || e.template.id, href: `${prefix}/templates?${new URLSearchParams({ t: e.template.id })}` })),
      },
      {
        key: "costs",
        title: t("sd.nav.costReferences"),
        icon: Coins,
        color: "text-emerald-500",
        total: tables.length,
        listHref: `${prefix}/cost-references`,
        rows: byUpdated(tables, (e) => e.table.updatedAt)
          .slice(0, MAX_RECENT)
          .map((e) => ({ id: e.table.id, name: costTableName(e.table, locale) || e.table.id, href: costTableHref(`${prefix}/cost-references`, e, tables) })),
      },
      {
        key: "models",
        title: t("sd.nav.dataModels"),
        icon: Database,
        color: "text-sky-500",
        total: models.length,
        listHref: `${prefix}/data-models`,
        rows: byUpdated(models, (m) => m.updatedAt)
          .slice(0, MAX_RECENT)
          .map((m) => ({ id: m.id, name: m.label || m.id, href: dataModelHref(`${prefix}/data-models`, m, models) })),
      },
    ],
    [protocols, templates, tables, models, t, prefix, locale],
  );

  if (!info) return null;
  const name = localizedText(info.name, locale) || "Study Designer";
  const description = localizedText(info.description, locale);

  return (
    <div className="flex min-h-full flex-col gap-4 px-6 pt-6 pb-4">
      {/* As a Linkr workspace's header: what it is at the left, its organisation at the right. */}
      <Card className="shrink-0 py-0">
        <CardContent className="flex gap-0 p-0">
          <div className="group/head relative min-w-0 flex-1 p-5">
            <h1 className="text-lg leading-tight font-semibold text-card-foreground">{name}</h1>
            <p className="mt-1.5 text-sm text-muted-foreground">{description || t("sd.home.descriptionEmpty")}</p>
            <Button variant="ghost" size="icon-sm" className="absolute top-3 right-3 text-muted-foreground" aria-label={t("sd.home.edit")} title={t("sd.home.edit")} onClick={() => setEditing(true)}>
              <Pencil size={14} />
            </Button>
          </div>
          <a href={`${prefix}/settings?tab=organization`} className="flex max-w-[300px] shrink-0 items-center border-l px-5 no-underline transition-colors hover:bg-accent/50" data-testid="summary-organization">
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10">
                <Building2 size={18} className="text-primary" />
              </div>
              {org ? (
                <div className="min-w-0">
                  <div className="flex min-w-0 items-center gap-2">
                    <p className="truncate text-sm font-medium text-card-foreground">{localizedText(org.name, locale)}</p>
                    {org.type && <span className="shrink-0 rounded-full bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">{org.type === "other" && org.customType ? localizedText(org.customType, locale) : t(`sd.org.type.${org.type}`)}</span>}
                  </div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-muted-foreground">
                    {(org.location || org.country) && (
                      <span className="flex items-center gap-1">
                        <MapPin size={10} />
                        {[org.location, org.country].filter(Boolean).join(", ")}
                      </span>
                    )}
                    {org.website && (
                      <span className="flex items-center gap-1">
                        <Globe size={10} />
                        {org.website}
                      </span>
                    )}
                    {org.email && (
                      <span className="flex items-center gap-1">
                        <Mail size={10} />
                        {org.email}
                      </span>
                    )}
                  </div>
                </div>
              ) : (
                <p className="text-xs text-muted-foreground">{t("sd.home.noOrganization")}</p>
              )}
            </div>
          </a>
        </CardContent>
      </Card>

      <Tabs value={tab} onValueChange={(v) => setTab(v as Tab)} className="flex min-h-0 flex-1 flex-col">
        <TabsList variant="line" className="self-start!">
          <TabsTrigger value="overview">{t("sd.summary.tabOverview")}</TabsTrigger>
          <TabsTrigger value="readme">{t("sd.summary.tabReadme")}</TabsTrigger>
          <TabsTrigger value="license">{t("sd.summary.tabLicense")}</TabsTrigger>
        </TabsList>
        <TabsContent value="overview" className="flex min-h-0 flex-1 flex-col gap-4">
          <div className="grid min-h-[24rem] flex-1 grid-cols-1 gap-4 lg:grid-cols-2">
            <section aria-label={t("sd.summary.tabReadme")} className="flex min-h-0 flex-col rounded-xl border bg-card p-5 shadow-sm">
              <div className="flex shrink-0 items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-foreground">{t("sd.summary.tabReadme")}</h3>
                <Button variant="ghost" className="h-6 gap-1 px-2 text-xs" onClick={() => setTab("readme")}>
                  {t("sd.summary.viewFull")}
                  <ArrowUpRight size={12} />
                </Button>
              </div>
              <div className="mt-3 min-h-0 flex-1 overflow-y-auto">{readmeText(info.readme, locale).trim() ? <MarkdownPreview content={readmeText(info.readme, locale)} className="px-0" /> : <p className="text-xs text-muted-foreground">{t("sd.home.readmeEmpty")}</p>}</div>
            </section>
            <section aria-label={t("sd.home.recent")} className="flex min-h-0 flex-col gap-4 overflow-auto rounded-xl border bg-card p-5 shadow-sm">
              {groups.map((g) => (
                <div key={g.key} className="shrink-0">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <g.icon size={14} className={g.color} />
                      <h3 className="text-sm font-semibold">{g.title}</h3>
                      <span className="text-[10px] text-muted-foreground tabular-nums">{g.total}</span>
                    </div>
                    {g.total > 0 && (
                      <a href={g.listHref} className="flex items-center gap-1 text-xs text-muted-foreground no-underline hover:text-foreground">
                        {t("sd.home.viewAll")}
                        <ArrowRight size={10} />
                      </a>
                    )}
                  </div>
                  <div className="mt-2 space-y-1">
                    {g.rows.length ? (
                      g.rows.map((r) => (
                        <a key={r.id} href={r.href} className="flex w-full items-center gap-2 rounded-md bg-muted/50 px-3 py-1.5 text-left no-underline transition-colors hover:bg-accent">
                          <g.icon size={13} className={cn("shrink-0", g.color)} />
                          <span className="flex-1 truncate text-xs text-foreground">{r.name}</span>
                          {r.badge && (
                            <span className={cn("inline-flex shrink-0 items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-medium", r.badge.className)}>
                              <span className={cn("size-1.5 rounded-full", r.badge.dot)} />
                              {r.badge.label}
                            </span>
                          )}
                        </a>
                      ))
                    ) : (
                      <p className="text-xs text-muted-foreground">{t("sd.home.groupEmpty")}</p>
                    )}
                  </div>
                </div>
              ))}
            </section>
          </div>
          <div className="grid shrink-0 grid-cols-2 gap-4 lg:grid-cols-4">
            {groups.map((g) => (
              <a key={g.key} href={g.listHref} className="flex items-center gap-3 rounded-xl border bg-card p-4 no-underline shadow-sm transition-colors hover:bg-accent/50" data-testid="summary-stat">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-muted">
                  <g.icon size={18} className={g.color} />
                </span>
                <span>
                  <span className="block text-xl font-semibold text-foreground tabular-nums">{g.total}</span>
                  <span className="block text-xs text-muted-foreground">{g.title}</span>
                </span>
              </a>
            ))}
          </div>
        </TabsContent>
        <TabsContent value="readme" className="flex min-h-[60vh] flex-1 flex-col">
          <EntityReadmePanel value={info.readme} onSave={(readme) => change({ ...info, readme })} placeholder={t("sd.home.readmePlaceholder")} emptyText={t("sd.home.readmeEmpty")} />
        </TabsContent>
        <TabsContent value="license" className="flex min-h-[60vh] flex-1 flex-col">
          <EntityLicensePanel license={info.license} onChange={(license) => change({ ...info, license })} />
        </TabsContent>
      </Tabs>

      <EditDialog info={info} open={editing} onOpenChange={setEditing} onSave={change} t={t} locale={locale} />
      <ErrorDialog open={storageError} onClose={() => setStorageError(false)} title={t("sd.home.errorTitle")} message={t("sd.home.storageError")} />
    </div>
  );
}

/** Its name and what it is for, in a dialog, as Linkr edits a workspace: in the page's language, the other's kept. */
function EditDialog({ info, open, onOpenChange, onSave, t, locale }: { info: InstanceInfo; open: boolean; onOpenChange: (open: boolean) => void; onSave: (info: InstanceInfo) => void; t: (key: string) => string; locale: string }) {
  const l = locale === "en" ? "en" : "fr";
  const other = l === "fr" ? "en" : "fr";
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  useEffect(() => {
    if (!open) return;
    setName(info.name[l] ?? "");
    setDescription(info.description[l] ?? "");
  }, [open, info, l]);
  return (
    <DialogShell
      open={open}
      onOpenChange={onOpenChange}
      kind="form"
      title={t("sd.home.edit")}
      onConfirm={() => {
        onSave({ ...info, name: withText(info.name, l, name.trim()), description: withText(info.description, l, description.trim()) });
        onOpenChange(false);
      }}
      confirmDisabled={name.trim() === (info.name[l] ?? "") && description.trim() === (info.description[l] ?? "")}
      dirtyTracked
    >
      <FormField label={t("sd.home.name")} value={name} onChange={setName} placeholder={info.name[other] || "Study Designer"} info={t("sd.home.nameInfo")} />
      <FormField label={t("sd.generalInfo.description")} value={description} onChange={setDescription} placeholder={info.description[other] || t("sd.home.descriptionPlaceholder")} info={t("sd.labels.inPageLanguage")} />
    </DialogShell>
  );
}
