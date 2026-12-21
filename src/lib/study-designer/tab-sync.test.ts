import { describe, expect, it } from "vitest";
import { mergeProtocolSections, mergeStoredProtocols } from "./tab-sync";
import type { StudyProtocol } from "./types";

const p = (id: string, name: string, updatedAt = "2026-12-01T00:00:00.000Z") => ({ id, name, updatedAt }) as StudyProtocol;
const names = (list: StudyProtocol[]) => list.map((x) => `${x.id}:${x.name}`);

describe("mergeStoredProtocols", () => {
  const base = [p("a", "A"), p("b", "B")];

  it("takes what the other tab changed, keeps what this one changed", () => {
    const mine = [p("a", "A here", "2026-12-02T00:00:00.000Z"), base[1]];
    const theirs = [base[0], p("b", "B there", "2026-12-02T00:00:00.000Z")];
    expect(names(mergeStoredProtocols(mine, base, theirs))).toEqual(["a:A here", "b:B there"]);
  });

  it("keeps the protocol changed last when both tabs changed it, this tab's on a tie", () => {
    const mine = [p("a", "A here", "2026-12-03T00:00:00.000Z"), p("b", "B here", "2026-12-02T00:00:00.000Z")];
    const theirs = [p("a", "A there", "2026-12-02T00:00:00.000Z"), p("b", "B there", "2026-12-04T00:00:00.000Z")];
    expect(names(mergeStoredProtocols(mine, base, theirs))).toEqual(["a:A here", "b:B there"]);
    const tie = [p("a", "A there", "2026-12-03T00:00:00.000Z"), base[1]];
    expect(names(mergeStoredProtocols(mine, base, tie))[0]).toBe("a:A here");
  });

  it("adds the protocols the other tab made, after this tab's, and keeps this tab's new ones", () => {
    const mine = [...base, p("c", "C here")];
    const theirs = [...base, p("d", "D there")];
    expect(names(mergeStoredProtocols(mine, base, theirs))).toEqual(["a:A", "b:B", "c:C here", "d:D there"]);
  });

  it("follows a deletion, unless the other side changed the protocol since", () => {
    // Deleted there: gone here, but for the one changed here.
    const mine = [base[0], p("b", "B here", "2026-12-02T00:00:00.000Z")];
    expect(names(mergeStoredProtocols(mine, base, []))).toEqual(["b:B here"]);
    // Deleted here: stays deleted, but for the one changed there.
    const theirs = [base[0], p("b", "B there", "2026-12-02T00:00:00.000Z")];
    expect(names(mergeStoredProtocols([], base, theirs))).toEqual(["b:B there"]);
  });

  it("gives back this tab's own list when the other tab's changes nothing here", () => {
    const mine = [p("a", "A here", "2026-12-02T00:00:00.000Z"), base[1]];
    // The other tab saved what this one had (read back from storage: equal, not the same objects).
    expect(mergeStoredProtocols(mine, base, JSON.parse(JSON.stringify(base)))).toBe(mine);
    expect(mergeStoredProtocols(mine, mine, JSON.parse(JSON.stringify(mine)))).toBe(mine);
  });
});

describe("mergeProtocolSections", () => {
  const at = (day: number) => `2026-12-0${day}T00:00:00.000Z`;
  const base = { id: "a", name: "A", updatedAt: at(1), context: { content: "c" }, objectives: { primary: "o" }, texts: { en: { "context.content": "c" } }, fields: { aims: "x", funds: 1 } } as unknown as StudyProtocol;

  it("takes each side's sections, and keeps both authors' edits of different sections", () => {
    const mine = { ...base, updatedAt: at(2), context: { content: "mine" } } as StudyProtocol;
    const theirs = { ...base, updatedAt: at(3), objectives: { primary: "theirs" } } as unknown as StudyProtocol;
    const { merged, conflicts } = mergeProtocolSections(base, mine, theirs);
    expect(merged.context).toEqual({ content: "mine" });
    expect(merged.objectives).toEqual({ primary: "theirs" });
    expect(merged.updatedAt).toBe(at(3));
    expect(conflicts).toEqual([]);
  });

  it("gives a section both changed to the one changed last, and names it", () => {
    const mine = { ...base, updatedAt: at(4), context: { content: "mine" } } as StudyProtocol;
    const theirs = { ...base, updatedAt: at(3), context: { content: "theirs" } } as StudyProtocol;
    const { merged, conflicts } = mergeProtocolSections(base, mine, theirs);
    expect(merged.context).toEqual({ content: "mine" });
    expect(conflicts).toEqual(["context"]);
    expect(mergeProtocolSections(base, { ...mine, updatedAt: at(2) }, theirs).merged.context).toEqual({ content: "theirs" });
  });

  it("merges the texts in each language text by text, and the template's values value by value", () => {
    const mine = { ...base, updatedAt: at(2), texts: { en: { "context.content": "c" }, fr: { "context.content": "le mien" } }, fields: { aims: "mine", funds: 1 } } as unknown as StudyProtocol;
    const theirs = { ...base, updatedAt: at(3), texts: { en: { "context.content": "theirs" } }, fields: { aims: "x", funds: 2 } } as unknown as StudyProtocol;
    const { merged, conflicts } = mergeProtocolSections(base, mine, theirs);
    expect(merged.texts).toEqual({ en: { "context.content": "theirs" }, fr: { "context.content": "le mien" } });
    expect(merged.fields).toEqual({ aims: "mine", funds: 2 });
    expect(conflicts).toEqual([]);
  });

  it("serves the tabs' merge: a protocol both tabs changed keeps both", () => {
    const mine = [{ ...base, updatedAt: at(2), context: { content: "mine" } } as StudyProtocol];
    const theirs = [{ ...base, updatedAt: at(3), objectives: { primary: "theirs" } } as unknown as StudyProtocol];
    const [merged] = mergeStoredProtocols(mine, [base], theirs);
    expect(merged.context).toEqual({ content: "mine" });
    expect(merged.objectives).toEqual({ primary: "theirs" });
  });
});
