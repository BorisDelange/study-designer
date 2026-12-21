import { useCallback, useEffect, useState } from "react";
import { protocolStore } from "@/lib/study-designer/storage/protocol-store";
import type { StudyProtocol } from "@/lib/study-designer/types";

/**
 * The protocols as stored, for a page that does not run the protocol app (the Summary, Settings,
 * the templates): read once, then again when they are saved elsewhere. Read as saved, without
 * the migrations: only fields every version kept should be relied on. `protocols` is undefined
 * until read; `reload` reads them again after this page wrote them.
 */
export function useStoredProtocols(): { protocols: StudyProtocol[] | undefined; reload: () => void } {
  const [protocols, setProtocols] = useState<StudyProtocol[] | undefined>(undefined);
  const reload = useCallback(() => {
    protocolStore.readAll().then(setProtocols, (err: unknown) => {
      console.error("Reading the protocols failed:", err);
      setProtocols([]);
    });
  }, []);
  useEffect(() => {
    reload();
    return protocolStore.watch(reload);
  }, [reload]);
  return { protocols, reload };
}
