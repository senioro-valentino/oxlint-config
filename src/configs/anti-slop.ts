// The anti-slop layer: 31 of the 34 rules of the package's own JS plugin, at error. The other three are opt-in: each
// fits some projects only, so a project turns it on itself. The README says why.
import type { OxlintConfig } from "oxlint";

import { packageName } from "./package-name.ts";
import { testFiles } from "./test-files.ts";

/** The anti-slop plugin: 28 rules on every file and 3 more on test files. */
export const antiSlop: OxlintConfig = {
  jsPlugins: [{ name: "anti-slop", specifier: `${packageName}/plugin` }],
  rules: {
    "anti-slop/no-array-filter-map": "error",
    "anti-slop/no-reduce-accumulator-copy": "error",
    "anti-slop/no-module-mocking": "error",
    "anti-slop/no-focused-tests": "error",
    "anti-slop/no-process-refs-in-comments": "error",
    "anti-slop/no-process-refs-in-test-titles": "error",
    "anti-slop/max-comment-lines": ["error", { maxWidth: 120 }],
    "anti-slop/no-banner-comment": "error",
    "anti-slop/no-catch-and-default": "error",
    "anti-slop/no-error-message-stringify": "error",
    "anti-slop/no-multi-parameter-callback-reference": "error",
    "anti-slop/no-object-parameters": "error",
    "anti-slop/no-reflect-apply": "error",
    "anti-slop/no-reflect-get": "error",
    "anti-slop/no-unknown-returns": "error",
    "anti-slop/no-unknown-type-aliases": "error",
    "anti-slop/no-widen-then-assert": "error",
    "anti-slop/require-readable-spacing": "error",
    "anti-slop/no-chained-type-assertions": "error",
    "anti-slop/no-conditional-empty-object-spread": "error",
    "anti-slop/no-known-value-widening": "error",
    "anti-slop/no-runtime-typeof": "error",
    "anti-slop/no-unknown-parameters": "error",
    "anti-slop/no-unsafe-dictionary-type": "error",
    "anti-slop/no-unchecked-json": "error",
    "anti-slop/require-safety-comment-for-type-assertion": "error",
    "anti-slop/require-disable-reason": ["error", { minReasonWords: 4, allow: [] }],
    "anti-slop/no-log-and-rethrow": "error",
  },
  overrides: [
    {
      files: [...testFiles],
      rules: {
        "anti-slop/require-spy-restore": "error",
        "anti-slop/require-specific-assertion": "error",
        "anti-slop/require-typed-mock": "error",
      },
    },
  ],
};
