import { useMemo } from "react";
import { ArrowUpRight, Calendar, ClipboardList, Layers, User } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useUrlTab } from "@/hooks/use-url-tab";
import { readStoredProtocols } from "@/lib/study-designer/persistence";
import { localizedText, pageFields, templateNav, DEFAULT_TEMPLATE_ID } from "@/lib/study-designer/protocol-template";
import { protocolsUsing } from "@/lib/study-designer/protocol-template-library";
import { localeBase, protocolPath } from "@/lib/study-designer/routes";
import { releaseEntityAttachments } from "@/lib/study-designer/archive-store";
import { AttachmentsStoreProvider } from "../context/AttachmentsContext";
import { projectDisplayName } from "@/lib/study-designer/project-names";
import { MarkdownPreview } from "../ui/MarkdownEditor";
import { EntityReadmePanel } from "../ui/EntityReadmePanel";
import { EntityLicensePanel } from "../ui/EntityLicensePanel";
import TemplateExportsPanel from "./TemplateExportsPanel";
import { useWorkspace } from "./workspace-context";

const TABS = ["overview", "exports", "readme", "license"] as const;
type Tab = (typeof TABS)[number];

function formatDate(iso: string | undefined, locale: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString(locale === "en" ? "en-GB" : "fr-FR", { day: "numeric", month: "long", year: "numeric" });
}

/**
 * A template's Summary, Linkr's entity tabs: Overview (its README and the protocols that follow
 * it), Readme, Licence and Exports (the documents its protocols are written out as). No versions tab: as in
 * Linkr, the version is a number set by hand, and git keeps the history.
 */
export default function TemplateSummary() {
  const ws = useWorkspace();
  const { template, t, locale } = ws;
  const [tab, setTab] = useUrlTab({ key: `template-summary:${template.id}`, tabs: TABS, defaultTab: "overview" });
  const editable = true;
  const groups = templateNav(template, t, locale);
  const pages = groups.reduce((n, g) => n + g.sections.length, 0);
  const fields = template.sections.reduce((n, s) => n + (s.kind === "fields" ? pageFields(s).length : 0), 0);

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <div>
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="text-2xl font-bold text-foreground">{localizedText(template.name, locale)}</h2>
          <Badge variant="outline">v{template.version}</Badge>
          {ws.template.id === DEFAULT_TEMPLATE_ID && <Badge variant="secondary">{t("sd.ptpl.builtIn")}</Badge>}
        </div>
        {localizedText(template.description, locale) && <p className="mt-1 text-sm text-muted-foreground">{localizedText(template.description, locale)}</p>}
        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
          {template.createdAt && (
            <span className="flex items-center gap-1">
              <Calendar size={11} />
              {t("sd.summary.createdAt")} {formatDate(template.createdAt, locale)}
            </span>
          )}
          {template.createdBy && (
            <span className="flex items-center gap-1">
              <User size={11} />
              {t("sd.summary.createdBy")} {template.createdBy}
            </span>
          )}
          <span className="flex items-center gap-1">
            <Layers size={11} />
            {t("sd.ptpl.counts").replace("{groups}", String(groups.length)).replace("{pages}", String(pages)).replace("{fields}", String(fields))}
          </span>
        </div>
      </div>

      <Tabs value={tab} onValueChange={(v) => setTab(v as Tab)} className="flex min-h-0 flex-1 flex-col">
        <TabsList variant="line" className="self-start!">
          {TABS.map((id) => (
            <TabsTrigger key={id} value={id}>
              {t(`sd.ptpl.tab.${id}`)}
            </TabsTrigger>
          ))}
        </TabsList>
        <TabsContent value="overview" className="flex min-h-0 flex-1 flex-col">
          <Overview onViewReadme={() => setTab("readme")} />
        </TabsContent>
        <TabsContent value="readme" className="flex min-h-0 flex-1 flex-col">
          <AttachmentsStoreProvider
            attachments={template.attachments ?? []}
            onChange={(attachments) => ws.change({ ...template, attachments: attachments.length ? attachments : undefined })}
            // After the template is saved without it: its bytes go once nothing holds them.
            onRemoved={(id) => setTimeout(() => void releaseEntityAttachments([id]))}
          >
            <EntityReadmePanel value={template.readme ?? ""} onSave={(readme) => ws.change({ ...template, readme: readme || undefined })} placeholder={t("sd.ptpl.readmePlaceholder")} emptyText={t("sd.readme.empty")} editable={editable} />
          </AttachmentsStoreProvider>
        </TabsContent>
        <TabsContent value="license" className="flex min-h-0 flex-1 flex-col">
          <EntityLicensePanel license={template.license} onChange={(license) => ws.change({ ...template, license })} editable={editable} />
        </TabsContent>
        <TabsContent value="exports" className="flex min-h-0 flex-1 flex-col">
          <TemplateExportsPanel />
        </TabsContent>
      </Tabs>
    </div>
  );
}

