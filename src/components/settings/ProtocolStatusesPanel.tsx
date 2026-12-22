import { useEffect, useId, useState } from "react";
import { ArrowDown, ArrowUp, Plus, RotateCcw, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { ErrorDialog } from "@/components/ui/error-dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useProtocolStatuses } from "@/hooks/use-protocol-statuses";
import { useStoredProtocols } from "@/hooks/use-stored-protocols";
import { useCan } from "@/hooks/use-session";
import { DEFAULT_PROTOCOL_STATUSES, STATUS_STAGES, statusIdFor, type ProtocolStatusDef, type StatusStage } from "@/lib/study-designer/protocol-statuses";
import type { BadgeColor } from "@/lib/study-designer/types";
import ConfirmDialog from "@/components/study-designer/ui/ConfirmDialog";
import { InfoTip } from "@/components/study-designer/ui/InfoTip";
import { BadgeColorButton } from "@/components/study-designer/ui/ProtocolBadges";
import { SubsectionHeader } from "@/components/study-designer/ui/SectionHeader";
import { StatusPill } from "@/components/study-designer/ui/StatusPill";

type T = (key: string) => string;
const LANGS = ["fr", "en"] as const;

/**
 * The statuses a protocol can have (`protocol-statuses.ts`), in their order: each with its labels
 * in French and English, its colour, its stage, whether only the research team sets it, how many
 * protocols have it; moved up or down, removed (its protocols keep the id, shown as unknown); then a
 * form to add one, and the defaults to go back to. Server mode: the admin's (`instance:edit`).
 */
export default function ProtocolStatusesPanel({ t, locale }: { t: T; locale: string }) {
  const { statuses, loaded, save } = useProtocolStatuses();
  const { protocols } = useStoredProtocols();
  const canEdit = useCan()("instance:edit");
  const [toDelete, setToDelete] = useState<ProtocolStatusDef | null>(null);
  const [resetting, setResetting] = useState(false);
  const [failed, setFailed] = useState(false);
  const usedBy = (id: string) => (protocols ?? []).filter((p) => (p.generalInfo?.status ?? "") === id).length;

  const store = async (list: ProtocolStatusDef[]): Promise<boolean> => {
    try {
      await save(list);
      return true;
    } catch {
      setFailed(true);
      return false;
    }
  };
  const patch = (id: string, changes: Partial<ProtocolStatusDef>) => void store(statuses.map((s) => (s.id === id ? { ...s, ...changes } : s)));
  const move = (i: number, by: number) => {
    const list = [...statuses];
    const [s] = list.splice(i, 1);
    list.splice(i + by, 0, s);
    void store(list);
  };

  if (!loaded) return null;
  return (
    <div className="space-y-4" data-testid="protocol-statuses">
      <SubsectionHeader title={t("sd.statuses.title")} description={t("sd.statuses.info")} />
      {!canEdit && <p className="text-xs text-muted-foreground">{t("sd.statuses.readOnly")}</p>}
      <ul className="space-y-2">
        {statuses.map((s, i) => (
          <StatusRow
            key={s.id}
            status={s}
            count={usedBy(s.id)}
            first={i === 0}
            last={i === statuses.length - 1}
            canEdit={canEdit}
            t={t}
            locale={locale}
            onPatch={(changes) => patch(s.id, changes)}
            onMove={(by) => move(i, by)}
            onDelete={() => setToDelete(s)}
          />
        ))}
      </ul>
      {canEdit && (
        <>
          <AddStatusForm statuses={statuses} t={t} onAdd={(s) => store([...statuses, s])} />
          <div className="flex justify-end">
            <Button variant="ghost" size="sm" onClick={() => setResetting(true)}>
              <RotateCcw size={14} />
              {t("sd.statuses.reset")}
            </Button>
          </div>
        </>
      )}
      <ConfirmDialog
        open={toDelete !== null}
        onClose={() => setToDelete(null)}
        onConfirm={() => {
          const pending = toDelete;
          setToDelete(null);
          if (pending) void store(statuses.filter((s) => s.id !== pending.id));
        }}
        title={t("sd.statuses.deleteTitle")}
        message={t("sd.statuses.deleteDesc").replace("{count}", String(toDelete ? usedBy(toDelete.id) : 0))}
        confirmLabel={t("sd.confirm.delete")}
        cancelLabel={t("sd.dialog.cancel")}
        variant="destructive"
      />
      <ConfirmDialog
        open={resetting}
        onClose={() => setResetting(false)}
        onConfirm={() => {
          setResetting(false);
          void store([...DEFAULT_PROTOCOL_STATUSES]);
        }}
        title={t("sd.statuses.resetTitle")}
        message={t("sd.statuses.resetDesc")}
        confirmLabel={t("sd.statuses.reset")}
        cancelLabel={t("sd.dialog.cancel")}
      />
      <ErrorDialog open={failed} onClose={() => setFailed(false)} title={t("sd.badgeCategories.saveError")} message={t("sd.badgeCategories.saveErrorDesc")} />
    </div>
  );
}

function StatusRow({
  status,
  count,
  first,
  last,
  canEdit,
  t,
  locale,
  onPatch,
  onMove,
  onDelete,
}: {
  status: ProtocolStatusDef;
  count: number;
  first: boolean;
  last: boolean;
  canEdit: boolean;
  t: T;
  locale: string;
  onPatch: (changes: Partial<ProtocolStatusDef>) => void;
  onMove: (by: number) => void;
  onDelete: () => void;
}) {
  const ids = useId();
  return (
    <li aria-label={status.label[locale === "fr" ? "fr" : "en"] || status.id}>
      <Card className="gap-3 px-3 py-3">
        <div className="flex flex-wrap items-center gap-3">
          {canEdit && <BadgeColorButton value={status.color} onChange={(color) => onPatch({ color })} label={t("sd.badgeCategories.color")} className="size-8" />}
          <StatusPill status={status.id} />
          <span className="font-mono text-[10px] text-muted-foreground">{status.id}</span>
          <div className="ml-auto flex shrink-0 flex-wrap items-center gap-3">
            <span className="text-xs text-muted-foreground">{count ? t(count === 1 ? "sd.statuses.usedByOne" : "sd.statuses.usedBy").replace("{count}", String(count)) : t("sd.statuses.usedByNone")}</span>
            <div className="flex items-center gap-1.5">
              <Label htmlFor={`${ids}-stage`} className="text-xs font-normal text-muted-foreground">
                {t("sd.statuses.stage")}
              </Label>
              <Select value={status.stage} onValueChange={(v) => onPatch({ stage: v as StatusStage })} disabled={!canEdit}>
                <SelectTrigger id={`${ids}-stage`} size="sm" className="w-32">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {STATUS_STAGES.map((stage) => (
                    <SelectItem key={stage} value={stage}>
                      {t(`sd.statuses.stage.${stage}`)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-center gap-1.5">
              <Checkbox id={`${ids}-restricted`} checked={status.restricted} disabled={!canEdit} onCheckedChange={(v) => onPatch({ restricted: v === true })} />
              <Label htmlFor={`${ids}-restricted`} className="text-xs font-normal text-muted-foreground">
                {t("sd.statuses.restricted")}
              </Label>
              <InfoTip label={t("sd.info.field")}>{t("sd.statuses.restrictedInfo")}</InfoTip>
            </div>
            {canEdit && (
              <div className="flex items-center">
                <Button variant="ghost" size="icon-sm" aria-label={t("sd.statuses.up")} disabled={first} onClick={() => onMove(-1)}>
                  <ArrowUp size={14} />
                </Button>
                <Button variant="ghost" size="icon-sm" aria-label={t("sd.statuses.down")} disabled={last} onClick={() => onMove(1)}>
                  <ArrowDown size={14} />
                </Button>
                <Button variant="ghost" size="icon-sm" aria-label={t("sd.statuses.delete")} onClick={onDelete} className="text-destructive hover:text-destructive">
                  <Trash2 size={14} />
                </Button>
              </div>
            )}
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          {LANGS.map((lang) => (
            <LabelField key={lang} id={`${ids}-${lang}`} label={t(`sd.statuses.label.${lang}`)} value={status.label[lang]} other={status.label[lang === "fr" ? "en" : "fr"]} disabled={!canEdit} t={t} onCommit={(v) => onPatch({ label: { ...status.label, [lang]: v } })} />
          ))}
        </div>
      </Card>
    </li>
  );
}

/** A label in one language, saved when the field is left; one language at least stays filled. */
export function LabelField({ id, label, value, other, disabled, t, onCommit }: { id: string; label: string; value: string; other: string; disabled: boolean; t: T; onCommit: (v: string) => void }) {
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);
  const empty = !draft.trim() && !other.trim();
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        value={draft}
        disabled={disabled}
        aria-invalid={empty || undefined}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => {
          if (!empty && draft.trim() !== value.trim()) onCommit(draft.trim());
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") (e.target as HTMLInputElement).blur();
          if (e.key === "Escape") setDraft(value);
        }}
      />
      {empty && <p className="text-xs text-destructive">{t("sd.statuses.labelRequired")}</p>}
    </div>
  );
}

function AddStatusForm({ statuses, t, onAdd }: { statuses: readonly ProtocolStatusDef[]; t: T; onAdd: (s: ProtocolStatusDef) => Promise<boolean> }) {
  const ids = useId();
  const [label, setLabel] = useState({ fr: "", en: "" });
  const [color, setColor] = useState<BadgeColor>("violet");
  const [stage, setStage] = useState<StatusStage>("active");
  const canAdd = !!(label.fr.trim() || label.en.trim());
  const add = () => {
    if (!canAdd) return;
    const id = statusIdFor(label.en || label.fr, statuses.map((s) => s.id));
    void onAdd({ id, label: { fr: label.fr.trim(), en: label.en.trim() }, color, stage, restricted: false }).then((ok) => ok && setLabel({ fr: "", en: "" }));
  };
  return (
    <Card className="gap-3 px-3 py-3">
      <p className="text-sm font-medium">{t("sd.statuses.add")}</p>
      <div className="flex flex-wrap items-end gap-2">
        {LANGS.map((lang) => (
          <div key={lang} className="min-w-40 flex-1 space-y-1.5">
            <Label htmlFor={`${ids}-${lang}`}>{t(`sd.statuses.label.${lang}`)}</Label>
            <Input
              id={`${ids}-${lang}`}
              value={label[lang]}
              onChange={(e) => setLabel((l) => ({ ...l, [lang]: e.target.value }))}
              onKeyDown={(e) => e.key === "Enter" && add()}
              placeholder={t(`sd.statuses.placeholder.${lang}`)}
            />
          </div>
        ))}
        <Select value={stage} onValueChange={(v) => setStage(v as StatusStage)}>
          <SelectTrigger className="w-32" aria-label={t("sd.statuses.stage")}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {STATUS_STAGES.map((s) => (
              <SelectItem key={s} value={s}>
                {t(`sd.statuses.stage.${s}`)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <BadgeColorButton value={color} onChange={setColor} label={t("sd.badgeCategories.color")} />
        <Button type="button" variant="outline" className="h-9 gap-1" onClick={add} disabled={!canAdd}>
          <Plus size={14} />
          {t("sd.statuses.addButton")}
        </Button>
      </div>
    </Card>
  );
}
