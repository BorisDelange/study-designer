import { useSyncExternalStore } from "react";
import { currentSession, SESSION_CHANGED_EVENT, type Session } from "@/lib/api/client";
import { isServerMode } from "@/lib/deployment";

function subscribe(onChange: () => void): () => void {
  window.addEventListener(SESSION_CHANGED_EVENT, onChange);
  return () => window.removeEventListener(SESSION_CHANGED_EVENT, onChange);
}

/** The signed-in account (server mode); null client-only or before signing in. */
export function useSession(): Session | null {
  return useSyncExternalStore(subscribe, () => (isServerMode() ? currentSession() : null), () => null);
}

/**
 * A permission of the server's (`api/app/permissions.py`), or `admin` (the admin's role). Client-only,
 * where there are no roles, everything is allowed.
 */
export type Permission =
  | "admin"
  | "protocol:create"
  | "protocol:write"
  | "library:edit"
  | "file:write"
  | "vocabulary:import"
  | "instance:edit"
  | "instance:reset"
  | "user:manage"
  | "activity:read"
  | "protocol:read-any"
  | "protocol:edit-any"
  | "stats:read"
  | "status:restricted"
  | "git:sync";

/** Whether the signed-in account's role allows this (server mode); always true client-only. */
export function useCan(): (what: Permission) => boolean {
  const session = useSession();
  return (what) => {
    if (!isServerMode()) return true;
    const user = session?.user;
    if (!user) return false;
    return what === "admin" ? user.role === "admin" : (user.permissions ?? []).includes(what);
  };
}
