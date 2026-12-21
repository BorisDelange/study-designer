import { useEffect, useState } from "react";
import { Check } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { apiJson } from "@/lib/api/client";
import { serverErrorMessage } from "@/lib/api/errors";

type T = (key: string) => string;

interface Roles {
  roles: { id: string; permissions: string[] }[];
  permissions: Record<string, string>;
}

/** The roles (server mode), defined in the server's code: what each allows. Read-only. */
export default function RolesPanel({ t }: { t: T }) {
  const [roles, setRoles] = useState<Roles | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    apiJson<Roles>("/roles").then(setRoles, (err: unknown) => setError(serverErrorMessage(err, t)));
  }, [t]);
  if (!roles) return error ? <p className="text-xs text-destructive">{error}</p> : null;
  return (
    <Card className="gap-4">
      <CardHeader>
        <CardTitle className="text-sm">{t("sd.roles.title")}</CardTitle>
        <p className="text-xs text-muted-foreground">{t("sd.roles.line")}</p>
      </CardHeader>
      <CardContent>
        <div className="overflow-x-auto rounded-md border">
          <table className="w-full text-xs">
            <thead className="bg-muted/50">
              <tr>
                <th className="px-2 py-1.5 text-left font-medium">{t("sd.roles.permission")}</th>
                {roles.roles.map((r) => (
                  <th key={r.id} className="px-2 py-1.5 text-center font-medium">{t(`sd.role.${r.id}`)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {Object.keys(roles.permissions).map((p) => (
                <tr key={p} className="border-t">
                  <td className="px-2 py-1.5">
                    {t(`sd.permission.${p}`)} <span className="ml-1 font-mono text-[10px] text-muted-foreground">{p}</span>
                  </td>
                  {roles.roles.map((r) => (
                    <td key={r.id} className="px-2 py-1.5 text-center">
                      {r.permissions.includes(p) ? <Check size={14} className="mx-auto" aria-label={t("sd.roles.allowed")} /> : <span className="text-muted-foreground/50">–</span>}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-[11px] text-muted-foreground">{t("sd.roles.protocols")}</p>
      </CardContent>
    </Card>
  );
}
