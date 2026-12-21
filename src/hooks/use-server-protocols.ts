import { useSyncExternalStore } from "react";
import { serverProtocols, subscribeServerProtocols, type ServerProtocols } from "@/lib/study-designer/storage/server-protocols";

const EMPTY: ServerProtocols = { meta: new Map(), present: [], notes: [] };

/** What the server says of the protocols (server mode): roles, last authors, who else is here. Empty client-only. */
export function useServerProtocols(): ServerProtocols {
  return useSyncExternalStore(subscribeServerProtocols, serverProtocols, () => EMPTY);
}
