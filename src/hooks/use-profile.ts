import { useSyncExternalStore } from "react";
import { EMPTY_PROFILE, PROFILE_CHANGED_EVENT, PROFILE_STORAGE_KEY, parseProfile, type UserProfile } from "@/lib/user-profile";

function subscribe(onChange: () => void): () => void {
  const onStorage = (e: StorageEvent) => {
    if (e.key === PROFILE_STORAGE_KEY) onChange();
  };
  window.addEventListener(PROFILE_CHANGED_EVENT, onChange);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(PROFILE_CHANGED_EVENT, onChange);
    window.removeEventListener("storage", onStorage);
  };
}

// The raw string is the snapshot: it compares equal while nothing changes.
const read = () => {
  try {
    return localStorage.getItem(PROFILE_STORAGE_KEY) ?? "";
  } catch {
    // Site data blocked: no profile, rather than a header that fails on every page.
    return "";
  }
};
const readOnServer = () => "";

/** The saved profile, following its changes (this tab and the others). */
export function useProfile(): UserProfile {
  const raw = useSyncExternalStore(subscribe, read, readOnServer);
  return raw ? parseProfile(raw) : EMPTY_PROFILE;
}
