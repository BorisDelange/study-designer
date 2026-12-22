import { useEffect, useState } from "react";
import { KeyRound, LogOut, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { RequiredMark } from "@/components/ui/required-mark";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { useRoles } from "@/hooks/use-roles";
import { useSession } from "@/hooks/use-session";
import { roleName } from "@/lib/api/roles";
import { ApiError, apiJson, signOut, storeSession, type Session } from "@/lib/api/client";
import { newPasswordReady, passwordRuleFromDetail, type PasswordRuleError } from "@/lib/password-policy";
import { NewPasswordFields } from "./NewPasswordFields";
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
  const roles = useRoles().catalogue?.roles;
  const session = useSession();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [policyError, setPolicyError] = useState<PasswordRuleError | null>(null);
  const [minLength, setMinLength] = useState(10);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [keys, setKeys] = useState<ApiKey[]>([]);
  const [keyName, setKeyName] = useState("");
  const [madeKey, setMadeKey] = useState("");

  useEffect(() => {
    apiJson<ApiKey[]>("/auth/me/api-keys").then(setKeys, () => undefined);
    apiJson<{ passwordMinLength: number }>("/setup/status", { anonymous: true }).then((s) => setMinLength(s.passwordMinLength), () => undefined);
  }, []);
  if (!session) return null;
  const user = session.user;

  const changePassword = async () => {
    setMessage(null);
    try {
      storeSession(await apiJson<Session>("/auth/me/password", { method: "POST", json: { current_password: current, new_password: next } }));
      setCurrent("");
      setNext("");
      setConfirm("");
      setMessage({ ok: true, text: t("sd.account.passwordChanged") });
    } catch (err) {
      const rule = err instanceof ApiError ? passwordRuleFromDetail({ ...err.detail, code: err.code }) : null;
      if (rule) setPolicyError(rule);
      else setMessage({ ok: false, text: serverErrorMessage(err, t) });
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
        <Badge variant="secondary">{roleName(user.role, roles, locale)}</Badge>
        <div className="flex-1" />
        <Button variant="outline" size="sm" onClick={signOut}>
          <LogOut size={14} />
          {t("sd.account.signOut")}
        </Button>
      </div>

      {user.hasPassword && (
        <div className="space-y-3">
          <h3 className="flex items-center gap-1.5 text-xs font-semibold"><KeyRound size={14} />{t("sd.account.password")}</h3>
          <div className="space-y-1.5 sm:w-1/2 sm:pr-2">
            <Label htmlFor="sd-account-current">
              {t("sd.account.currentPassword")}
              <RequiredMark />
            </Label>
            <PasswordInput id="sd-account-current" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} aria-required />
          </div>
          <NewPasswordFields
            password={next}
            confirm={confirm}
            onPasswordChange={(v) => {
              setNext(v);
              setPolicyError(null);
            }}
            onConfirmChange={setConfirm}
            username={user.username}
            current={current || undefined}
            minLength={minLength}
            serverError={policyError}
            passwordLabel={t("sd.users.newPassword")}
            confirmLabel={t("sd.server.passwordConfirm")}
            required
            columns
          />
          {message && <p role="status" className={message.ok ? "text-xs text-emerald-700 dark:text-emerald-400" : "text-xs text-destructive"}>{message.text}</p>}
          <div className="flex justify-end">
            <Button size="sm" variant="outline" disabled={!current || !newPasswordReady(next, confirm, { minLength, username: user.username, current }) || !!policyError} onClick={() => void changePassword()}>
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
