import { EMPTY_PROFILE, profileStore, type UserProfile } from "@/lib/user-profile";
import { useStoredValue } from "./use-stored-value";

/** The saved profile, following its changes (this tab and the others); empty until read. */
export function useProfile(): UserProfile {
  return useStoredValue(profileStore).value ?? EMPTY_PROFILE;
}
