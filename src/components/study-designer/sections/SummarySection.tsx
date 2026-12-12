import { ArrowRight, BarChart3, BookMarked, Calendar, ClipboardList, FileText, Filter, LayoutDashboard, LayoutTemplate, Library, Paperclip, Scale, Users, Variable, type LucideIcon } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { useUrlTab } from "@/hooks/use-url-tab";
import { cn } from "@/lib/utils";
import { localizedText, protocolTemplate, templateSectionIds } from "@/lib/study-designer/protocol-template";
import { licenseName, licenseUrl, protocolCounts, STANDARD_LICENSES, type ProtocolCount } from "@/lib/study-designer/protocol-summary";
import type { ProtocolLicense, StudyProtocol } from "@/lib/study-designer/types";
import { useStudyDesigner } from "../context/StudyDesignerContext";
import { SectionHeader } from "../ui/SectionHeader";
import { StatusPill } from "../ui/StatusPill";
import { BadgeStrip } from "../ui/ProtocolBadges";
import { MarkdownEditor } from "../ui/MarkdownEditor";

const SUMMARY_TABS = ["overview", "readme", "license"] as const;

const COUNT_ICONS: Record<ProtocolCount["key"], LucideIcon> = {
  authors: Users,
  conceptSets: Library,
  criteria: Filter,
  variables: Variable,
  analyses: BarChart3,
  phases: Calendar,
  references: BookMarked,
  attachments: Paperclip,
};

function formatDate(iso: string | undefined, locale: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString(locale === "en" ? "en-GB" : "fr-FR", { day: "numeric", month: "long", year: "numeric" });
}

/**
 * Where a protocol opens, as a Linkr project opens on its Summary: an overview (what the
 * protocol is, what it holds, its template and licence, the start of its README), its README,
 * and its licence. Every protocol has it, whatever its template (`SUMMARY_SECTION`).
 */
export default function SummarySection() {
  const { activeProject, state, dispatch, t, locale } = useStudyDesigner();
  const [tab, setTab] = useUrlTab({ key: `summary:${activeProject?.id}`, tabs: SUMMARY_TABS, defaultTab: "overview" });
  if (!activeProject) return null;
  const project = activeProject;
  const editable = state.editMode;

  const update = (section: "readme" | "license", data: unknown) => dispatch({ type: "UPDATE_SECTION", projectId: project.id, section, data });

  return (
    <div className="space-y-4">
      <SectionHeader title={t("sd.summary.title")} description={t("sd.summary.desc")} />
      <Tabs value={tab} onValueChange={(v) => setTab(v as (typeof SUMMARY_TABS)[number])}>
        <TabsList>
          <TabsTrigger value="overview" className="gap-1.5 px-3">
            <LayoutDashboard size={14} />
            {t("sd.summary.tabOverview")}
          </TabsTrigger>
          <TabsTrigger value="readme" className="gap-1.5 px-3">
            <FileText size={14} />
            {t("sd.summary.tabReadme")}
          </TabsTrigger>
          <TabsTrigger value="license" className="gap-1.5 px-3">
            <Scale size={14} />
            {t("sd.summary.tabLicense")}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="overview">
          <Overview project={project} onOpenTab={setTab} />
        </TabsContent>

        <TabsContent value="readme">
          {!editable && !project.readme?.trim() ? (
            <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">{t("sd.summary.readmeEmpty")}</p>
          ) : (
            <div className="rounded-xl border bg-card p-4 shadow-sm">
              <MarkdownEditor
                label={t("sd.summary.tabReadme")}
                hideLabel
                value={project.readme ?? ""}
                onChange={(v) => update("readme", v)}
                readOnly={!editable}
                placeholder={t("sd.summary.readmePlaceholder")}
                references={project.references}
                minRows={12}
              />
            </div>
          )}
        </TabsContent>

        <TabsContent value="license">
          <LicensePanel license={project.license} editable={editable} onChange={(l) => update("license", l)} />
        </TabsContent>
      </Tabs>
    </div>
  );
}

