// The opt-in sonarjs layer. eslint-plugin-sonarjs is LGPL-3.0-only, so the consumer installs it; this package does not.
import type { OxlintConfig } from "oxlint";

import { testFiles } from "./test-files.ts";

/** 11 eslint-plugin-sonarjs rules; four relaxed and one added on test files. */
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
  },
  overrides: [
    {
      files: [...testFiles],
      rules: {
        "sonarjs/no-nested-conditional": "off",
        "sonarjs/no-nested-template-literals": "off",
        "sonarjs/no-invariant-returns": "off",
        "sonarjs/no-nested-assignment": "off",
        "sonarjs/no-trivial-assertions": "error",
      },
    },
  ],
};
