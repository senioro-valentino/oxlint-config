import { describe, expect, it } from "vitest";

import { RuleTester } from "../testing/rule-tester.ts";

import { stageWords } from "../shared/process-refs.ts";
import { noProcessRefsInCommentsRule } from "./no-process-refs-in-comments.ts";

const tester = new RuleTester({ languageOptions: { parserOptions: { lang: "ts" } } });

/** One expected diagnostic for `ref`. */
function processRef(ref: string) {
  return { messageId: "processRef", data: { ref } };
}

/** A line comment holding `text`, then a statement, so the comment is not the whole file. */
function lineComment(text: string): string {
  return `// ${text}\nconst value = 1;`;
}

/** The option a consumer sets for its own spec, decision and acceptance IDs: `S10`, `D17`, `A14`. */
const withLetterIds = [{ extraPatterns: [String.raw`\b[SDA]\d+\b`] }];

const negatives = [
  "D1",
  "R2",
  "S3",
  "KV",
  "#294",
  "S3776",
  "RFC 7231",
  "2026-10-12",
  "v1.16.0",
  "TS7",
  "sha256",
  "ES2022",
  "HTTP 404",
  "e8e4d1f057a5",
  "a phase-locked loop",
  "the wave-form view",
  "a slice-of-3 batch",
  "a multiphase-3-step job",
];

/** Each process-reference example, paired with the text the rule reports where that is shorter than the example. */
const positives: (string | [text: string, ref: string])[] = [
  "rev-3",
  "phase 1",
  "wave 2",
  "slice 1",
  ["[PIN phase-4-initiate-race]", "phase-4-initiate-race"],
  ["FIXED phase-3-team-ids", "phase-3-team-ids"],
  ["PHASE-3-SPEC.md", "PHASE-3-SPEC"],
  "phase-3-followup-B8",
  ["the phase-4 e2e suites", "phase-4"],
  ["the frozen Phase-0 baseline", "Phase-0"],
  "wave-2",
  "changed from",
  "per review",
  "formerly",
  "was renamed",
  "no longer use",
  "no longer uses",
];

tester.run("anti-slop/no-process-refs-in-comments", noProcessRefsInCommentsRule, {
  valid: [
    ...negatives.map((text) => lineComment(`Reads ${text} before the write.`)),
    'const label = "phase 3";',
    "const label = `see rev-3 and wave 2`;",
    lineComment("Each phase of the sweep retries once."),
    lineComment("The wave of deletes drains before the phase starts."),
    "/* Bound to D1, R2 and S3; see #294. */\nconst value = 1;",
    {
      name: "a consumer ID passes without extraPatterns",
      code: lineComment("Reads S10 and D17 here."),
    },
    {
      name: "extraPatterns match case-sensitively",
      code: lineComment("Reads the s10 note here."),
      options: withLetterIds,
    },
    {
      name: "extraPatterns read comments only",
      code: 'const label = "S10";',
      options: withLetterIds,
    },
  ],
  invalid: [
    ...positives.map((positive) => {
      const [text, ref] = Array.isArray(positive) ? positive : [positive, positive];

      return { code: lineComment(`Reads ${text} here.`), errors: [processRef(ref)] };
    }),
    {
      code: lineComment("Rev-4 and Phase 2 apply."),
      errors: [processRef("Rev-4"), processRef("Phase 2")],
    },
    // Built from the shared list, so a stage word added there once is proven to reach both the spaced and hyphen forms.
    ...stageWords.map((word) => ({
      name: `the stage word "${word}" reports in the spaced and the hyphen form`,
      code: lineComment(`Reads ${word} 7 and ${word}-8-slug here.`),
      errors: [processRef(`${word} 7`), processRef(`${word}-8-slug`)],
    })),
    { code: "/**\n * Added in REV-12.\n */\nconst value = 1;", errors: [processRef("REV-12")] },
    // oxlint's RuleTester compares 0-based columns; the CLI prints them 1-based.
    {
      code: "const value = 1; // rev-26 then phase 6",
      errors: [
        { ...processRef("rev-26"), line: 1, column: 20, endLine: 1, endColumn: 26 },
        { ...processRef("phase 6"), line: 1, column: 32, endLine: 1, endColumn: 39 },
      ],
    },
    {
      code: "const value = 1;\n/* first line\n   then rev-4 */",
      errors: [{ ...processRef("rev-4"), line: 3, column: 8, endLine: 3, endColumn: 13 }],
    },
    {
      name: "each extraPatterns match reports as a process reference",
      code: lineComment("Keeps S10 and D17 apart."),
      options: withLetterIds,
      errors: [processRef("S10"), processRef("D17")],
    },
    {
      name: "extraPatterns and the default patterns report together, earliest first",
      code: lineComment("Per A14, rev-2 holds."),
      options: withLetterIds,
      errors: [processRef("A14"), processRef("rev-2")],
    },
    {
      name: "extraPatterns compile with the unicode flag",
      code: lineComment("Reads Ä7 here."),
      options: [{ extraPatterns: [String.raw`\p{Lu}\d`] }],
      errors: [processRef("Ä7")],
    },
    {
      name: "an extraPatterns match inside a default match reports once, as the longer match",
      code: lineComment("Reads phase-3-S2 here."),
      options: withLetterIds,
      errors: [processRef("phase-3-S2")],
    },
    {
      code: "const value = 1; // S10 then D17",
      options: withLetterIds,
      errors: [
        { ...processRef("S10"), line: 1, column: 20, endLine: 1, endColumn: 23 },
        { ...processRef("D17"), line: 1, column: 29, endLine: 1, endColumn: 32 },
      ],
    },
  ],
});

/** Runs `cases` through RuleTester now, so an error the rule throws reaches the caller. */
function runNow(cases: Parameters<RuleTester["run"]>[2]): void {
  const { describe: suite, it: test } = RuleTester;
  RuleTester.describe = (_text, method) => method();
  RuleTester.it = (_text, method) => method();

  try {
    tester.run("anti-slop/no-process-refs-in-comments", noProcessRefsInCommentsRule, cases);
  } finally {
    RuleTester.describe = suite;
    RuleTester.it = test;
  }
}

describe("anti-slop/no-process-refs-in-comments with an invalid extraPatterns entry", () => {
  it("fails the lint run on an entry that is not a regular expression", () => {
    const code = lineComment("Reads S10 here.");

    expect(() =>
      runNow({ valid: [{ code, options: [{ extraPatterns: ["("] }] }], invalid: [] }),
    ).toThrow(/regular expression/i);
  });
});
