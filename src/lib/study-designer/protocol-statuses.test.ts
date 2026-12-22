import { describe, expect, it } from "vitest";
import {
  DEFAULT_PROTOCOL_STATUSES,
  isUnknownStatus,
  linkrStatus,
  parseProtocolStatuses,
  reachedAt,
  serializeProtocolStatuses,
  statusChoices,
  statusIdFor,
  statusLabel,
  statusName,
  withStatusHistory,
  type ProtocolStatusDef,
} from "./protocol-statuses";
import type { StudyProtocol } from "./types";

const custom: ProtocolStatusDef[] = [
  { id: "draft", label: { fr: "Brouillon", en: "Draft" }, color: "amber", stage: "open", restricted: false },
  { id: "in-review", label: { fr: "En relecture", en: "" }, color: "violet", stage: "active", restricted: false },
  { id: "funded", label: { fr: "Financé", en: "Funded" }, color: "green", stage: "closed", restricted: true },
];

const protocol = (status: string, statusHistory?: StudyProtocol["statusHistory"]) => ({ id: "p", generalInfo: { status }, statusHistory }) as unknown as StudyProtocol;

describe("the instance's statuses", () => {
  it("are the four of before, with their ids, until some are stored", () => {
    expect(parseProtocolStatuses(null).map((s) => s.id)).toEqual(["draft", "submitted", "approved", "archived"]);
    expect(parseProtocolStatuses("not json")).toEqual([...DEFAULT_PROTOCOL_STATUSES]);
    expect(parseProtocolStatuses(JSON.stringify({ version: 1, statuses: [] }))).toEqual([...DEFAULT_PROTOCOL_STATUSES]);
  });

  it("read back as written, dropping unreadable ones and a repeated id", () => {
    const raw = JSON.stringify({ version: 1, statuses: [...custom, { id: "draft", label: { fr: "Again" } }, { id: "", label: { fr: "x" } }, { id: "nolabel", label: {} }] });
    expect(parseProtocolStatuses(raw)).toEqual(custom);
    expect(parseProtocolStatuses(serializeProtocolStatuses(custom))).toEqual(custom);
    expect(parseProtocolStatuses(JSON.stringify([{ id: "x", label: { en: "X" }, color: "nope", stage: "nope" }]))).toEqual([{ id: "x", label: { fr: "", en: "X" }, color: "slate", stage: "open", restricted: false }]);
  });

  it("name a status in the page's language, else the other, and an unknown one by its id", () => {
    expect(statusName("funded", "fr", custom)).toBe("Financé");
    expect(statusName("in-review", "en", custom)).toBe("En relecture");
    expect(statusName("gone", "fr", custom)).toBe("gone");
    expect(isUnknownStatus("gone", custom)).toBe(true);
    expect(isUnknownStatus("", custom)).toBe(false);
    expect(statusLabel("funded", (k) => (k === "sd.locale" ? "en" : k), custom)).toBe("Funded");
    expect(statusLabel("", (k) => k, custom)).toBe("");
  });

  it("give a new status an id from its label, unique", () => {
    expect(statusIdFor("En relecture éthique", [])).toBe("en-relecture-ethique");
    expect(statusIdFor("Draft", ["draft", "draft-2"])).toBe("draft-3");
    expect(statusIdFor("!!!", [])).toBe("status");
  });

  it("go to Linkr by their stage", () => {
    expect(["draft", "in-review", "funded", "gone"].map((s) => linkrStatus(s, custom))).toEqual(["draft", "active", "archived", "draft"]);
    expect(["draft", "submitted", "approved", "archived"].map((s) => linkrStatus(s, DEFAULT_PROTOCOL_STATUSES))).toEqual(["draft", "active", "active", "archived"]);
  });
});

describe("statusChoices", () => {
  it("greys the reserved statuses for an account that may not set them, and locks one it has", () => {
    expect(statusChoices(custom, "draft", false)).toEqual({ locked: false, choices: [{ id: "draft", disabled: false }, { id: "in-review", disabled: false }, { id: "funded", disabled: true }] });
    expect(statusChoices(custom, "funded", false).locked).toBe(true);
    expect(statusChoices(custom, "funded", true).choices.every((c) => !c.disabled)).toBe(true);
  });

  it("still shows a status the instance no longer has", () => {
    expect(statusChoices(custom, "gone", true).choices.at(-1)).toEqual({ id: "gone", disabled: true });
  });
});

describe("withStatusHistory", () => {
  it("appends a change of status, dated and signed, and leaves an edit that keeps it", () => {
    const a = protocol("draft", [{ status: "draft", at: "2026-01-01T00:00:00Z" }]);
    expect(withStatusHistory(a, protocol("draft", a.statusHistory), "2026-02-01T00:00:00Z", "Ada")).toEqual(protocol("draft", a.statusHistory));
    const b = withStatusHistory(a, protocol("submitted"), "2026-02-01T00:00:00Z", "Ada");
    expect(b.statusHistory).toEqual([
      { status: "draft", at: "2026-01-01T00:00:00Z" },
      { status: "submitted", at: "2026-02-01T00:00:00Z", by: "Ada" },
    ]);
    expect(reachedAt(b, "submitted")).toBe("2026-02-01T00:00:00Z");
    expect(reachedAt(b, "approved")).toBeNull();
  });

  it("starts a history with the status a protocol had before it, undated", () => {
    const b = withStatusHistory(protocol("draft"), protocol("submitted"), "2026-02-01T00:00:00Z", "");
    expect(b.statusHistory).toEqual([{ status: "draft", at: "" }, { status: "submitted", at: "2026-02-01T00:00:00Z" }]);
    expect(reachedAt(b, "draft")).toBeNull();
  });
});
