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

/** Whether the signed-in account's role allows this (server mode); always true client-only, where there are no roles. */
export function useCan(): (what: "admin" | "edit") => boolean {
  const session = useSession();
  return (what) => {
    if (!isServerMode()) return true;
    const role = session?.user.role;
    return what === "admin" ? role === "admin" : role === "admin" || role === "editor";
  };
}
