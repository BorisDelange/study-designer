import { describe, expect, it } from "vitest";
import { isListById, mergeById } from "./merge";

const a = { id: "a", v: 1 };
const b = { id: "b", v: 1 };
const c = { id: "c", v: 1 };

describe("merging a list another author changed", () => {
  it("takes each side's own changes, this page's on an item changed on both", () => {
    const mine = [{ ...a, v: 2 }, { ...b, v: 3 }];
    const theirs = [a, { ...b, v: 9 }, c];
    expect(mergeById([a, b], mine, theirs)).toEqual([{ ...a, v: 2 }, { ...b, v: 3 }, c]);
    expect(mergeById([a, b], [a, b], [{ ...a, v: 5 }, b])).toEqual([{ ...a, v: 5 }, b]);
  });

  it("removes what one side removed, unless the other changed it since", () => {
    expect(mergeById([a, b], [a], [a, b])).toEqual([a]);
    expect(mergeById([a, b], [a, b], [a])).toEqual([a]);
    expect(mergeById([a, b], [a, { ...b, v: 2 }], [a])).toEqual([a, { ...b, v: 2 }]);
    expect(mergeById([a, b], [a], [a, { ...b, v: 2 }])).toEqual([a, { ...b, v: 2 }]);
  });

  it("knows a list it can merge", () => {
    expect(isListById([a, b])).toBe(true);
    expect(isListById([{ name: "x" }])).toBe(false);
    expect(isListById({ id: "a" })).toBe(false);
  });
});
