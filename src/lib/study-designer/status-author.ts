import { currentSession } from "../api/client";
import { isServerMode } from "../deployment";
import { loadProfile, profileDisplayName } from "../user-profile";

/** Who changes a status, for its history: the signed-in account (server mode), else the profile's name. */
export function statusAuthor(): string {
  if (isServerMode()) return currentSession()?.user.displayName ?? "";
  try {
    return profileDisplayName(loadProfile());
  } catch {
    return "";
  }
}
