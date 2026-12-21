import { useEffect, useState } from "react";
import { Building2, Globe, Mail, MapPin, Pencil, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ErrorDialog } from "@/components/ui/error-dialog";
import ConfirmDialog from "@/components/study-designer/ui/ConfirmDialog";
import OrganizationEditDialog from "@/components/study-designer/authors/OrganizationEditDialog";
import { localizedText } from "@/lib/study-designer/protocol-template";
import { loadInstanceOrganization, saveInstanceOrganization } from "@/lib/study-designer/instance-organization";
import type { OrganizationFields } from "@/lib/study-designer/organization-library";

/**
 * The organisation this Study Designer belongs to, as Linkr's Organizations tab but one: Study
 * Designer stands where a Linkr workspace does, tied to its organisation, with no level above.
 * Set, edited (Linkr's fields) and removed after asking.
 */
export default function OrganizationPanel({ t, locale }: { t: (key: string) => string; locale: string }) {
  const [org, setOrg] = useState<OrganizationFields | null>(null);
  const [editing, setEditing] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [storageError, setStorageError] = useState(false);

  useEffect(() => setOrg(loadInstanceOrganization()), []);

  // A browser that refuses to store (private browsing, quota): the edit is not lost silently.
  const save = (fields: OrganizationFields | null) => {
    try {
      saveInstanceOrganization(fields);
      setOrg(loadInstanceOrganization());
    } catch (err) {
      console.error("Saving the organization failed:", err);
      setStorageError(true);
    }
  };
  const type = org?.type ? (org.type === "other" && org.customType ? localizedText(org.customType, locale) : t(`sd.org.type.${org.type}`)) : "";
  const place = [org?.location, org?.country].filter(Boolean).join(", ");

  return (
    <div className="mt-2">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-foreground">{t("sd.settings.orgTitle")}</h2>
          <p className="mt-0.5 text-xs text-muted-foreground">{t("sd.settings.orgDescription")}</p>
        </div>
        {!org && (
          <Button size="sm" className="gap-1" onClick={() => setEditing(true)}>
            <Plus size={16} />
            {t("sd.settings.orgSet")}
          </Button>
        )}
      </div>

      {!org ? (
        <Card className="mt-4">
          <CardContent className="flex flex-col items-center py-10">
            <Building2 size={32} className="text-muted-foreground" />
            <p className="mt-3 text-sm font-medium text-muted-foreground">{t("sd.settings.orgNone")}</p>
            <p className="mt-1 text-xs text-muted-foreground/60">{t("sd.settings.orgNoneDesc")}</p>
          </CardContent>
        </Card>
      ) : (
        <Card
          className="mt-4 max-w-xl cursor-pointer transition-colors hover:bg-accent/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          role="button"
          tabIndex={0}
          aria-label={localizedText(org.name, locale)}
          onClick={() => setEditing(true)}
          onKeyDown={(e) => {
            if (e.target !== e.currentTarget) return;
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              setEditing(true);
            }
          }}
          data-testid="instance-organization"
        >
          <CardContent className="flex items-start gap-4 p-4">
            <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10">
              <Building2 size={18} className="text-primary" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-sm font-semibold text-card-foreground">{localizedText(org.name, locale)}</p>
                {type && <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground">{type}</span>}
              </div>
              <div className="mt-1.5 space-y-0.5 text-xs text-muted-foreground">
                {place && (
                  <p className="flex items-center gap-1.5">
                    <MapPin size={12} />
                    {place}
                  </p>
                )}
                {org.website && (
                  <p className="flex items-center gap-1.5">
                    <Globe size={12} />
                    {org.website}
                  </p>
                )}
                {org.email && (
                  <p className="flex items-center gap-1.5">
                    <Mail size={12} />
                    {org.email}
                  </p>
                )}
                {org.referenceId && <p className="font-mono">{org.referenceId}</p>}
              </div>
            </div>
            <div className="flex shrink-0 gap-1" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
              <Button variant="ghost" size="icon-sm" aria-label={t("sd.settings.orgEdit")} title={t("sd.settings.orgEdit")} onClick={() => setEditing(true)}>
                <Pencil size={14} />
              </Button>
              <Button variant="ghost" size="icon-sm" className="text-muted-foreground hover:text-destructive" aria-label={t("sd.settings.orgRemove")} title={t("sd.settings.orgRemove")} onClick={() => setRemoving(true)}>
                <Trash2 size={14} />
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      <OrganizationEditDialog
        organization={org}
        open={editing}
        onOpenChange={setEditing}
        onSave={(fields) => save(fields)}
        withNotes={false}
        title={t("sd.settings.orgTitle")}
        t={t}
        locale={locale}
      />
      <ConfirmDialog
        open={removing}
        onClose={() => setRemoving(false)}
        onConfirm={() => {
          setRemoving(false);
          save(null);
        }}
        title={t("sd.settings.orgRemoveTitle")}
        message={t("sd.settings.orgRemoveDesc")}
        confirmLabel={t("sd.settings.orgRemove")}
        cancelLabel={t("sd.dialog.cancel")}
        variant="destructive"
      />
      <ErrorDialog open={storageError} onClose={() => setStorageError(false)} title={t("sd.settings.orgErrorTitle")} message={t("sd.settings.orgStorageError")} />
    </div>
  );
}
