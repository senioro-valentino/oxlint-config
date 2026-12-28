import { describe, expect, it } from "vitest";

import { createProcessRefMatcher } from "./process-refs.ts";

describe("createProcessRefMatcher", () => {
  it("finds the default process references of a text, earliest first", () => {
    const findRefs = createProcessRefMatcher();

    expect(findRefs("Wave 2 follows rev-3; the flag was renamed.")).toStrictEqual([
      { index: 0, ref: "Wave 2" },
      { index: 15, ref: "rev-3" },
      { index: 31, ref: "was renamed" },
    ]);
  });

  it("finds nothing in a text without a process reference", () => {
    expect(createProcessRefMatcher()("Fixes #12 in v1.4.0; see TICKET-7.")).toStrictEqual([]);
  });

  it("finds the caller's extra patterns beside the default ones", () => {
    const findRefs = createProcessRefMatcher({ extraPatterns: [String.raw`\bTICKET-\d+\b`] });

    expect(findRefs("TICKET-7 lands with phase 1.")).toStrictEqual([
      { index: 0, ref: "TICKET-7" },
      { index: 20, ref: "phase 1" },
    ]);
  });

  it("reports overlapping matches once, as the earliest and longest", () => {
    const findRefs = createProcessRefMatcher({ extraPatterns: [String.raw`\bphase-\d+-[A-Z]\d`] });

    expect(findRefs("See phase-3-S2 here.")).toStrictEqual([{ index: 4, ref: "phase-3-S2" }]);
  });

  it("gives the same result for every text it reads", () => {
    const findRefs = createProcessRefMatcher({ extraPatterns: [String.raw`\bTICKET-\d+\b`] });
    const first = findRefs("TICKET-7");

    expect(first).toStrictEqual([{ index: 0, ref: "TICKET-7" }]);
    expect(findRefs("TICKET-7")).toStrictEqual(first);
  });

  it("throws on an extra pattern that is not a regular expression", () => {
    expect(() => createProcessRefMatcher({ extraPatterns: ["("] })).toThrow(/regular expression/i);
  });
});
