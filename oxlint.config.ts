// This repo lints itself with its own base and anti-slop layers. The layers come from the source entry, so typecheck
// needs no build; the anti-slop plugin specifier resolves to dist/, so lint runs after the build.
import { defineConfig } from "oxlint";

import { antiSlop, base } from "./src/index.ts";

export default defineConfig({
  extends: [base, antiSlop],
  ignorePatterns: ["dist", "test/consumer/fixtures/**"],
  overrides: [
    // knownValueEvidence and isBroadRecordType branch once per expression or type shape. Ceiling at the measured value.
    {
      files: ["src/rules/no-widen-then-assert.ts"],
      rules: { complexity: ["error", { max: 27 }] },
    },
    // isKnownArrayExpression branches once per expression shape that yields an array. Ceiling at the measured value.
    {
      files: ["src/shared/array-method.ts"],
      rules: { complexity: ["error", { max: 20 }] },
    },
    // The CallExpression visitor checks each reducer and accumulator shape in turn. Ceiling at the measured value.
    {
      files: ["src/rules/no-reduce-accumulator-copy.ts"],
      rules: { complexity: ["error", { max: 18 }] },
    },
    // hasKnownCallArgumentEvidence branches once per argument shape it accepts. Ceiling at the measured value.
    {
      files: ["src/rules/no-known-value-widening.ts"],
      rules: { complexity: ["error", { max: 18 }] },
    },
    // classifyWideningReference and isBroadMappedKey branch once per type shape. Ceiling at the measured value.
    {
      files: ["src/shared/dictionary-types.ts"],
      rules: { complexity: ["error", { max: 16 }] },
    },
    // Vendored upstream code, kept close to upstream, so its regex stays. Ceiling at the measured length.
    {
      files: ["src/vendor/eslint-stylistic/padding-line-between-statements.ts"],
      rules: {
        "max-lines": ["error", { max: 873 }],
        "typescript/prefer-string-starts-ends-with": "off",
      },
    },
  ],
});
