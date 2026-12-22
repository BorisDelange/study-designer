import { useId, useState } from "react";
import { ArrowDown, ArrowUp, Plus, RotateCcw, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { ErrorDialog } from "@/components/ui/error-dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useMemberFunctions } from "@/hooks/use-member-functions";
import { useCan } from "@/hooks/use-session";
import { badgeChipClass } from "@/lib/study-designer/badges";
import { DEFAULT_MEMBER_FUNCTIONS, functionName, type MemberFunctionDef } from "@/lib/study-designer/member-functions";
import { statusIdFor } from "@/lib/study-designer/protocol-statuses";
import type { BadgeColor } from "@/lib/study-designer/types";
import { cn } from "@/lib/utils";
import ConfirmDialog from "@/components/study-designer/ui/ConfirmDialog";
import { InfoTip } from "@/components/study-designer/ui/InfoTip";
import { BadgeColorButton } from "@/components/study-designer/ui/ProtocolBadges";
import { SubsectionHeader } from "@/components/study-designer/ui/SectionHeader";
import { LabelField } from "./ProtocolStatusesPanel";

type T = (key: string) => string;
const LANGS = ["fr", "en"] as const;

/**
 * The functions a protocol's members can hold (`member-functions.ts`), in their order: labels in
 * French and English, colour, and whether a function is an assignee (on the card, in *Assigned
 * to*). Removed, it stays on the members that hold it, by its id. The admin's (`instance:edit`).
 */
export default function MemberFunctionsPanel({ t, locale }: { t: T; locale: string }) {
  const { functions, loaded, save } = useMemberFunctions();
  const canEdit = useCan()("instance:edit");
  const [resetting, setResetting] = useState(false);
  const [failed, setFailed] = useState(false);
  const ids = useId();
  const store = async (list: MemberFunctionDef[]) => {
    try {
      await save(list);
      return true;
    } catch {
      setFailed(true);
      return false;
    }
  };
  const patch = (id: string, changes: Partial<MemberFunctionDef>) => void store(functions.map((f) => (f.id === id ? { ...f, ...changes } : f)));
  const move = (i: number, by: number) => {
    const list = [...functions];
    const [f] = list.splice(i, 1);
    list.splice(i + by, 0, f);
    void store(list);
  };
  if (!loaded) return null;
  return (
    <div className="space-y-4" data-testid="member-functions">
      <SubsectionHeader title={t("sd.functions.title")} description={t("sd.functions.info")} />
      {!canEdit && <p className="text-xs text-muted-foreground">{t("sd.functions.readOnly")}</p>}
      <ul className="space-y-2">
        {functions.map((f, i) => (
          <li key={f.id} aria-label={functionName(f.id, locale, functions)}>
            <Card className="gap-3 px-3 py-3">
              <div className="flex flex-wrap items-center gap-3">
                {canEdit && <BadgeColorButton value={f.color} onChange={(color) => patch(f.id, { color })} label={t("sd.badgeCategories.color")} className="size-8" />}
                <span className={cn("rounded-full px-2 py-0.5 text-[10px] font-medium", badgeChipClass(f.color))}>{functionName(f.id, locale, functions)}</span>
                <span className="font-mono text-[10px] text-muted-foreground">{f.id}</span>
                <div className="ml-auto flex items-center gap-3">
                  <div className="flex items-center gap-1.5">
                    <Checkbox id={`${ids}-${f.id}-assignee`} checked={f.assignee} disabled={!canEdit} onCheckedChange={(v) => patch(f.id, { assignee: v === true })} />
                    <Label htmlFor={`${ids}-${f.id}-assignee`} className="text-xs font-normal text-muted-foreground">
                      {t("sd.functions.assignee")}
                    </Label>
                    <InfoTip label={t("sd.info.field")}>{t("sd.functions.assigneeInfo")}</InfoTip>
                  </div>
                  {canEdit && (
                    <div className="flex items-center">
                      <Button variant="ghost" size="icon-sm" aria-label={t("sd.statuses.up")} disabled={i === 0} onClick={() => move(i, -1)}>
                        <ArrowUp size={14} />
                      </Button>
                      <Button variant="ghost" size="icon-sm" aria-label={t("sd.statuses.down")} disabled={i === functions.length - 1} onClick={() => move(i, 1)}>
                        <ArrowDown size={14} />
                      </Button>
                      <Button variant="ghost" size="icon-sm" aria-label={t("sd.functions.delete")} onClick={() => void store(functions.filter((x) => x.id !== f.id))} className="text-destructive hover:text-destructive">
                        <Trash2 size={14} />
                      </Button>
                    </div>
                  )}
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                {LANGS.map((lang) => (
                  <LabelField key={lang} id={`${ids}-${f.id}-${lang}`} label={t(`sd.statuses.label.${lang}`)} value={f.label[lang]} other={f.label[lang === "fr" ? "en" : "fr"]} disabled={!canEdit} t={t} onCommit={(v) => patch(f.id, { label: { ...f.label, [lang]: v } })} />
                ))}
              </div>
            </Card>
          </li>
        ))}
      </ul>
      {canEdit && (
        <>
          <AddFunctionForm functions={functions} t={t} onAdd={(f) => store([...functions, f])} />
          <div className="flex justify-end">
            <Button variant="ghost" size="sm" onClick={() => setResetting(true)}>
              <RotateCcw size={14} />
              {t("sd.functions.reset")}
            </Button>
          </div>
        </>
      )}
      <ConfirmDialog
        open={resetting}
        onClose={() => setResetting(false)}
        onConfirm={() => {
          setResetting(false);
          void store([...DEFAULT_MEMBER_FUNCTIONS]);
        }}
        title={t("sd.functions.resetTitle")}
        message={t("sd.functions.resetDesc")}
        confirmLabel={t("sd.functions.reset")}
        cancelLabel={t("sd.dialog.cancel")}
      />
      <ErrorDialog open={failed} onClose={() => setFailed(false)} title={t("sd.badgeCategories.saveError")} message={t("sd.badgeCategories.saveErrorDesc")} />
    </div>
  );
}

function AddFunctionForm({ functions, t, onAdd }: { functions: readonly MemberFunctionDef[]; t: T; onAdd: (f: MemberFunctionDef) => Promise<boolean> }) {
  const ids = useId();
  const [label, setLabel] = useState({ fr: "", en: "" });
  const [color, setColor] = useState<BadgeColor>("rose");
  const [assignee, setAssignee] = useState(false);
  const canAdd = !!(label.fr.trim() || label.en.trim());
  const add = () => {
    if (!canAdd) return;
    const id = statusIdFor(label.en || label.fr, functions.map((f) => f.id));
    void onAdd({ id, label: { fr: label.fr.trim(), en: label.en.trim() }, color, assignee }).then((ok) => ok && setLabel({ fr: "", en: "" }));
  };
  return (
    <Card className="gap-3 px-3 py-3">
      <p className="text-sm font-medium">{t("sd.functions.add")}</p>
      <div className="flex flex-wrap items-end gap-2">
        {LANGS.map((lang) => (
          <div key={lang} className="min-w-40 flex-1 space-y-1.5">
            <Label htmlFor={`${ids}-${lang}`}>{t(`sd.statuses.label.${lang}`)}</Label>
            <Input id={`${ids}-${lang}`} value={label[lang]} onChange={(e) => setLabel((l) => ({ ...l, [lang]: e.target.value }))} onKeyDown={(e) => e.key === "Enter" && add()} placeholder={t(`sd.functions.placeholder.${lang}`)} />
          </div>
        ))}
        <div className="flex h-9 items-center gap-1.5">
          <Checkbox id={`${ids}-assignee`} checked={assignee} onCheckedChange={(v) => setAssignee(v === true)} />
          <Label htmlFor={`${ids}-assignee`} className="text-xs font-normal">
            {t("sd.functions.assignee")}
          </Label>
        </div>
        <BadgeColorButton value={color} onChange={setColor} label={t("sd.badgeCategories.color")} />
        <Button type="button" variant="outline" className="h-9 gap-1" onClick={add} disabled={!canAdd}>
          <Plus size={14} />
          {t("sd.statuses.addButton")}
        </Button>
      </div>
    </Card>
  );
}
