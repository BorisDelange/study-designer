import { useSyncExternalStore } from "react";
import { getServerSidebarState, getSidebarState, subscribeSidebar, type AppSidebarState } from "@/lib/app-sidebar-store";

/** The app sidebar's shared state (`app-sidebar-store.ts`), for the frame and the pages. */
export function useAppSidebar(): AppSidebarState {
  return useSyncExternalStore(subscribeSidebar, getSidebarState, getServerSidebarState);
}