function Overview({ project, onOpenTab }: { project: StudyProtocol; onOpenTab: (tab: (typeof SUMMARY_TABS)[number]) => void }) {
  const { dispatch, t, locale } = useStudyDesigner();
  const info = project.generalInfo;
  const template = protocolTemplate(project);
  const pages = new Set(templateSectionIds(template));
  const counts = protocolCounts(project).filter((c) => pages.has(c.section));
  const license = licenseName(project.license);
  const url = licenseUrl(project.license, locale);
  const status = info.status || "draft";

  const about: { label: string; value: React.ReactNode }[] = [
    { label: t("sd.summary.template"), value: `${localizedText(template.name, locale)} · v${template.version}` },
    {
      label: t("sd.summary.tabLicense"),
      value: license ? (
        url ? (
          <a href={url} target="_blank" rel="noopener noreferrer" className="underline">
            {license}
          </a>
        ) : (
          license
        )
      ) : (
        <button type="button" onClick={() => onOpenTab("license")} className="text-muted-foreground underline">
          {t("sd.summary.noLicense")}
        </button>
      ),
    },
    { label: t("sd.summary.createdBy"), value: project.createdBy || "—" },
    { label: t("sd.summary.createdAt"), value: formatDate(project.createdAt, locale) || "—" },
    { label: t("sd.summary.updatedAt"), value: formatDate(project.updatedAt, locale) || "—" },
  ];

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="min-w-0 space-y-4">
        {/* What the protocol is. */}
        <div className="rounded-xl border bg-card p-4 shadow-sm">
          <div className="flex items-start gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-violet-500/10 text-violet-600 dark:text-violet-400">
              <ClipboardList size={20} />
            </span>
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-base font-semibold text-foreground">{info.acronym || info.title || t("sd.project.untitled")}</p>
                <StatusPill status={status} label={t(`sd.status.${status}`)} />
                {info.version && <Badge variant="outline">v{info.version}</Badge>}
              </div>
              {info.acronym && info.title && <p className="text-sm text-muted-foreground">{info.title}</p>}
              {info.description && <p className="whitespace-pre-line pt-2 text-sm leading-6 text-foreground/90">{info.description}</p>}
              <BadgeStrip badges={project.badges ?? []} locale={locale} className="flex-wrap pt-1" />
            </div>
          </div>
        </div>

        {/* What it holds: a tile per page, which opens it. */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4" aria-label={t("sd.summary.contents")} role="list">
          {counts.map((c) => {
            const Icon = COUNT_ICONS[c.key];
            return (
              <button
                key={c.key}
                type="button"
                role="listitem"
                onClick={() => dispatch({ type: "SET_ACTIVE_SECTION", sectionId: c.section })}
                className="flex items-center gap-3 rounded-xl border bg-card p-3 text-left shadow-sm transition-colors hover:bg-accent"
              >
                <Icon size={16} className="shrink-0 text-muted-foreground" />
                <span className="min-w-0">
                  <span className="block text-base font-semibold leading-5 text-foreground">{c.count}</span>
                  <span className="block truncate text-xs text-muted-foreground">{t(`sd.summary.count.${c.key}`)}</span>
                </span>
              </button>
            );
          })}
        </div>

        {/* The README's start. */}
        <div className="rounded-xl border bg-card p-4 shadow-sm">
          <div className="mb-2 flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-foreground">{t("sd.summary.tabReadme")}</h3>
            <button type="button" onClick={() => onOpenTab("readme")} className="inline-flex items-center gap-1 text-xs font-medium text-foreground hover:underline">
              {project.readme?.trim() ? t("sd.summary.readAll") : t("sd.summary.writeReadme")}
              <ArrowRight size={12} />
            </button>
          </div>
          {project.readme?.trim() ? (
            <div className="relative max-h-64 overflow-hidden">
              <MarkdownEditor label={t("sd.summary.tabReadme")} hideLabel value={project.readme} onChange={() => {}} readOnly />
              <div className="pointer-events-none absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-card to-transparent" />
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">{t("sd.summary.readmeEmpty")}</p>
          )}
        </div>
      </div>

      {/* About, as Linkr's entity pages. */}
      <div className="h-fit rounded-xl border bg-card p-4 shadow-sm">
        <h3 className="mb-3 text-sm font-semibold text-foreground">{t("sd.summary.about")}</h3>
        <dl className="space-y-3">
          {about.map((row) => (
            <div key={row.label}>
              <dt className="text-xs text-muted-foreground">{row.label}</dt>
              <dd className="text-sm text-foreground">{row.value}</dd>
            </div>
          ))}
        </dl>
        <div className="mt-3 flex items-center gap-1.5 border-t pt-3 text-xs text-muted-foreground">
          <LayoutTemplate size={12} />
          {t("sd.summary.templateHint")}
        </div>
      </div>
    </div>
  );
}

/** The licence: read, it names it and links its text; edited, one card per choice. */
function LicensePanel({ license, editable, onChange }: { license: ProtocolLicense | undefined; editable: boolean; onChange: (l: ProtocolLicense | undefined) => void }) {
  const { t, locale } = useStudyDesigner();
  const url = licenseUrl(license, locale);

  if (!editable) {
    if (!license) return <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">{t("sd.summary.noLicenseLong")}</p>;
    return (
      <div className="space-y-3 rounded-xl border bg-card p-4 shadow-sm">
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
        {license.id === "custom" && license.text?.trim() && (
          <MarkdownEditor label={licenseName(license)} hideLabel value={license.text} onChange={() => {}} readOnly />
        )}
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
    <div className="space-y-4">
      <div role="radiogroup" aria-label={t("sd.summary.tabLicense")} className="grid gap-3 sm:grid-cols-2">
        {choices.map((c) => (
          <button
            key={c.id}
            type="button"
            role="radio"
            aria-checked={current === c.id}
            onClick={() => onChange(c.id === "none" ? undefined : c.id === "custom" ? { id: "custom", name: license?.id === "custom" ? license.name : "", text: license?.id === "custom" ? license.text : "" } : { id: c.id })}
            className={cn(
              "rounded-xl border bg-card p-4 text-left shadow-sm transition-colors hover:bg-accent",
              current === c.id && "border-primary ring-1 ring-primary",
            )}
          >
            <span className="block text-sm font-medium text-foreground">{c.name}</span>
            <span className="mt-0.5 block text-xs text-muted-foreground">{c.desc}</span>
          </button>
        ))}
      </div>
      {license?.id === "custom" && (
        <div className="space-y-4 rounded-xl border bg-card p-4 shadow-sm">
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
