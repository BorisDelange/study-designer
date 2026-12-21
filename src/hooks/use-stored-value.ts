import { useCallback, useSyncExternalStore } from "react";
import type { StoredValue } from "@/lib/study-designer/storage/stored-value";

const notReadYet = () => undefined;

/**
 * A stored value, following its changes in this tab and the others. `value` is undefined until
 * it is read (the server render and hydration), so a page shows nothing rather than an empty
 * state that the stored value then replaces. `save` replaces it and rejects when refused.
 */
export function useStoredValue<T>(store: StoredValue<T>): { value: T | undefined; save: (value: T) => Promise<void> } {
  const value = useSyncExternalStore(store.subscribe, store.current, notReadYet);
  const save = useCallback((next: T) => store.write(next), [store]);
  return { value, save };
}
