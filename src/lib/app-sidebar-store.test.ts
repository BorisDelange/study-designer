import { describe, expect, it, vi } from "vitest";
import {
  SIDEBAR_ICON_WIDTH,
  SIDEBAR_MAX_WIDTH,
  clampSidebarWidth,
  getSidebarState,
  isRail,
  parseStoredWidth,
  setSidebarState,
  subscribeSidebar,
} from "./app-sidebar-store";

describe("app sidebar store", () => {
  it("reads a remembered width, kept between the rail and the widest", () => {
    expect(parseStoredWidth(null)).toBeNull();
    expect(parseStoredWidth("")).toBeNull();
    expect(parseStoredWidth("wide")).toBeNull();
    expect(parseStoredWidth("-3")).toBeNull();
    expect(parseStoredWidth("300.4")).toBe(300);
    expect(parseStoredWidth("2000")).toBe(SIDEBAR_MAX_WIDTH);
    expect(clampSidebarWidth(10)).toBe(SIDEBAR_ICON_WIDTH);
  });

  it("is the icon rail under 180 px", () => {
    expect(isRail(SIDEBAR_ICON_WIDTH)).toBe(true);
    expect(isRail(179)).toBe(true);
    expect(isRail(180)).toBe(false);
  });

  it("tells the islands of the page when it changes, and only then", () => {
    const listener = vi.fn();
    const unsubscribe = subscribeSidebar(listener);
    setSidebarState({ mode: "project" });
    expect(getSidebarState().mode).toBe("project");
    setSidebarState({ mode: "project" });
    expect(listener).toHaveBeenCalledTimes(1);
    unsubscribe();
    setSidebarState({ mode: "app" });
    expect(listener).toHaveBeenCalledTimes(1);
  });
});
