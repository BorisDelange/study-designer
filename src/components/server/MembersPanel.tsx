import { useEffect, useState } from "react";
import { ChevronDown, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { apiJson, type SessionUser } from "@/lib/api/client";
import { serverErrorMessage } from "@/lib/api/errors";
import { useServerProtocols } from "@/hooks/use-server-protocols";
import { useMemberFunctions } from "@/hooks/use-member-functions";
import { pageLanguage } from "@/hooks/use-badge-categories";
import { badgeChipClass } from "@/lib/study-designer/badges";
import { functionName, type MemberFunctionDef } from "@/lib/study-designer/member-functions";
import { cn } from "@/lib/utils";
import { serverProtocols, setProtocolMeta } from "@/lib/study-designer/storage/server-protocols";

type T = (key: string) => string;
const ROLES = ["owner", "editor", "viewer"] as const;

interface Member {
  userId: number;
  role: (typeof ROLES)[number];
  /** What they do in the project (`member-functions.ts`). */
  functions: string[];
  displayName: string;
}

/**
 * A protocol's members and who reads it (server mode), in its edit dialog: the owner adds an
 * account, sets its role in the protocol and its functions in the project (referent, sponsor…,
 * GitLab's assignees), or shares it with the whole instance (to read). Saved by
 * its own button, apart from the dialog's fields. A protocol just created has no members yet until
 * its first save reaches the server (a fraction of a second): the panel waits for it.
 */
export default function MembersPanel({ protocolId, t }: { protocolId: string; t: T }) {
  const meta = useServerProtocols().meta.get(protocolId);
  const owner = meta?.role === "owner";
  const onServer = !!meta;
  const [members, setMembers] = useState<Member[] | null>(null);
  const [instance, setInstance] = useState(false);
  const [users, setUsers] = useState<SessionUser[]>([]);
  const [adding, setAdding] = useState("");
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const { functions: defs } = useMemberFunctions();

  useEffect(() => {
    if (!onServer) return;
    apiJson<{ visibility: string; members: Member[] }>(`/protocols/${encodeURIComponent(protocolId)}/members`).then(
      (r) => {
        setMembers(r.members);
        setInstance(r.visibility === "instance");
      },
      (err: unknown) => setMessage({ ok: false, text: serverErrorMessage(err, t) }),
    );
    apiJson<SessionUser[]>("/users").then(setUsers, () => undefined);
  }, [protocolId, t, onServer]);

  if (!members) return message ? <p className="text-xs text-destructive">{message.text}</p> : null;
  const others = users.filter((u) => u.active && !members.some((m) => m.userId === u.id));

  const save = async () => {
    setBusy(true);
    setMessage(null);
    try {
      const r = await apiJson<{ visibility: string; members: Member[] }>(`/protocols/${encodeURIComponent(protocolId)}/members`, {
        method: "PUT",
        json: { members: members.map(({ userId, role, functions }) => ({ userId, role, functions })), visibility: instance ? "instance" : "members" },
      });
      setMembers(r.members);
      const meta = serverProtocols().meta.get(protocolId);
      if (meta)
        setProtocolMeta(protocolId, {
          ...meta,
          visibility: r.visibility as "members" | "instance",
          functions: r.members.filter((m) => m.functions.length).map(({ userId, displayName, functions }) => ({ userId, displayName, functions })),
        });
      setMessage({ ok: true, text: t("sd.members.saved") });
    } catch (err) {
      setMessage({ ok: false, text: serverErrorMessage(err, t) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <ul className="space-y-2">
        {members.map((m) => (
          <li key={m.userId} className="flex items-center gap-2">
            <span className="min-w-0 flex-1 truncate text-sm">{m.displayName}</span>
            <FunctionPicker
              name={m.displayName}
              defs={defs}
              value={m.functions}
              disabled={!owner}
              t={t}
              onChange={(functions) => setMembers(members.map((x) => (x.userId === m.userId ? { ...x, functions } : x)))}
            />
            <Select value={m.role} disabled={!owner} onValueChange={(role) => setMembers(members.map((x) => (x.userId === m.userId ? { ...x, role: role as Member["role"] } : x)))}>
              <SelectTrigger className="w-36" aria-label={t("sd.members.role")}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {ROLES.map((r) => (
                  <SelectItem key={r} value={r}>
                    {t(`sd.members.role.${r}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {owner && (
              <Button variant="ghost" size="icon-xs" aria-label={t("sd.members.remove")} onClick={() => setMembers(members.filter((x) => x.userId !== m.userId))}>
                <Trash2 size={14} />
              </Button>
            )}
          </li>
        ))}
      </ul>
      {owner && others.length > 0 && (
        <div className="flex items-center gap-2">
          <Select value={adding} onValueChange={setAdding}>
            <SelectTrigger className="min-w-0 flex-1" aria-label={t("sd.members.add")}>
              <SelectValue placeholder={t("sd.members.pick")} />
            </SelectTrigger>
            <SelectContent>
              {others.map((u) => (
                <SelectItem key={u.id} value={String(u.id)}>
                  {u.displayName} <span className="font-mono text-muted-foreground">({u.username})</span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            variant="outline"
            size="sm"
            disabled={!adding}
            onClick={() => {
              const u = users.find((x) => String(x.id) === adding);
              if (u) setMembers([...members, { userId: u.id, role: "editor", functions: [], displayName: u.displayName }]);
              setAdding("");
            }}
          >
            <Plus size={14} />
            {t("sd.members.add")}
          </Button>
        </div>
      )}
      <div className="flex items-start gap-2">
        <Checkbox id="sd-members-instance" checked={instance} disabled={!owner} onCheckedChange={(v) => setInstance(v === true)} className="mt-0.5" />
        <div>
          <Label htmlFor="sd-members-instance" className="font-normal">{t("sd.members.instance")}</Label>
          <p className="text-[11px] text-muted-foreground">{t("sd.members.instanceHint")}</p>
        </div>
      </div>
      {message && <p className={message.ok ? "text-xs text-emerald-700 dark:text-emerald-400" : "text-xs text-destructive"} role="status">{message.text}</p>}
      {owner ? (
        <div className="flex justify-end">
          <Button size="sm" variant="outline" disabled={busy} onClick={() => void save()}>
            {t("sd.members.save")}
          </Button>
        </div>
      ) : (
        <p className="text-[11px] text-muted-foreground">{t("sd.members.ownerOnly")}</p>
      )}
    </div>
  );
}

/** A member's functions, chosen among the instance's; one it no longer has stays, by its id. */
function FunctionPicker({ name, defs, value, disabled, t, onChange }: { name: string; defs: readonly MemberFunctionDef[]; value: string[]; disabled: boolean; t: T; onChange: (v: string[]) => void }) {
  const lang = pageLanguage();
  const ids = [...defs.map((d) => d.id), ...value.filter((v) => !defs.some((d) => d.id === v))];
  const color = (id: string) => defs.find((d) => d.id === id)?.color ?? "slate";
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild disabled={disabled}>
        <Button variant="outline" size="sm" className="h-8 max-w-56 justify-between gap-1 font-normal" aria-label={t("sd.members.functionsOf").replace("{name}", name)}>
          <span className="flex min-w-0 flex-wrap gap-1">
            {value.length ? (
              value.map((f) => (
                <span key={f} className={cn("truncate rounded-full px-1.5 text-[10px] font-medium", badgeChipClass(color(f)))}>
                  {functionName(f, lang, defs)}
                </span>
              ))
            ) : (
              <span className="text-xs text-muted-foreground">{t("sd.members.functions")}</span>
            )}
          </span>
          <ChevronDown size={12} className="shrink-0 opacity-60" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {ids.map((id) => (
          <DropdownMenuCheckboxItem
            key={id}
            checked={value.includes(id)}
            onSelect={(e) => e.preventDefault()}
            onCheckedChange={(on) => onChange(on ? [...value, id] : value.filter((v) => v !== id))}
          >
            {functionName(id, lang, defs)}
          </DropdownMenuCheckboxItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
