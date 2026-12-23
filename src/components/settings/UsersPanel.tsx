import { useCallback, useEffect, useMemo, useState } from "react";
import { Check, Pencil, Plus, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { DialogShell } from "@/components/ui/dialog-shell";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { RequiredMark } from "@/components/ui/required-mark";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { EmptyState } from "@/components/ui/empty-state";
import { tableLabels } from "@/components/study-designer/ui/table-labels";
import { useColumnVisibility } from "@/hooks/use-column-visibility";
import { useRoles } from "@/hooks/use-roles";
import { useSession } from "@/hooks/use-session";
import { roleName, type RoleDef } from "@/lib/api/roles";
import { localizedText } from "@/lib/study-designer/protocol-template";
import { apiJson, type SessionUser } from "@/lib/api/client";
import { serverErrorMessage } from "@/lib/api/errors";

type T = (key: string) => string;

/** The instance's accounts (server mode): the admin creates them, sets their role, deactivates them. */
export default function UsersPanel({ t, locale }: { t: T; locale: string }) {
  const roles = useRoles().catalogue?.roles ?? [];
  const session = useSession();
  const admin = session?.user.role === "admin";
  const [users, setUsers] = useState<SessionUser[] | null>(null);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState<SessionUser | "new" | null>(null);
  const [visibility, setVisibility] = useColumnVisibility("linkr-sd-users-columns", { username: true, name: true, role: true, active: true });

  const reload = useCallback(() => {
    apiJson<SessionUser[]>("/users").then(setUsers, (err: unknown) => setError(serverErrorMessage(err, t)));
  }, [t]);
  useEffect(reload, [reload]);

  const columns = useMemo<DataTableColumn<SessionUser>[]>(
    () => [
      { id: "username", header: t("sd.server.username"), accessor: (u) => u.username, sortable: true, filter: true, cellClassName: "font-mono" },
      { id: "name", header: t("sd.users.name"), accessor: (u) => u.displayName, sortable: true, filter: true },
      { id: "role", header: t("sd.users.role"), accessor: (u) => roleName(u.role, roles, locale), sortable: true, filter: "select" },
      { id: "active", header: t("sd.users.active"), accessor: (u) => (u.active ? 1 : 0), align: "center", cell: (u) => (u.active ? <Check size={14} className="mx-auto" /> : <span className="text-muted-foreground/50">–</span>) },
      ...(admin
        ? [{ id: "actions", header: "", align: "right" as const, cell: (u: SessionUser) => (
            <Button variant="ghost" size="icon-xs" aria-label={t("sd.users.edit")} onClick={() => setEditing(u)}>
              <Pencil size={14} />
            </Button>
          ) }]
        : []),
    ],
    [t, admin, roles, locale],
  );

  if (users === null) return error ? <p className="text-xs text-destructive">{error}</p> : null;
  return (
    <Card className="gap-4">
      <CardHeader className="flex flex-row items-center justify-between gap-3">
        <CardTitle className="text-sm">{t("sd.users.title")}</CardTitle>
        {admin && (
          <Button size="sm" onClick={() => setEditing("new")}>
            <Plus size={14} />
            {t("sd.users.add")}
          </Button>
        )}
      </CardHeader>
      <CardContent className="space-y-3">
        {!admin && <p className="text-xs text-muted-foreground">{t("sd.users.adminOnly")}</p>}
        {users.length ? (
          <DataTable data={users} columns={columns} rowKey={(u) => u.id} columnVisibility={visibility} onColumnVisibilityChange={setVisibility} emptyMessage={t("sd.users.noMatch")} labels={tableLabels(t)} />
        ) : (
          <EmptyState icon={Users} title={t("sd.users.none")} />
        )}
      </CardContent>
      {editing && <UserDialog t={t} locale={locale} roles={roles} user={editing === "new" ? null : editing} lastAdmin={editing !== "new" && isLastAdmin(editing, users)} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); reload(); }} />}
    </Card>
  );
}

