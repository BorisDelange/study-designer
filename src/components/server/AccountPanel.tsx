import { useEffect, useState } from "react";
import { KeyRound, LogOut, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { useSession } from "@/hooks/use-session";
import { apiJson, signOut, storeSession, type Session } from "@/lib/api/client";
import { serverErrorMessage } from "@/lib/api/errors";

type T = (key: string) => string;

interface ApiKey {
  id: number;
  name: string;
  prefix: string;
  createdAt: string;
  lastUsedAt: string | null;
}

/**
 * The account (server mode), under the profile: its name and role, signing out, its password, and
 * the API keys a script signs in with (each shown once, when made).
 */
export default function AccountPanel({ t, locale }: { t: T; locale: string }) {
  const session = useSession();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [keys, setKeys] = useState<ApiKey[]>([]);
  const [keyName, setKeyName] = useState("");
  const [madeKey, setMadeKey] = useState("");

  useEffect(() => {
    apiJson<ApiKey[]>("/auth/me/api-keys").then(setKeys, () => undefined);
  }, []);
  if (!session) return null;
  const user = session.user;

  const changePassword = async () => {
    setMessage(null);
    try {
      storeSession(await apiJson<Session>("/auth/me/password", { method: "POST", json: { current_password: current, new_password: next } }));
      setCurrent("");
      setNext("");
      setMessage({ ok: true, text: t("sd.account.passwordChanged") });
    } catch (err) {
      setMessage({ ok: false, text: serverErrorMessage(err, t) });
    }
  };
  const makeKey = async () => {
    const made = await apiJson<ApiKey & { key: string }>("/auth/me/api-keys", { method: "POST", json: { name: keyName.trim() } });
    setMadeKey(made.key);
    setKeyName("");
    setKeys((k) => [...k, made]);
  };
  const dropKey = async (id: number) => {
    await apiJson(`/auth/me/api-keys/${id}`, { method: "DELETE" });
    setKeys((k) => k.filter((x) => x.id !== id));
  };

  return (
    <Card className="mt-6 gap-5 p-6">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-sm font-semibold">{t("sd.account.title")}</h2>
        <span className="font-mono text-xs text-muted-foreground">{user.username}</span>
        <Badge variant="secondary">{t(`sd.role.${user.role}`)}</Badge>
        <div className="flex-1" />
        <Button variant="outline" size="sm" onClick={signOut}>
          <LogOut size={14} />
          {t("sd.account.signOut")}
        </Button>
      </div>

      {user.hasPassword && (
        <div className="space-y-3">
          <h3 className="flex items-center gap-1.5 text-xs font-semibold"><KeyRound size={14} />{t("sd.account.password")}</h3>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="sd-account-current">{t("sd.account.currentPassword")}</Label>
              <Input id="sd-account-current" type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="sd-account-new">{t("sd.users.newPassword")}</Label>
              <Input id="sd-account-new" type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} />
            </div>
          </div>
          {message && <p role="status" className={message.ok ? "text-xs text-emerald-700 dark:text-emerald-400" : "text-xs text-destructive"}>{message.text}</p>}
          <div className="flex justify-end">
            <Button size="sm" variant="outline" disabled={!current || !next} onClick={() => void changePassword()}>
              {t("sd.account.changePassword")}
            </Button>
          </div>
        </div>
      )}

      <div className="space-y-3">
        <h3 className="text-xs font-semibold">{t("sd.account.apiKeys")}</h3>
        <p className="text-[11px] text-muted-foreground">{t("sd.account.apiKeysHint")}</p>
        <ul className="space-y-1.5">
          {keys.map((k) => (
            <li key={k.id} className="flex items-center gap-2 text-xs">
              <span className="font-medium">{k.name}</span>
              <span className="font-mono text-muted-foreground">{k.prefix}…</span>
              <span className="text-muted-foreground">{new Date(k.createdAt).toLocaleDateString(locale)}</span>
              <div className="flex-1" />
              <Button variant="ghost" size="icon-xs" aria-label={t("sd.account.deleteKey")} onClick={() => void dropKey(k.id)}>
                <Trash2 size={14} />
              </Button>
            </li>
          ))}
        </ul>
        {madeKey && (
          <div role="status" className="space-y-1 rounded-md border border-warning/40 bg-warning/10 p-3">
            <p className="text-xs">{t("sd.account.keyShownOnce")}</p>
            <code className="block break-all font-mono text-xs">{madeKey}</code>
          </div>
        )}
        <div className="flex items-center gap-2">
          <Input value={keyName} onChange={(e) => setKeyName(e.target.value)} placeholder={t("sd.account.keyName")} aria-label={t("sd.account.keyName")} className="max-w-64" />
          <Button size="sm" variant="outline" disabled={!keyName.trim()} onClick={() => void makeKey()}>
            <Plus size={14} />
            {t("sd.account.newKey")}
          </Button>
        </div>
      </div>
    </Card>
  );
}
