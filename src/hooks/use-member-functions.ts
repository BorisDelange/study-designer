import { DEFAULT_MEMBER_FUNCTIONS, memberFunctionStore, type MemberFunctionDef } from "@/lib/study-designer/member-functions";
import { useStoredValue } from "./use-stored-value";

/** The instance's member functions, in their order; the defaults until they are read. */
export function useMemberFunctions(): { functions: readonly MemberFunctionDef[]; loaded: boolean; save: (functions: MemberFunctionDef[]) => Promise<void> } {
  const { value, save } = useStoredValue(memberFunctionStore);
  return { functions: value ?? DEFAULT_MEMBER_FUNCTIONS, loaded: value !== undefined, save };
}
