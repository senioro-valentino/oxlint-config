// The opt-in sonarjs layer. The package.json of eslint-plugin-sonarjs declares LGPL-3.0-only, and its LICENSE file is
// the Sonar Source-Available License v1.0: read it before use. The consumer installs the plugin; this package does not.
import type { OxlintConfig } from "oxlint";

import { testCaseFiles, testFiles } from "./test-files.ts";

/** 27 eslint-plugin-sonarjs rules, two more on test files, and nine of the 27 off in test cases. */
export const sonarjs: OxlintConfig = {
  jsPlugins: [{ name: "sonarjs", specifier: "eslint-plugin-sonarjs" }],
  rules: {
    "sonarjs/no-identical-functions": "error",
    "sonarjs/prefer-immediate-return": "error",
    "sonarjs/prefer-single-boolean-return": "error",
    "sonarjs/no-redundant-boolean": "error",
    "sonarjs/no-useless-catch": "error",
    "sonarjs/no-small-switch": "error",
    "sonarjs/cognitive-complexity": ["error", 15],
    "sonarjs/no-nested-conditional": "error",
    "sonarjs/no-nested-template-literals": "error",
    "sonarjs/no-invariant-returns": "error",
    "sonarjs/no-nested-assignment": "error",
    "sonarjs/no-nested-functions": ["error", { threshold: 4 }],
    "sonarjs/super-linear-regex": "error",
    "sonarjs/regex-complexity": "error",
    "sonarjs/slow-regex": "error",
    "sonarjs/concise-regex": "error",
    "sonarjs/anchor-precedence": "error",
    "sonarjs/duplicates-in-character-class": "error",
    "sonarjs/misplaced-loop-counter": "error",
    "sonarjs/updated-loop-counter": "error",
    "sonarjs/todo-tag": "error",
    "sonarjs/code-eval": "error",
    "sonarjs/no-hardcoded-ip": "error",
    "sonarjs/no-inverted-boolean-check": "error",
    "sonarjs/prefer-promise-shorthand": "error",
    "sonarjs/no-use-of-empty-return-value": "error",
    "sonarjs/reduce-initial-value": "error",
  },
  overrides: [
    {
      files: [...testFiles],
      rules: {
        "sonarjs/no-trivial-assertions": "error",
        "sonarjs/no-fixed-wait-in-tests": "error",
      },
    },
    {
      files: [...testCaseFiles],
      rules: {
        "sonarjs/no-nested-conditional": "off",
        "sonarjs/no-nested-template-literals": "off",
        "sonarjs/no-invariant-returns": "off",
        "sonarjs/no-nested-assignment": "off",
        "sonarjs/super-linear-regex": "off",
        "sonarjs/regex-complexity": "off",
        "sonarjs/duplicates-in-character-class": "off",
        "sonarjs/no-hardcoded-ip": "off",
        "sonarjs/no-inverted-boolean-check": "off",
      },
    },
  ],
};