/** The account is the instance's only active admin: it keeps its role and stays active (the server refuses otherwise). */
function isLastAdmin(user: SessionUser, users: readonly SessionUser[]): boolean {
  return user.role === "admin" && user.active && !users.some((u) => u.id !== user.id && u.role === "admin" && u.active);
}

function UserDialog({ t, locale, roles, user, lastAdmin, onClose, onSaved }: { t: T; locale: string; roles: readonly RoleDef[]; user: SessionUser | null; lastAdmin: boolean; onClose: () => void; onSaved: () => void }) {
  const [username, setUsername] = useState(user?.username ?? "");
  const [firstName, setFirstName] = useState(user?.profile.firstName ?? "");
  const [lastName, setLastName] = useState(user?.profile.lastName ?? "");
  const [email, setEmail] = useState(user?.profile.email ?? "");
  const [role, setRole] = useState<string>(user?.role ?? "investigator");
  const [active, setActive] = useState(user?.active ?? true);
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const save = async () => {
    setBusy(true);
    setError("");
    try {
      const profile = { ...(user?.profile ?? {}), firstName, lastName, email };
      if (!user) {
        await apiJson("/users", { method: "POST", json: { username, password, role, profile } });
      } else {
        await apiJson(`/users/${user.id}`, { method: "PATCH", json: { role, active, profile } });
        if (password) await apiJson(`/users/${user.id}/password`, { method: "POST", json: { password } });
      }
      onSaved();
    } catch (err) {
      setError(serverErrorMessage(err, t));
      setBusy(false);
    }
  };
  const id = (k: string) => `sd-user-${k}`;
  return (
    <DialogShell
      open
      onOpenChange={(o) => !o && onClose()}
      title={user ? t("sd.users.edit") : t("sd.users.add")}
      onConfirm={() => void save()}
      confirmDisabled={busy || !username.trim() || (!user && !password)}
      busy={busy}
    >
      <div className="space-y-5">
        <div className="space-y-1.5">
          <Label htmlFor={id("username")}>
            {t("sd.server.username")}
            {!user && <RequiredMark />}
          </Label>
          <Input id={id("username")} value={username} disabled={!!user} onChange={(e) => setUsername(e.target.value)} autoComplete="off" />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label htmlFor={id("first")}>{t("sd.profile.firstName")}</Label>
            <Input id={id("first")} value={firstName} onChange={(e) => setFirstName(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor={id("last")}>{t("sd.profile.lastName")}</Label>
            <Input id={id("last")} value={lastName} onChange={(e) => setLastName(e.target.value)} />
          </div>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor={id("email")}>{t("sd.profile.email")}</Label>
          <Input id={id("email")} type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <div className="space-y-1.5">
          <Label>{t("sd.users.role")}</Label>
          <Select value={role} onValueChange={setRole} disabled={lastAdmin}>
            <SelectTrigger className="w-full" aria-label={t("sd.users.role")}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {roles.map((r) => (
                <SelectItem key={r.id} value={r.id}>
                  {roleName(r.id, roles, locale)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <p className="text-[11px] text-muted-foreground">{lastAdmin ? t("sd.users.lastAdmin") : localizedText(roles.find((r) => r.id === role)?.description, locale)}</p>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor={id("password")}>
            {user ? t("sd.users.newPassword") : t("sd.server.password")}
            {!user && <RequiredMark />}
          </Label>
          <PasswordInput id={id("password")} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" aria-required={!user || undefined} />
        </div>
        {user && (
          <div className="flex items-center gap-2">
            <Checkbox id={id("active")} checked={active} disabled={lastAdmin} onCheckedChange={(v) => setActive(v === true)} />
            <Label htmlFor={id("active")} className="font-normal">{t("sd.users.activeLabel")}</Label>
          </div>
        )}
        {error && <p className="text-xs text-destructive" role="alert">{error}</p>}
      </div>
    </DialogShell>
  );
}
