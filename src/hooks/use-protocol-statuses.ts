import { DEFAULT_PROTOCOL_STATUSES, protocolStatusStore, type ProtocolStatusDef } from "@/lib/study-designer/protocol-statuses";
import { useStoredValue } from "./use-stored-value";

/**
 * The instance's protocol statuses, in their order, following their changes in this tab and the
 * others; the defaults until they are read. `save` replaces the whole list.
 */
export function useProtocolStatuses(): { statuses: readonly ProtocolStatusDef[]; loaded: boolean; save: (statuses: ProtocolStatusDef[]) => Promise<void> } {
  const { value, save } = useStoredValue(protocolStatusStore);
  return { statuses: value ?? DEFAULT_PROTOCOL_STATUSES, loaded: value !== undefined, save };
}
