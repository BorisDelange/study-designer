import { useEffect, useState } from "react";
import { loadRoles, ROLES_CHANGED_EVENT, type RolesCatalogue } from "@/lib/api/roles";
import { isServerMode } from "@/lib/deployment";

/** The instance's roles (server mode), kept current after a change; null until read, and client-only. */
export function useRoles(): { catalogue: RolesCatalogue | null; error: unknown } {
  const [catalogue, setCatalogue] = useState<RolesCatalogue | null>(null);
  const [error, setError] = useState<unknown>(null);
  useEffect(() => {
    if (!isServerMode()) return;
    let live = true;
    const read = () =>
      loadRoles().then(
        (c) => live && (setCatalogue(c), setError(null)),
        (err: unknown) => live && setError(err),
      );
    void read();
    window.addEventListener(ROLES_CHANGED_EVENT, read);
    return () => {
      live = false;
      window.removeEventListener(ROLES_CHANGED_EVENT, read);
    };
  }, []);
  return { catalogue, error };
}
