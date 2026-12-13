import { useState } from "react";
import { ArrowLeft, Check, ExternalLink, Pencil, Repeat, Scale, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import ConfirmDialog from "./ConfirmDialog";
import { cn } from "@/lib/utils";
import { licenseName, licenseUrl, loadLicenseText, STANDARD_LICENSES } from "@/lib/study-designer/protocol-summary";
import type { ProtocolLicense } from "@/lib/study-designer/types";
import { useLabels, useLocale } from "../context/StudyDesignerContext";
import { MarkdownEditor, MarkdownPreview } from "./MarkdownEditor";
import { PanelButton } from "./EntityReadmePanel";

/**
 * An entity's licence, as Linkr's Licence tab: the whole page, read by default (the licence's
 * name, what it allows, a link to its official text, then its text), with *Change*, *Edit* and
 * *Remove* at the top right. Choosing a licence opens its official text in the editor, side by
 * side with its rendering, kept on *Save*; *Edit* reopens it later. A licence of one's own is
 * named and written there. Used by protocols, templates and cost tables.
 */
export function EntityLicensePanel({ license, onChange, editable = true, className }: { license: ProtocolLicense | undefined; onChange: (license: ProtocolLicense | undefined) => void; editable?: boolean; className?: string }) {
  const t = useLabels();
  const locale = useLocale();
  const [mode, setMode] = useState<"view" | "pick" | "edit">("view");
  const [draft, setDraft] = useState<ProtocolLicense>({ id: "custom", name: "", text: "" });
  const [confirmRemove, setConfirmRemove] = useState(false);
  const url = licenseUrl(license, locale);

  /** Opens the editor on a licence; a standard one with no text yet takes its official text. */
  const edit = async (from: ProtocolLicense) => {
    const text = from.text ?? (from.id === "custom" ? "" : await loadLicenseText(from.id));
    setDraft({ ...from, name: from.id === "custom" ? (from.name ?? "") : undefined, text });
    setMode("edit");
  };
  const custom = draft.id === "custom";

  const bar = (
    <div className="flex min-h-7 items-center justify-end gap-1">
      {mode === "view" && editable && license && (
        <>
          <PanelButton icon={<Repeat size={12} />} label={t("sd.license.change")} onClick={() => setMode("pick")} />
          <PanelButton icon={<Pencil size={12} />} label={t("sd.readme.edit")} onClick={() => void edit(license)} />
          <PanelButton icon={<Trash2 size={12} />} label={t("sd.license.remove")} onClick={() => setConfirmRemove(true)} />
        </>
      )}
      {mode === "pick" && <PanelButton icon={<ArrowLeft size={12} />} label={t("sd.dialog.cancel")} onClick={() => setMode("view")} />}
      {mode === "edit" && (
        <>
          <PanelButton icon={<X size={12} />} label={t("sd.dialog.cancel")} onClick={() => setMode("view")} />
          <PanelButton
            icon={<Check size={12} />}
            label={t("sd.readme.save")}
            primary
            disabled={!draft.text?.trim() || (custom && !draft.name?.trim())}
            onClick={() => {
              onChange(custom ? { id: "custom", name: draft.name?.trim() ?? "", text: draft.text } : { id: draft.id, text: draft.text });
              setMode("view");
            }}
          />
        </>
      )}
    </div>
  );

  let body: React.ReactNode;
  if (mode === "pick") {
    body = (
      <div role="radiogroup" aria-label={t("sd.summary.tabLicense")} className="grid gap-3 p-5 sm:grid-cols-2">
        {STANDARD_LICENSES.map((l) => (
          <button
            key={l.id}
            type="button"
            role="radio"
            aria-checked={license?.id === l.id}
            onClick={() => void edit({ id: l.id })}
            className={cn("rounded-xl border bg-card p-4 text-left transition-colors hover:bg-accent", license?.id === l.id && "border-primary ring-1 ring-primary")}
          >
            <span className="block text-sm font-medium text-foreground">{l.name}</span>
            <span className="mt-0.5 block text-xs text-muted-foreground">{t(`sd.summary.license.${l.id}`)}</span>
          </button>
        ))}
        <button type="button" role="radio" aria-checked={license?.id === "custom"} onClick={() => void edit({ id: "custom", name: "", text: "" })} className="rounded-xl border border-dashed p-4 text-left transition-colors hover:bg-accent">
          <span className="block text-sm font-medium text-foreground">{t("sd.summary.licenseCustom")}</span>
          <span className="mt-0.5 block text-xs text-muted-foreground">{t("sd.summary.licenseCustomDesc")}</span>
        </button>
      </div>
    );
  } else if (mode === "edit") {
    body = (
      <div className="flex min-h-0 flex-1 flex-col gap-3 p-5">
        <div className="space-y-1.5">
          <label htmlFor="sd-license-name" className="text-sm font-medium text-foreground/80">
            {t("sd.summary.licenseName")}
          </label>
          <Input
            id="sd-license-name"
            value={custom ? (draft.name ?? "") : licenseName(draft)}
            onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))}
            disabled={!custom}
            placeholder={t("sd.license.namePlaceholder")}
          />
        </div>
        <MarkdownEditor label={t("sd.summary.licenseTextLabel")} value={draft.text ?? ""} onChange={(text) => setDraft((d) => ({ ...d, text }))} placeholder={t("sd.license.textPlaceholder")} fill split />
      </div>
    );
  } else if (!license) {
    body = (
      <div className="flex flex-col items-start gap-3 p-6">
        <p className="text-sm text-muted-foreground">{t("sd.summary.noLicenseLong")}</p>
        {editable && (
          <Button variant="outline" size="sm" className="gap-1.5" onClick={() => setMode("pick")}>
            <Scale size={14} />
            {t("sd.license.choose")}
          </Button>
        )}
      </div>
    );
  } else {
    body = (
      <div className="space-y-4 p-6">
        <div className="flex items-center gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
            <Scale size={20} />
          </span>
          <div className="min-w-0">
            <p className="text-base font-semibold text-foreground">{licenseName(license) || t("sd.summary.licenseCustom")}</p>
            {license.id !== "custom" && <p className="text-sm text-muted-foreground">{t(`sd.summary.license.${license.id}`)}</p>}
          </div>
        </div>
        {url && (
          <a href={url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-sm underline underline-offset-2">
            {t("sd.summary.licenseText")}
            <ExternalLink size={12} />
          </a>
        )}
        {license.text?.trim() && <MarkdownPreview content={license.text} className="border-t px-0 pt-4" />}
      </div>
    );
  }

  return (
    <section aria-label={t("sd.summary.tabLicense")} className={cn("flex min-h-[28rem] flex-1 flex-col gap-2", className)}>
      {bar}
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto rounded-xl border bg-card shadow-sm">{body}</div>
      <ConfirmDialog
        open={confirmRemove}
        onClose={() => setConfirmRemove(false)}
        onConfirm={() => {
          setConfirmRemove(false);
          onChange(undefined);
        }}
        title={t("sd.license.removeTitle")}
        message={t("sd.license.removeDesc")}
        confirmLabel={t("sd.license.remove")}
        cancelLabel={t("sd.dialog.cancel")}
        variant="destructive"
      />
    </section>
  );
}
