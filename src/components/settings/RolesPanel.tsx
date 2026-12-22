import { Fragment, useEffect, useMemo, useState } from "react";
import { CheckCheck, Pencil, Plus, SquareX, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { DialogShell } from "@/components/ui/dialog-shell";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import ConfirmDialog from "@/components/study-designer/ui/ConfirmDialog";
import { InfoTip } from "@/components/study-designer/ui/InfoTip";
import { LocalizedTextField } from "@/components/study-designer/ui/LocalizedTextField";
import { useRoles } from "@/hooks/use-roles";
import { useCan } from "@/hooks/use-session";
import { apiJson, currentSession, storeSession, type Session } from "@/lib/api/client";
import { serverErrorMessage } from "@/lib/api/errors";
import { changedRoles, roleName, rolesChanged, withPermission, type RoleDef } from "@/lib/api/roles";
import { localizedText, type LocalizedText } from "@/lib/study-designer/protocol-template";

type T = (key: string) => string;

/** The groups the catalogue's rows are shown in, by the resource before the colon. */
const GROUPS: { key: string; resources: string[] }[] = [
  { key: "protocols", resources: ["protocol", "status", "stats"] },
  { key: "libraries", resources: ["library", "file", "vocabulary"] },
  { key: "instance", resources: ["instance", "user", "activity", "git"] },
];

/**
 * The roles (server mode), Linkr's matrix: a column a role, a row a permission of the server's
 * catalogue, ticked when the role holds it. Whoever manages the accounts (`user:manage`) ticks them
 * and saves, adds a role (from another's permissions), renames one, and removes one no account
 * holds; the five the instance starts with stay, and the admin's holds every permission.
 */
export default function RolesPanel({ t, locale }: { t: T; locale: string }) {
  const { catalogue, error } = useRoles();
  const canManage = useCan()("user:manage");
  const [draft, setDraft] = useState<RoleDef[] | null>(null);
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<RoleDef | null>(null);
  const [deleting, setDeleting] = useState<RoleDef | null>(null);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState("");
  useEffect(() => setDraft(catalogue ? catalogue.roles : null), [catalogue]);

  const order = useMemo(() => Object.keys(catalogue?.permissions ?? {}), [catalogue]);
  const groups = useMemo(() => {
    const placed = new Set<string>();
    const out = GROUPS.map((g) => {
      const rows = order.filter((p) => g.resources.includes(p.split(":")[0]));
      rows.forEach((p) => placed.add(p));
      return { key: g.key, rows };
    });
    const rest = order.filter((p) => !placed.has(p));
    if (rest.length) out[out.length - 1].rows.push(...rest);
    return out.filter((g) => g.rows.length);
  }, [order]);

  if (!catalogue || !draft) return error ? <p className="text-xs text-destructive">{serverErrorMessage(error, t)}</p> : null;
  const changed = changedRoles(draft, catalogue.roles);
  const name = (r: RoleDef) => roleName(r.id, draft, locale);

  const run = async (work: () => Promise<unknown>): Promise<boolean> => {
    setBusy(true);
    setFailure("");
    try {
      await work();
      // The account's own permissions may have changed: the session carries them.
      const session = currentSession();
      if (session) storeSession({ ...session, user: await apiJson<Session["user"]>("/auth/me") });
      rolesChanged();
      return true;
    } catch (err) {
      setFailure(serverErrorMessage(err, t));
      return false;
    } finally {
      setBusy(false);
    }
  };
  const save = () => run(async () => {
    for (const r of changed) await apiJson(`/roles/${encodeURIComponent(r.id)}`, { method: "PATCH", json: { permissions: r.permissions } });
  });

  return (
    <Card className="gap-4">
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <CardTitle className="text-sm">{t("sd.roles.title")}</CardTitle>
          <p className="text-xs text-muted-foreground">{t("sd.roles.line")}</p>
        </div>
        {canManage && (
          <div className="flex shrink-0 items-center gap-2">
            <Button size="sm" variant="outline" className="gap-1" onClick={() => setAdding(true)}>
              <Plus size={14} />
              {t("sd.roles.add")}
            </Button>
            {changed.length > 0 && (
              <Button size="sm" variant="ghost" disabled={busy} onClick={() => setDraft(catalogue.roles)}>
                {t("sd.roles.cancel")}
              </Button>
            )}
            <Button size="sm" disabled={busy || changed.length === 0} onClick={() => void save()}>
              {t("sd.roles.save")}
            </Button>
          </div>
        )}
      </CardHeader>
      <CardContent className="space-y-3">
        {failure && (
          <p className="text-sm text-destructive" role="alert">
            {failure}
          </p>
        )}
        {changed.length > 0 && <p className="text-xs text-warning">{t("sd.roles.unsaved")}</p>}
        <TooltipProvider delayDuration={300}>
          <div className="overflow-x-auto rounded-lg border">
            <table className="w-full border-collapse text-sm" data-testid="roles-matrix">
              <thead>
                <tr className="border-b bg-muted/40">
                  <th className="sticky left-0 z-10 min-w-64 bg-muted/40 px-3 py-2 text-left font-medium">{t("sd.roles.permission")}</th>
                  {draft.map((r) => (
                    <th key={r.id} scope="col" className="w-32 px-2 py-2 align-top font-medium">
                      <div className="flex flex-col items-center gap-1">
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <span className="block max-w-28 truncate text-center">{name(r)}</span>
                          </TooltipTrigger>
                          <TooltipContent className="max-w-xs">{localizedText(r.description, locale) || name(r)}</TooltipContent>
                        </Tooltip>
                        <span className="text-[10px] font-normal text-muted-foreground">{t(r.users === 1 ? "sd.roles.usersOne" : "sd.roles.users").replace("{count}", String(r.users))}</span>
                        {canManage && (
                          <div className="flex h-6 items-center gap-0.5">
                            <Button variant="ghost" size="icon-xs" aria-label={t("sd.roles.edit").replace("{name}", name(r))} onClick={() => setEditing(r)}>
                              <Pencil size={12} />
                            </Button>
                            {r.system ? (
                              <Badge variant="outline" className="text-[10px] font-normal" title={t("sd.roles.systemInfo")}>
                                {t("sd.roles.system")}
                              </Badge>
                            ) : (
                              <Button
                                variant="ghost"
                                size="icon-xs"
                                className="text-destructive hover:text-destructive"
                                aria-label={t("sd.roles.delete").replace("{name}", name(r))}
                                title={r.users ? t("sd.roles.inUse").replace("{count}", String(r.users)) : undefined}
                                disabled={r.users > 0}
                                onClick={() => setDeleting(r)}
                              >
                                <Trash2 size={12} />
                              </Button>
                            )}
                          </div>
                        )}
                        {canManage && r.editable && (
                          <div className="flex items-center gap-0.5 text-muted-foreground">
                            <Button variant="ghost" size="icon-xs" aria-label={t("sd.roles.all").replace("{name}", name(r))} onClick={() => setDraft((d) => d && d.map((x) => (x.id === r.id ? { ...x, permissions: [...order] } : x)))}>
                              <CheckCheck size={13} />
                            </Button>
                            <Button variant="ghost" size="icon-xs" aria-label={t("sd.roles.none").replace("{name}", name(r))} onClick={() => setDraft((d) => d && d.map((x) => (x.id === r.id ? { ...x, permissions: [] } : x)))}>
                              <SquareX size={13} />
                            </Button>
                          </div>
                        )}
                        {!r.editable && <span className="text-[10px] font-normal text-muted-foreground">{t("sd.roles.adminInfo")}</span>}
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {groups.map((g) => (
                  <Fragment key={g.key}>
                    <tr className="border-b bg-muted/20">
                      <td colSpan={draft.length + 1} className="sticky left-0 px-3 py-1.5 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
                        {t(`sd.roles.group.${g.key}`)}
                      </td>
                    </tr>
                    {g.rows.map((p) => (
                      <tr key={p} className="border-b last:border-0">
                        <th scope="row" className="sticky left-0 z-10 bg-card px-3 py-1.5 pl-5 text-left font-normal">
                          {t(`sd.permission.${p}`)} <span className="ml-1 font-mono text-[10px] text-muted-foreground">{p}</span>
                        </th>
                        {draft.map((r) => (
                          <td key={r.id} className="px-3 py-1.5 text-center">
                            <Checkbox
                              checked={r.permissions.includes(p)}
                              disabled={!canManage || !r.editable || busy}
                              aria-label={t("sd.roles.permissionOf").replace("{permission}", p).replace("{role}", name(r))}
                              onCheckedChange={(v) => setDraft((d) => d && withPermission(d, r.id, p, v === true, order))}
                            />
                          </td>
                        ))}
                      </tr>
                    ))}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
        </TooltipProvider>
        <p className="text-[11px] text-muted-foreground">{t("sd.roles.protocols")}</p>
      </CardContent>

      {adding && (
        <RoleDialog
          t={t}
          locale={locale}
          roles={draft}
          onClose={() => setAdding(false)}
          onSave={(label, description, from) =>
            run(() => apiJson("/roles", { method: "POST", json: { label, description, permissions: draft.find((r) => r.id === from)?.permissions ?? [] } })).then((ok) => ok && setAdding(false))
          }
        />
      )}
      {editing && (
        <RoleDialog
          t={t}
          locale={locale}
          role={editing}
          onClose={() => setEditing(null)}
          onSave={(label, description) => run(() => apiJson(`/roles/${encodeURIComponent(editing.id)}`, { method: "PATCH", json: { label, description } })).then((ok) => ok && setEditing(null))}
        />
      )}
      <ConfirmDialog
        open={deleting !== null}
        onClose={() => setDeleting(null)}
        onConfirm={() => {
          const r = deleting;
          setDeleting(null);
          if (r) void run(() => apiJson(`/roles/${encodeURIComponent(r.id)}`, { method: "DELETE" }));
        }}
        title={t("sd.roles.deleteTitle")}
        message={t("sd.roles.deleteDesc").replace("{name}", deleting ? name(deleting) : "")}
        confirmLabel={t("sd.confirm.delete")}
        cancelLabel={t("sd.dialog.cancel")}
        variant="destructive"
      />
    </Card>
  );
}

const NONE = "__none";

/** A role's name and description, in the page's language; a new one starts from another's permissions. */
function RoleDialog({
  t,
  locale,
  role,
  roles,
  onSave,
  onClose,
}: {
  t: T;
  locale: string;
  role?: RoleDef;
  roles?: readonly RoleDef[];
  onSave: (label: LocalizedText, description: LocalizedText, from: string) => Promise<unknown>;
  onClose: () => void;
}) {
  const [label, setLabel] = useState<LocalizedText>(role?.label ?? { fr: "", en: "" });
  const [description, setDescription] = useState<LocalizedText>(role?.description ?? { fr: "", en: "" });
  const [from, setFrom] = useState<string>("investigator");
  const [busy, setBusy] = useState(false);
  const named = !!(label.fr?.trim() || label.en?.trim());
  return (
    <DialogShell
      open
      onOpenChange={(o) => !o && onClose()}
      title={role ? t("sd.roles.editTitle") : t("sd.roles.addTitle")}
      onConfirm={() => {
        setBusy(true);
        void onSave(label, description, from).finally(() => setBusy(false));
      }}
      confirmLabel={role ? t("sd.dialog.save") : t("sd.roles.create")}
      confirmDisabled={!named || busy}
      busy={busy}
    >
      <LocalizedTextField label={t("sd.roles.name")} text={label} locale={locale} required t={t} onChange={setLabel} placeholder={t("sd.roles.namePlaceholder")} />
      <LocalizedTextField label={t("sd.roles.description")} text={description} locale={locale} t={t} onChange={setDescription} />
      {roles && (
        <div className="space-y-1.5">
          <div className="flex items-center gap-1">
            <Label htmlFor="sd-role-from">{t("sd.roles.copyFrom")}</Label>
            <InfoTip label={t("sd.info.field")}>{t("sd.roles.copyFromInfo")}</InfoTip>
          </div>
          <Select value={from} onValueChange={setFrom}>
            <SelectTrigger id="sd-role-from" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={NONE}>{t("sd.roles.copyNone")}</SelectItem>
              {roles
                .filter((r) => r.editable)
                .map((r) => (
                  <SelectItem key={r.id} value={r.id}>
                    {roleName(r.id, roles, locale)}
                  </SelectItem>
                ))}
            </SelectContent>
          </Select>
        </div>
      )}
    </DialogShell>
  );
}
