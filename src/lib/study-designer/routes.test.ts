import { describe, expect, it } from "vitest";
import { createDefaultProtocol } from "./defaults";
import { applyRoute, localeBase, parseRoute, pathForState, protocolPath, resolveProtocol, takeRedirectedPath } from "./routes";
import { createInitialState } from "./defaults";

function protocol(id: string) {
  const p = createDefaultProtocol();
  p.id = id;
  return p;
}

const A = protocol("7b4450e6-6b7b-44d4-b8e5-6efdcac7dadc");
const B = protocol("7b4450e6-0000-44d4-b8e5-000000000000");
const C = protocol("1a2b3c4d-1111-4222-8333-444455556666");

describe("parseRoute", () => {
  it("reads the dashboard, a protocol and a section, in both languages", () => {
    expect(parseRoute("/", "")).toEqual({ view: "dashboard" });
    expect(parseRoute("/en/", "/en")).toEqual({ view: "dashboard" });
    expect(parseRoute("/protocols/1a2b3c4d", "")).toEqual({ view: "editor", projectParam: "1a2b3c4d", sectionId: null });
    expect(parseRoute("/en/protocols/1a2b3c4d/objectives", "/en")).toEqual({ view: "editor", projectParam: "1a2b3c4d", sectionId: "objectives" });
  });

  it("keeps a page id for the protocol's template to judge, and drops what cannot be one", () => {
    // A slug may name a page of the template's own; `applyRoute` opens the first page if not.
    expect(parseRoute("/protocols/1a2b3c4d/nope", "")).toEqual({ view: "editor", projectParam: "1a2b3c4d", sectionId: "nope" });
    expect(parseRoute("/protocols/1a2b3c4d/No%20pe", "")).toEqual({ view: "editor", projectParam: "1a2b3c4d", sectionId: null });
  });

  it("reads a path with a malformed escape as the dashboard, without throwing", () => {
    expect(parseRoute("/protocols/%E0", "")).toEqual({ view: "dashboard" });
    expect(parseRoute("/en/protocols/1a2b3c4d/%", "/en")).toEqual({ view: "dashboard" });
  });
});

describe("protocolPath", () => {
  it("uses the 8-character short id, longer only when two protocols share it", () => {
    expect(protocolPath("", C, [A, B, C], "context")).toBe("/protocols/1a2b3c4d/context");
    expect(protocolPath("/en", A, [A, B, C], "context")).toBe("/en/protocols/7b4450e6-6/context");
  });

  it("round-trips through resolveProtocol", () => {
    for (const p of [A, B, C]) {
      const param = parseRoute(protocolPath(localeBase("fr"), p, [A, B, C], "context"), "");
      expect(param.view === "editor" && resolveProtocol([A, B, C], param.projectParam)).toBe(p);
    }
  });
});

describe("takeRedirectedPath", () => {
  it("accepts a same-site path only", () => {
    expect(takeRedirectedPath("?p=%2Fprotocols%2F1a2b3c4d%3Ftab%3Dauthors")).toBe("/protocols/1a2b3c4d?tab=authors");
    expect(takeRedirectedPath("?p=%2F%2Fevil.example")).toBeNull();
    expect(takeRedirectedPath("?p=https%3A%2F%2Fevil.example")).toBeNull();
    expect(takeRedirectedPath("")).toBeNull();
  });

  it("returns only a path that stays on the page's origin, backslashes included", () => {
    expect(takeRedirectedPath("?p=%2F%5Cevil.example")).toBeNull();
    expect(takeRedirectedPath("?p=%2F%5C%5Cevil.example%2Fx")).toBeNull();
    expect(takeRedirectedPath("?p=%2F%09%2Fevil.example")).toBeNull();
    expect(takeRedirectedPath("?p=%2Fen%2Fprotocols%2F1a2b3c4d%23top")).toBe("/en/protocols/1a2b3c4d#top");
  });
});

describe("applyRoute / pathForState", () => {
  const state = { ...createInitialState(), projects: [A, B, C] };

  it("opens the protocol and section the URL names, and gives back the same path", () => {
    const opened = applyRoute(state, parseRoute("/protocols/1a2b3c4d/objectives", ""));
    expect(opened).toMatchObject({ view: "editor", activeProjectId: C.id, activeSectionId: "objectives" });
    expect(pathForState(opened, "")).toBe("/protocols/1a2b3c4d/objectives");
  });

  it("starts a protocol on its first section", () => {
    expect(applyRoute(state, parseRoute("/protocols/1a2b3c4d", ""))).toMatchObject({ activeSectionId: "summary" });
  });

  it("falls back to the dashboard for a protocol this browser does not hold, or an ambiguous prefix", () => {
    expect(applyRoute(state, parseRoute("/protocols/deadbeef/context", "")).view).toBe("dashboard");
    expect(applyRoute(state, parseRoute("/protocols/7b4450e6/context", "")).view).toBe("dashboard");
    expect(pathForState({ ...state, view: "dashboard" }, "/en")).toBe("/en/");
  });
});
