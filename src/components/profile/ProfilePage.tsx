import { getStudyDesignerLabels } from "@/lib/i18n";
import { useEffect, useId, useMemo, useState } from "react";
import { PROFESSIONS } from "@/lib/study-designer/person";
import { Check, Info } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import AccountPanel from "@/components/server/AccountPanel";
import { isServerMode } from "@/lib/deployment";
import { ErrorDialog } from "@/components/ui/error-dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PageContainer, PageHeader } from "@/components/ui/page-header";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { EMPTY_PROFILE, isValidOrcid, profileStore, type UserProfile } from "@/lib/user-profile";

const NONE = "__none__";

/**
 * The user's profile, after Linkr's Profile page (features/settings/ProfilePage.tsx, Account
 * card): who you are, kept in this browser only, and stamped on what you create.
 */
export default function ProfilePage({ locale }: { locale: string }) {
  const labels = getStudyDesignerLabels(locale);
  const t = (key: string) => labels[key] ?? key;
  const ids = useId();
  const [baseline, setBaseline] = useState<UserProfile>(EMPTY_PROFILE);
  const [draft, setDraft] = useState<UserProfile>(EMPTY_PROFILE);
  const [saved, setSaved] = useState(false);
  const [storageError, setStorageError] = useState(false);

  useEffect(() => {
    void profileStore.read().then((p) => {
      setBaseline(p);
      setDraft(p);
    });
  }, []);

  const dirty = useMemo(() => JSON.stringify(draft) !== JSON.stringify(baseline), [draft, baseline]);
  const orcidInvalid = draft.orcid.trim() !== "" && !isValidOrcid(draft.orcid);

  function set<K extends keyof UserProfile>(key: K, value: string) {
    setDraft((d) => ({ ...d, [key]: value }));
    setSaved(false);
  }

  async function save() {
    // A browser that refuses to store (private browsing, quota): the profile stays as typed, and says so.
    let p: UserProfile;
    try {
      await profileStore.write(draft);
      p = await profileStore.read();
    } catch (err) {
      console.error("Saving the profile failed:", err);
      setStorageError(true);
      return;
    }
    setBaseline(p);
    setDraft(p);
    setSaved(true);
  }

  const field = (key: keyof UserProfile, label: string, props: React.ComponentProps<typeof Input> = {}) => (
    <div className="space-y-1.5">
      <Label htmlFor={`${ids}-${key}`}>{label}</Label>
      <Input id={`${ids}-${key}`} value={draft[key]} onChange={(e) => set(key, e.target.value)} {...props} />
    </div>
  );

  return (
    <PageContainer>
      <PageHeader title={t("sd.profile.title")} description={t("sd.profile.desc")} />

      <Card className="mt-6 gap-5 p-6">
        <div className="flex items-start gap-2.5 rounded-md border border-blue-200 bg-blue-50 px-3 py-2.5 text-sm text-blue-800 dark:border-blue-900 dark:bg-blue-950 dark:text-blue-300">
          <Info size={16} className="mt-0.5 shrink-0" />
          <p>{t("sd.profile.notice")}</p>
        </div>

        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (dirty && !orcidInvalid) save();
          }}
        >
          <div className="grid gap-4 sm:grid-cols-2">
            {field("firstName", t("sd.generalInfo.authorFirstName"), { autoComplete: "given-name" })}
            {field("lastName", t("sd.generalInfo.authorLastName"), { autoComplete: "family-name" })}
          </div>
          {field("email", t("sd.generalInfo.authorEmail"), { type: "email", autoComplete: "email" })}
          {field("affiliation", t("sd.profile.affiliation"), { autoComplete: "organization" })}
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor={`${ids}-profession`}>{t("sd.generalInfo.authorProfession")}</Label>
              <Select value={draft.profession || NONE} onValueChange={(v) => set("profession", v === NONE ? "" : v)}>
                <SelectTrigger id={`${ids}-profession`} className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>{t("sd.profile.noProfession")}</SelectItem>
                  {PROFESSIONS.map((p) => (
                    <SelectItem key={p} value={p}>{t(`sd.profession.${p}`)}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={`${ids}-orcid`}>{t("sd.generalInfo.authorOrcid")}</Label>
              <Input
                id={`${ids}-orcid`}
                value={draft.orcid}
                placeholder="0000-0000-0000-0000"
                aria-invalid={orcidInvalid || undefined}
                onChange={(e) => set("orcid", e.target.value)}
              />
              {orcidInvalid && <p className="text-xs text-destructive">{t("sd.profile.orcidInvalid")}</p>}
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            {saved && !dirty && (
              <span className="flex items-center gap-1 text-xs text-muted-foreground" role="status">
                <Check size={14} className="text-emerald-600" />
                {t("sd.profile.saved")}
              </span>
            )}
            <Button type="submit" disabled={!dirty || orcidInvalid}>
              {t("sd.profile.save")}
            </Button>
          </div>
        </form>
      </Card>
      {isServerMode() && <AccountPanel t={t} locale={locale} />}
      <ErrorDialog open={storageError} onClose={() => setStorageError(false)} title={t("sd.profile.errorTitle")} message={t("sd.profile.storageError")} />
    </PageContainer>
  );
}
