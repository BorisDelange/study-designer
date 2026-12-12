import { useMemo, useState } from "react";
import { Calendar, CheckCircle2, ClipboardList, GitBranch, History, LayoutTemplate, Loader2, RefreshCw, Rocket, User } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useUrlTab } from "@/hooks/use-url-tab";
import { readStoredProtocols } from "@/lib/study-designer/persistence";
import { localizedText, pageFields, templateNav, DEFAULT_TEMPLATE_ID } from "@/lib/study-designer/protocol-template";
import {
  asDefaultTemplate,
  bumpVersion,
  compareVersions,
  currentVersion,
  DEFAULT_TEMPLATE_SOURCE,
  defaultTemplateRepository,
  hasUnpublishedChanges,
  protocolsUsing,
  publishVersion,
  readTemplateFiles,
  type LibraryTemplate,
} from "@/lib/study-designer/protocol-template-library";
import { fetchTemplateFiles } from "@/lib/study-designer/linkr-catalog";
import ConfirmDialog from "../ui/ConfirmDialog";
import { storeExportFiles } from "./template-files";
import { blockingProblems } from "@/lib/study-designer/template-edit";
import { projectDisplayName } from "@/lib/study-designer/project-names";
import { FormField, FormTextarea } from "../ui/FormField";
import { MarkdownEditor } from "../ui/MarkdownEditor";
import { LicensePanel } from "../ui/LicensePanel";
import TemplateExportsPanel from "./TemplateExportsPanel";
import { useWorkspace } from "./workspace-context";

const TABS = ["overview", "readme", "license", "exports", "versions"] as const;
type Tab = (typeof TABS)[number];

function formatDate(iso: string | undefined, locale: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString(locale === "en" ? "en-GB" : "fr-FR", { day: "numeric", month: "long", year: "numeric" });
}

/**
 * A template's Summary, Linkr's entity tabs: Overview (its name and description, what it holds,
 * the protocols that follow it), Readme, Licence, Exports (the documents its protocols are
 * written out as) and Versions (publish the draft, the versions published).
 */
export default function TemplateSummary() {
  const ws = useWorkspace();
  const { template, t, locale } = ws;
  const [tab, setTab] = useUrlTab({ key: `template-summary:${template.id}`, tabs: TABS, defaultTab: "overview" });
  const editable = true;
  const published = ws.entry.versions.at(-1)?.version;

  return (
    <div className="space-y-4">
      <div>
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="text-2xl font-bold text-foreground">{localizedText(template.name, locale)}</h2>
          {published ? <Badge variant="outline">v{published}</Badge> : <Badge variant="outline">{t("sd.ptpl.draft")}</Badge>}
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
        </div>
      </div>

      <Tabs value={tab} onValueChange={(v) => setTab(v as Tab)}>
        <TabsList variant="line" className="self-start!">
          {TABS.map((id) => (
            <TabsTrigger key={id} value={id}>
              {t(`sd.ptpl.tab.${id}`)}
            </TabsTrigger>
          ))}
        </TabsList>
        <TabsContent value="overview">
          <Overview />
        </TabsContent>
        <TabsContent value="readme">
          <div className="rounded-xl border bg-card p-5 shadow-sm">
            <MarkdownEditor label={t("sd.summary.tabReadme")} hideLabel value={template.readme ?? ""} onChange={(readme) => ws.change({ ...template, readme })} readOnly={!editable} minRows={12} placeholder={t("sd.ptpl.readmePlaceholder")} />
          </div>
        </TabsContent>
        <TabsContent value="license">
          <LicensePanel license={template.license} onChange={(license) => ws.change({ ...template, license })} editable={editable} t={t} locale={locale} />
        </TabsContent>
        <TabsContent value="exports">
          <TemplateExportsPanel />
        </TabsContent>
        <TabsContent value="versions">
          <Versions />
        </TabsContent>
      </Tabs>
    </div>
  );
}

