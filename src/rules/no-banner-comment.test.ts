import { RuleTester } from "../testing/rule-tester.ts";

import { noBannerCommentRule } from "./no-banner-comment.ts";

const tester = new RuleTester({ languageOptions: { parserOptions: { lang: "ts" } } });

const ruler = { messageId: "ruler" };
const titled = { messageId: "titled" };

tester.run("anti-slop/no-banner-comment", noBannerCommentRule, {
  valid: [
    "// Helpers for the upload path.\nconst value = 1;",
    "// The range a─b is drawn with one box character.\nconst value = 1;",
    "// ──\nconst value = 1;",
    "// --\nconst value = 1;",
    "// - one item\nconst value = 1;",
    { code: "// ── Title ──\nconst value = 1;", options: [{ flagTitled: false }] },
    {
      name: "minLength raises the ruler length",
      code: "// -----\nconst value = 1;",
      options: [{ minLength: 6 }],
    },
  ],
  invalid: [
    {
      code: "// ==== VALIDATION HELPERS ====\nconst value = 1;",
      output: "// VALIDATION HELPERS\nconst value = 1;",
      errors: [titled],
    },
    {
      code: "const first = 0;\n// -----\nconst value = 1;",
      output: "const first = 0;\nconst value = 1;",
      errors: [ruler],
    },
    {
      name: "minLength lowers the ruler length",
      code: "const first = 0;\n// --\nconst value = 1;",
      output: "const first = 0;\nconst value = 1;",
      options: [{ minLength: 2 }],
      errors: [ruler],
    },
    {
      name: "a box-drawing heading keeps its title",
      code: "// ── Title ──\nconst value = 1;",
      output: "// Title\nconst value = 1;",
      errors: [{ ...titled, line: 1, column: 0, endLine: 1, endColumn: 14 }],
    },
    {
      name: "a box-drawing heading closed by a long ruler keeps its title",
      code: "// ── Upload helpers ──────────────\nconst value = 1;",
      output: "// Upload helpers\nconst value = 1;",
      errors: [titled],
    },
    {
      name: "an unclosed box-drawing heading",
      code: "// ── Title\nconst value = 1;",
      output: "// Title\nconst value = 1;",
      errors: [titled],
    },
    {
      name: "a double-line box heading",
      code: "// ═══ Section ═══\nconst value = 1;",
      output: "// Section\nconst value = 1;",
      errors: [titled],
    },
    {
      name: "a box-drawing ruler is deleted with its line",
      code: "const first = 0;\n  // ───────────────\nconst value = 1;",
      output: "const first = 0;\nconst value = 1;",
      errors: [ruler],
    },
    {
      name: "a box-drawing ruler inside a block comment is reported without a fix",
      code: "/*\n ───────────────\n Notes.\n */\nconst value = 1;",
      output: null,
      errors: [{ ...ruler, line: 2, column: 0, endLine: 2, endColumn: 16 }],
    },
    {
      name: "a trailing banner is reported without a fix",
      code: "const value = 1; // ── Title ──",
      output: null,
      errors: [titled],
    },
  ],
});
