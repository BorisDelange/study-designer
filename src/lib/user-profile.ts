import { storedValue } from "@/lib/study-designer/storage/stored-value";
/**
 * The user's profile and the authoring it puts on what they create, after Linkr
 * (apps/web/src/types/author.ts, lib/user-identity.ts, stores/app-store.ts `stampAuthored`).
 *
 * Linkr keeps the profile of its front-only mode in localStorage; so does Study Designer,
 * which has no account. What a user creates (a protocol, a template, a schema) carries a
 * snapshot of who made it: the display name in `createdBy` and the details in
 * `createdByDetails`. The snapshot travels with exports, so an imported protocol still
 * credits the person who made it, on any computer. As in Linkr there is no `updatedBy`:
 * a change is dated (`updatedAt`), not signed.
 */

export interface AuthorDetails {
  firstName?: string;
  lastName?: string;
  email?: string;
  affiliation?: string;
  /** One of the professions of the authors list (`sd.profession.*`), or free text. */
  profession?: string;
  orcid?: string;
}

/** What a created entity carries about its author. Both fields are absent when no profile was filled in. */
export interface Authored {
  createdBy?: string;
  createdByDetails?: AuthorDetails;
}

export interface UserProfile {
  firstName: string;
  lastName: string;
  email: string;
  affiliation: string;
  profession: string;
  orcid: string;
}

export const PROFILE_STORAGE_KEY = "linkr-sd-profile";
/** Sent on `window` when the profile is saved, so the header's avatar follows. */
export const PROFILE_CHANGED_EVENT = "study-designer:profile-changed";

export const EMPTY_PROFILE: UserProfile = {
  firstName: "",
  lastName: "",
  email: "",
  affiliation: "",
  profession: "",
  orcid: "",
};

export function parseProfile(raw: string | null): UserProfile {
  if (!raw) return { ...EMPTY_PROFILE };
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) return { ...EMPTY_PROFILE };
    const out = { ...EMPTY_PROFILE };
    for (const key of Object.keys(EMPTY_PROFILE) as (keyof UserProfile)[]) {
      const value = (parsed as Record<string, unknown>)[key];
      if (typeof value === "string") out[key] = value;
    }
    return out;
  } catch {
    return { ...EMPTY_PROFILE };
  }
}

/** The profile's stored text: each field trimmed, the ORCID normalized. */
export function serializeProfile(profile: UserProfile): string {
  const clean = Object.fromEntries(
    Object.entries(profile).map(([k, v]) => [k, typeof v === "string" ? v.trim() : ""]),
  ) as unknown as UserProfile;
  if (clean.orcid) clean.orcid = normalizeOrcid(clean.orcid);
  return JSON.stringify(clean);
}

/** The user's profile, where this build keeps it. */
export const profileStore = storedValue<UserProfile>({
  kind: "profile",
  key: PROFILE_STORAGE_KEY,
  event: PROFILE_CHANGED_EVENT,
  parse: parseProfile,
  serialize: serializeProfile,
});

/** The profile as last read; empty before (the server render) or when none is stored. */
export function loadProfile(): UserProfile {
  return profileStore.current() ?? { ...EMPTY_PROFILE };
}

export function profileDisplayName(p: Pick<AuthorDetails, "firstName" | "lastName">): string {
  return [p.firstName, p.lastName].map((s) => s?.trim()).filter(Boolean).join(" ");
}

/** Up to two letters for the avatar: first and last name, else the first two letters of one of them. */
export function profileInitials(p: Pick<AuthorDetails, "firstName" | "lastName">): string {
  const first = p.firstName?.trim() ?? "";
  const last = p.lastName?.trim() ?? "";
  if (first && last) return (first[0] + last[0]).toUpperCase();
  return (first || last).slice(0, 2).toUpperCase();
}

/** The profile as author details, keeping only the fields filled in (Linkr's `userToAuthorDetails`). */
export function toAuthorDetails(p: UserProfile): AuthorDetails {
  const out: AuthorDetails = {};
  for (const [key, value] of Object.entries(p)) {
    const v = value.trim();
    if (v) out[key as keyof AuthorDetails] = v;
  }
  return out;
}

/** The authoring snapshot for something created now; empty when the profile has no name. */
export function authoredBy(p: UserProfile): Authored {
  const name = profileDisplayName(p);
  if (!name) return {};
  return { createdBy: name, createdByDetails: toAuthorDetails(p) };
}

/** Reads the saved profile and stamps with it (Linkr's `stampAuthored`). */
export function stampAuthored(): Authored {
  return authoredBy(loadProfile());
}

const ORCID_RE = /^\d{4}-\d{4}-\d{4}-\d{3}[\dX]$/;

export function isValidOrcid(value: string): boolean {
  return ORCID_RE.test(normalizeOrcid(value));
}

/** Accepts an orcid.org URL or 16 characters without hyphens, and gives `0000-0000-0000-0000`. */
export function normalizeOrcid(value: string): string {
  const bare = value
    .trim()
    .replace(/^https?:\/\/(www\.)?orcid\.org\//i, "")
    .replace(/[^0-9xX]/g, "")
    .toUpperCase();
  if (bare.length !== 16) return value.trim();
  return bare.match(/.{4}/g)!.join("-");
}

export function orcidHref(orcid: string): string {
  return `https://orcid.org/${normalizeOrcid(orcid)}`;
}
