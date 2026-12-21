import { describe, expect, it } from "vitest";
import { mergeStoredProtocols } from "./tab-sync";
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