/**
 * As a Linkr project's overview: the README, read, the whole height at the left (*View all*
 * opens its tab), and at the right the protocols that follow the template. Its name, description
 * and version are edited from the header's chip, *Edit*.
 */
function Overview({ onViewReadme }: { onViewReadme: () => void }) {
  const ws = useWorkspace();
  const { template, t } = ws;
  const { protocols, all } = useMemo(() => {
    const stored = readStoredProtocols();
    return { protocols: protocolsUsing(template.lineageId, stored), all: stored };
  }, [template.lineageId]);
  const readme = template.readme?.trim() ?? "";
  // Another page of the site: a plain link, loaded in full.
  const protocolHref = (p: (typeof all)[number]) => protocolPath(localeBase(ws.locale), p, all, "summary");

  return (
    <div className="grid min-h-[24rem] flex-1 grid-cols-1 gap-4 pb-1.5 lg:grid-cols-2">
      <section className={CARD} aria-label={t("sd.summary.tabReadme")}>
        <div className="flex shrink-0 items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-foreground">{t("sd.summary.tabReadme")}</h3>
          <Button variant="ghost" className="h-6 gap-1 px-2 text-xs" onClick={onViewReadme}>
            {t("sd.summary.viewFull")}
            <ArrowUpRight size={12} />
          </Button>
        </div>
        <div className="mt-3 min-h-0 flex-1 overflow-y-auto">
          {readme ? (
            <AttachmentsStoreProvider attachments={template.attachments ?? []} onChange={() => {}}>
              <MarkdownPreview content={readme} className="px-0" />
            </AttachmentsStoreProvider>
          ) : (
            <p className="text-xs text-muted-foreground">{t("sd.readme.empty")}</p>
          )}
        </div>
      </section>
      <section className={CARD} aria-label={t("sd.ptpl.usedBy")}>
        <div className="flex shrink-0 items-center gap-2">
          <h3 className="text-sm font-semibold text-foreground">{t("sd.ptpl.usedBy")}</h3>
          <Badge variant="secondary" className="h-4 px-1.5 text-[10px]">
            {protocols.length}
          </Badge>
        </div>
        <div className="mt-3 min-h-0 flex-1 overflow-y-auto">
          {protocols.length === 0 ? (
            <p className="text-xs text-muted-foreground">{t("sd.ptpl.usedByNone")}</p>
          ) : (
            <ul className="space-y-0.5">
              {protocols.map((p) => (
                <li key={p.id}>
                  <a href={protocolHref(p)} className="flex items-center gap-2 rounded-md px-2 py-1.5 text-xs transition-colors hover:bg-accent">
                    <ClipboardList size={12} className="shrink-0 text-violet-600 dark:text-violet-400" />
                    <span className="min-w-0 flex-1 truncate">{projectDisplayName(p, t("sd.project.untitled"))}</span>
                    <span className="shrink-0 font-mono text-[10px] text-muted-foreground">v{p.template?.version ?? "1.0.0"}</span>
                  </a>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
}

const CARD = "flex min-h-0 flex-col rounded-xl border bg-card p-5 shadow-sm";
