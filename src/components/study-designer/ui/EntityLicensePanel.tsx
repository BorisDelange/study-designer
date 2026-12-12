import { useState } from "react";
import { ArrowLeft, Check, ExternalLink, Pencil, Repeat, Scale, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import ConfirmDialog from "./ConfirmDialog";
import { cn } from "@/lib/utils";
import { licenseName, licenseUrl, STANDARD_LICENSES } from "@/lib/study-designer/protocol-summary";
import type { ProtocolLicense } from "@/lib/study-designer/types";
import { useLabels, useLocale } from "../context/StudyDesignerContext";
import { MarkdownEditor, MarkdownPreview } from "./MarkdownEditor";
import { PanelButton } from "./EntityReadmePanel";

/**
 * An entity's licence, as Linkr's Licence tab: the whole page, read by default (the licence's
 * name, what it allows, a link to its official text; a licence of one's own shows its text), with
 * *Change*, *Edit* (a licence of one's own) and *Remove* at the top right. *Change* lists the
 * licences to pick from; *Edit* writes a licence's name and text, side by side with its rendering.
 * Used by protocols, templates and cost tables.
 */
export function EntityLicensePanel({ license, onChange, editable = true, className }: { license: ProtocolLicense | undefined; onChange: (license: ProtocolLicense | undefined) => void; editable?: boolean; className?: string }) {
  const t = useLabels();
  const locale = useLocale();
  const [mode, setMode] = useState<"view" | "pick" | "edit">("view");
  const [draft, setDraft] = useState<{ name: string; text: string }>({ name: "", text: "" });
  const [confirmRemove, setConfirmRemove] = useState(false);
  const url = licenseUrl(license, locale);

  const edit = (from: ProtocolLicense | undefined) => {
    setDraft({ name: from?.id === "custom" ? (from.name ?? "") : "", text: from?.id === "custom" ? (from.text ?? "") : "" });
    setMode("edit");
  };

  const bar = (
    <div className="flex min-h-7 items-center justify-end gap-1">
      {mode === "view" && editable && license && (
        <>
          <PanelButton icon={<Repeat size={12} />} label={t("sd.license.change")} onClick={() => setMode("pick")} />
          {license.id === "custom" && <PanelButton icon={<Pencil size={12} />} label={t("sd.readme.edit")} onClick={() => edit(license)} />}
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
            disabled={!draft.name.trim() || !draft.text.trim()}
            onClick={() => {
              onChange({ id: "custom", name: draft.name.trim(), text: draft.text });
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
            onClick={() => {
              onChange({ id: l.id });
              setMode("view");
            }}
            className={cn("rounded-xl border bg-card p-4 text-left transition-colors hover:bg-accent", license?.id === l.id && "border-primary ring-1 ring-primary")}
          >
            <span className="block text-sm font-medium text-foreground">{l.name}</span>
            <span className="mt-0.5 block text-xs text-muted-foreground">{t(`sd.summary.license.${l.id}`)}</span>
          </button>
        ))}
        <button type="button" role="radio" aria-checked={license?.id === "custom"} onClick={() => edit(license)} className="rounded-xl border border-dashed p-4 text-left transition-colors hover:bg-accent">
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
          <Input id="sd-license-name" value={draft.name} onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))} placeholder={t("sd.license.namePlaceholder")} />
        </div>
        <MarkdownEditor label={t("sd.summary.licenseTextLabel")} value={draft.text} onChange={(text) => setDraft((d) => ({ ...d, text }))} placeholder={t("sd.license.textPlaceholder")} fill split />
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
        {license.id === "custom" && license.text?.trim() && <MarkdownPreview content={license.text} className="px-0" />}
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
