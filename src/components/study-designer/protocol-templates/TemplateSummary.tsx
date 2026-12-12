import { useMemo, useState } from "react";
import { Calendar, ClipboardList, GitBranch, LayoutTemplate, Loader2, RefreshCw, User } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useUrlTab } from "@/hooks/use-url-tab";
import { readStoredProtocols } from "@/lib/study-designer/persistence";
import { localizedText, pageFields, templateNav, DEFAULT_TEMPLATE_ID } from "@/lib/study-designer/protocol-template";
import {
  asDefaultTemplate,
  compareVersions,
  currentVersion,
  DEFAULT_TEMPLATE_SOURCE,
  defaultTemplateEntry,
  defaultTemplateRepository,
  protocolsUsing,
  readTemplateFiles,
  type LibraryTemplate,
} from "@/lib/study-designer/protocol-template-library";
import { fetchTemplateFiles } from "@/lib/study-designer/linkr-catalog";
import ConfirmDialog from "../ui/ConfirmDialog";
import { storeExportFiles } from "./template-files";
import { releaseEntityAttachments, storeEntityAttachmentBytes } from "@/lib/study-designer/archive-store";
import { AttachmentsStoreProvider } from "../context/AttachmentsContext";
import { projectDisplayName } from "@/lib/study-designer/project-names";
import { FieldLabel, FormField, FormTextarea } from "../ui/FormField";
import { VersionField } from "@/components/ui/version-field";
import { EntityReadmePanel } from "../ui/EntityReadmePanel";
import { EntityLicensePanel } from "../ui/EntityLicensePanel";
import TemplateExportsPanel from "./TemplateExportsPanel";
import { useWorkspace } from "./workspace-context";

const TABS = ["overview", "readme", "license", "exports"] as const;
type Tab = (typeof TABS)[number];

function formatDate(iso: string | undefined, locale: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString(locale === "en" ? "en-GB" : "fr-FR", { day: "numeric", month: "long", year: "numeric" });
}

/**
 * A template's Summary, Linkr's entity tabs: Overview (its name and description, what it holds,
 * its version, the protocols that follow it; for the default template, its repository), Readme,
 * Licence and Exports (the documents its protocols are written out as). No versions tab: as in
 * Linkr, the version is a number set by hand, and git keeps the history.
 */
export default function TemplateSummary() {
  const ws = useWorkspace();
  const { template, t, locale } = ws;
  const [tab, setTab] = useUrlTab({ key: `template-summary:${template.id}`, tabs: TABS, defaultTab: "overview" });
  const editable = true;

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
        <TabsContent value="overview">
          <Overview />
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
        <TabsContent value="exports">
          <TemplateExportsPanel />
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
    <div className="space-y-4">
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
        <div className="space-y-1.5">
          <FieldLabel label={t("sd.ptpl.version")} htmlFor="sd-template-version" info={t("sd.ptpl.versionInfo")} />
          <VersionField id="sd-template-version" value={template.version} onChange={(version) => ws.change({ ...template, version })} labels={{ major: t("sd.version.major"), minor: t("sd.version.minor"), patch: t("sd.version.patch") }} />
        </div>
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
      {template.id === DEFAULT_TEMPLATE_ID && <DefaultTemplateUpdate />}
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
  const [state, setState] = useState<{ kind: "idle" | "checking" | "installing" } | { kind: "error"; message: string } | { kind: "latest"; version: string } | { kind: "newer"; read: LibraryTemplate; files: Map<string, ArrayBuffer>; attachmentFiles: Map<string, Uint8Array> }>({ kind: "idle" });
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
      setState(compareVersions(version, current) > 0 ? { kind: "newer", read: own, files: read.files, attachmentFiles: read.attachmentFiles } : { kind: "latest", version: current });
    } catch {
      setState({ kind: "error", message: t("sd.ptpl.updateError") });
    }
  }

  async function install() {
    if (state.kind !== "newer") return;
    const { read, files, attachmentFiles } = state;
    setState({ kind: "installing" });
    try {
      await storeExportFiles(files);
      await storeEntityAttachmentBytes([read.template.attachments], attachmentFiles);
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
          <Button size="sm" onClick={() => (ws.entry.template.id === DEFAULT_TEMPLATE_ID && defaultTemplateEntry([entry]).edited ? setConfirm(true) : void install())}>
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
