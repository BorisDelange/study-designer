import { useCallback, useState } from "react";
import { parseColumnVisibility, type ColumnVisibility } from "@/lib/data-table";

function readStored(key: string): string | null {
  if (typeof window === "undefined") return null;
  try {
    return localStorage.getItem(key);
  } catch {
    // Site data blocked: the defaults.
    return null;
  }
}

/** A table's shown columns, kept in this browser under `storageKey`. */
export function useColumnVisibility(
  storageKey: string,
  defaults: ColumnVisibility,
): [ColumnVisibility, (next: ColumnVisibility) => void] {
  const [visibility, setVisibility] = useState<ColumnVisibility>(() => parseColumnVisibility(readStored(storageKey), defaults));

  const update = useCallback(
    (next: ColumnVisibility) => {
      setVisibility(next);
      try {
        localStorage.setItem(storageKey, JSON.stringify(next));
      } catch {
        // Storage full or blocked: the choice still holds until the page is left.
      }
    },
    [storageKey],
  );

  return [visibility, update];
}
