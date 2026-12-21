import { useMemo } from "react";
import { organizationStore, sortOrganizations, type Organization } from "@/lib/study-designer/organization-library";
import { useStoredValue } from "./use-stored-value";

/**
 * The directory's organisations, sorted by name in `locale`, following their changes in this tab
 * and the others. `loaded` is false until they are read. `save` replaces the whole list and
 * rejects when the storage refuses.
 */
export function useOrganizationLibrary(locale = "fr"): { organizations: Organization[]; loaded: boolean; save: (list: Organization[]) => Promise<void> } {
  const { value, save } = useStoredValue(organizationStore);
  const organizations = useMemo(() => sortOrganizations(value ?? [], locale), [value, locale]);
  return { organizations, loaded: value !== undefined, save };
}
