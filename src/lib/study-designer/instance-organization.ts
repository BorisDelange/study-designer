import { cleanOrganizationFields, isNamed, type OrganizationFields } from "./organization-library";

/**
 * The organisation this Study Designer belongs to: one, set in Settings. Study Designer stands
 * where a Linkr workspace does (a workspace is tied to its organisation), with no level above it,
 * so there is a single organisation rather than a list. Kept in `localStorage`; pure besides
 * `load` and `save`.
 */
export const INSTANCE_ORGANIZATION_KEY = "linkr-sd-organization";

/** The organisation stored, or null when none is set or the stored value is not one. */
export function parseInstanceOrganization(raw: string | null): OrganizationFields | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw);
    if (!value || typeof value !== "object") return null;
    const fields = cleanOrganizationFields(value);
    return isNamed(fields) ? fields : null;
  } catch {
    return null;
  }
}

export function loadInstanceOrganization(): OrganizationFields | null {
  if (typeof localStorage === "undefined") return null;
  return parseInstanceOrganization(localStorage.getItem(INSTANCE_ORGANIZATION_KEY));
}

/** Stores the organisation, cleaned; null (or an unnamed one) removes it. */
export function saveInstanceOrganization(fields: OrganizationFields | null): void {
  const clean = fields && cleanOrganizationFields(fields);
  if (!clean || !isNamed(clean)) localStorage.removeItem(INSTANCE_ORGANIZATION_KEY);
  else localStorage.setItem(INSTANCE_ORGANIZATION_KEY, JSON.stringify(clean));
}