function Overview() {
  const ws = useWorkspace();
  const { template, t, locale, lang } = ws;
  const protocols = useMemo(() => protocolsUsing(template.lineageId, readStoredProtocols()), [template.lineageId]);
  const groups = templateNav(template, t, locale);
  const pages = groups.reduce((n, g) => n + g.sections.length, 0);
  const fields = template.sections.reduce((n, s) => n + (s.kind === "fields" ? pageFields(s).length : 0), 0);

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <section className="space-y-4 rounded-xl border bg-card p-5 shadow-sm" aria-label={t("sd.ptpl.identity")}>
        <h3 className="flex items-center gap-2 text-sm font-semibold text-foreground">
          <LayoutTemplate size={14} />
          {t("sd.ptpl.identity")}
        </h3>
        <FormField
          label={t("sd.ptpl.name")}
          value={template.name[lang] ?? ""}
          onChange={(v) => ws.change({ ...template, name: { ...template.name, [lang]: v } })}
          placeholder={localizedText(template.name, locale)}
          readOnly={false}
          info={t("sd.labels.inPageLanguage")}
        />
        <FormTextarea
          label={t("sd.ptpl.descriptionLabel")}
          value={template.description[lang] ?? ""}
          onChange={(v) => ws.change({ ...template, description: { ...template.description, [lang]: v } })}
          placeholder={localizedText(template.description, locale)}
          readOnly={false}
          rows={3}
        />
        <label className="flex items-start gap-2 text-sm">
          <input
            type="checkbox"
            className="mt-0.5"
            checked={template.options?.modes ?? false}
            disabled={false}
            onChange={(e) => ws.change({ ...template, options: { ...template.options, modes: e.target.checked } })}
          />
          <span>
            <span className="font-medium text-foreground">{t("sd.ptpl.modes")}</span>
            <span className="block text-xs text-muted-foreground">{t("sd.ptpl.modesDesc")}</span>
          </span>
        </label>
        <p className="text-xs text-muted-foreground">{t("sd.ptpl.counts").replace("{groups}", String(groups.length)).replace("{pages}", String(pages)).replace("{fields}", String(fields))}</p>
      </section>
      <section className="space-y-3 rounded-xl border bg-card p-5 shadow-sm" aria-label={t("sd.ptpl.usedBy")}>
        <h3 className="flex items-center gap-2 text-sm font-semibold text-foreground">
          <ClipboardList size={14} />
          {t("sd.ptpl.usedBy")}
        </h3>
        {protocols.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("sd.ptpl.usedByNone")}</p>
        ) : (
          <ul className="space-y-1 text-sm">
            {protocols.map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-2">
                <span className="truncate">{projectDisplayName(p, t("sd.project.untitled"))}</span>
                <Badge variant="outline" className="shrink-0">
                  v{p.template?.version ?? "1.0.0"}
                </Badge>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

/** The draft and the versions published: *Publish version x.y.z*, then the history. */
function Versions() {
  const ws = useWorkspace();
  const { entry, t, locale } = ws;
  const last = entry.versions.at(-1)?.version;
  const changed = hasUnpublishedChanges(entry);
  const blocking = blockingProblems(ws.problems);
  const [error, setError] = useState<string | null>(null);

  const publish = (version: string) => {
    try {
      ws.changeEntry(publishVersion(entry, version));
      setError(null);
    } catch {
      setError(t("sd.ptpl.versionTaken"));
    }
  };

  return (
    <div className="max-w-3xl space-y-4">
      {entry.template.id === DEFAULT_TEMPLATE_ID && <DefaultTemplateUpdate />}
      {(
        <section className="space-y-3 rounded-xl border bg-card p-5 shadow-sm" aria-label={t("sd.ptpl.publish")}>
          <h3 className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <Rocket size={14} />
            {t("sd.ptpl.publish")}
          </h3>
          <p className="text-sm text-muted-foreground">{changed ? t("sd.ptpl.draftChanged") : t("sd.ptpl.draftSame").replace("{version}", last ?? "")}</p>
          {blocking.length > 0 ? (
            <p className="text-sm text-destructive">{t("sd.ptpl.publishBlocked")}</p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {last ? (
                (["patch", "minor", "major"] as const).map((part) => (
                  <Button key={part} variant="outline" size="sm" disabled={!changed} onClick={() => publish(bumpVersion(last, part))}>
                    {t(`sd.ptpl.publish.${part}`)} <span className="font-mono">{bumpVersion(last, part)}</span>
                  </Button>
                ))
              ) : (
                <Button size="sm" onClick={() => publish(entry.template.version || "1.0.0")}>
                  {t("sd.ptpl.publishFirst").replace("{version}", entry.template.version || "1.0.0")}
                </Button>
              )}
            </div>
          )}
          {error && <p className="text-xs text-destructive">{error}</p>}
          <p className="text-xs text-muted-foreground">{t("sd.ptpl.publishInfo")}</p>
        </section>
      )}
      <section className="space-y-3 rounded-xl border bg-card p-5 shadow-sm" aria-label={t("sd.ptpl.history")}>
        <h3 className="flex items-center gap-2 text-sm font-semibold text-foreground">
          <History size={14} />
          {t("sd.ptpl.history")}
        </h3>
        {entry.versions.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("sd.ptpl.noVersion")}</p>
        ) : (
          <ul className="space-y-1.5 text-sm">
            {[...entry.versions].reverse().map((v, i) => (
              <li key={v.version} className="flex items-center gap-2">
                <CheckCircle2 size={14} className={i === 0 ? "text-emerald-600" : "text-muted-foreground"} />
                <span className="font-mono">v{v.version}</span>
                {v.publishedAt && <span className="text-xs text-muted-foreground">{formatDate(v.publishedAt, locale)}</span>}
                {i === 0 && <Badge variant="secondary">{t("sd.ptpl.latest")}</Badge>}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

/**
 * The default template's repository: where the version shipped with the app comes from, and,
 * on request only (the one network call here), its newest version, installed in its place.
 * Installing over changes asks first; *Reset* goes back to the version shipped.
 */
function DefaultTemplateUpdate() {
  const ws = useWorkspace();
  const { entry, t } = ws;
  const [state, setState] = useState<{ kind: "idle" | "checking" | "installing" } | { kind: "error"; message: string } | { kind: "latest"; version: string } | { kind: "newer"; read: LibraryTemplate; files: Map<string, ArrayBuffer> }>({ kind: "idle" });
  const [confirm, setConfirm] = useState(false);
  const current = currentVersion(entry).version;
  const repo = DEFAULT_TEMPLATE_SOURCE.url.replace(/\.git$/, "");

  async function check() {
    setState({ kind: "checking" });
    try {
      const read = await readTemplateFiles(await fetchTemplateFiles(defaultTemplateRepository()));
      const own = read && asDefaultTemplate(read.entry);
      if (!read || !own) return setState({ kind: "error", message: t("sd.ptpl.updateNotTemplate") });
      const version = currentVersion(own).version;
      setState(compareVersions(version, current) > 0 ? { kind: "newer", read: own, files: read.files } : { kind: "latest", version: current });
    } catch {
      setState({ kind: "error", message: t("sd.ptpl.updateError") });
    }
  }

  async function install() {
    if (state.kind !== "newer") return;
    const { read, files } = state;
    setState({ kind: "installing" });
    try {
      await storeExportFiles(files);
      ws.changeEntry(read);
      setState({ kind: "latest", version: currentVersion(read).version });
    } catch {
      setState({ kind: "error", message: t("sd.ptpl.storageError") });
    }
  }

  return (
    <section className="space-y-3 rounded-xl border bg-card p-5 shadow-sm" aria-label={t("sd.ptpl.repository")}>
      <h3 className="flex items-center gap-2 text-sm font-semibold text-foreground">
        <GitBranch size={14} />
        {t("sd.ptpl.repository")}
      </h3>
      <p className="text-sm text-muted-foreground">
        {t("sd.ptpl.repositoryShipped").replace("{version}", DEFAULT_TEMPLATE_SOURCE.version).replace("{ref}", DEFAULT_TEMPLATE_SOURCE.ref)}{" "}
        <a href={repo} target="_blank" rel="noreferrer" className="text-foreground underline underline-offset-2">
          {repo.replace(/^https:\/\//, "")}
        </a>
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="outline" size="sm" className="gap-1.5" disabled={state.kind === "checking" || state.kind === "installing"} onClick={() => void check()}>
          {state.kind === "checking" ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />}
          {t("sd.ptpl.checkUpdates")}
        </Button>
        {state.kind === "newer" && (
          <Button size="sm" onClick={() => (ws.entry.template.id === DEFAULT_TEMPLATE_ID && hasUnpublishedChanges(entry) ? setConfirm(true) : void install())}>
            {t("sd.ptpl.installVersion").replace("{version}", currentVersion(state.read).version)}
          </Button>
        )}
        {state.kind === "latest" && <span className="text-sm text-emerald-700 dark:text-emerald-400">{t("sd.ptpl.upToDate").replace("{version}", state.version)}</span>}
        {state.kind === "error" && <span className="text-sm text-destructive">{state.message}</span>}
      </div>
      <p className="text-xs text-muted-foreground">{t("sd.ptpl.repositoryInfo")}</p>
      <ConfirmDialog
        open={confirm}
        onClose={() => setConfirm(false)}
        onConfirm={() => {
          setConfirm(false);
          void install();
        }}
        title={t("sd.ptpl.installOverTitle")}
        message={t("sd.ptpl.installOverConfirm")}
        confirmLabel={t("sd.ptpl.installOver")}
        cancelLabel={t("sd.dialog.cancel")}
        variant="destructive"
      />
    </section>
  );
}
