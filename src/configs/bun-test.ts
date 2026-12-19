// The Bun test layer: eslint-plugin-jest's rules through the jest-bun wrapper, which reads tests from "bun:test".
import type { OxlintConfig } from "oxlint";

import { packageName } from "./package-name.ts";
import { testFiles } from "./test-files.ts";

const anyValue = "Passes for any value but undefined; assert the exact value.";

const anyTruthyValue = "Passes for any truthy value; assert the exact value.";

const anyFalsyValue =
  "Passes for false, 0, an empty string, null and undefined alike; assert the exact value.";

const anyFalsyResolved =
  "Passes for false, 0, an empty string, null and undefined alike; assert the exact resolved value.";

const anyFalsyRejection =
  "Passes for false, 0, an empty string, null and undefined alike; assert the exact rejection reason.";

const restoresEverySpy =
  "Restores every spy in the process; restore each spy with its own mockRestore().";

const bunOnlyForm = "A bun-only test form the jest-bun rules cannot see into; write a plain test.";

const placeholderTest =
  "A placeholder that never runs; write the test, or file an issue for the missing case.";

/** On test files: 17 jest-bun rules and the test properties a Bun suite must not use. */
export const bunTest: OxlintConfig = {
  jsPlugins: [{ name: "jest-bun", specifier: `${packageName}/jest-bun` }],
  overrides: [
    {
      files: [...testFiles],
      rules: {
        "jest-bun/expect-expect": [
          "error",
          { assertFunctionNames: ["expect", "expect*", "assert*"] },
        ],
        "jest-bun/valid-expect": ["error", { maxArgs: 2, alwaysAwait: true }],
        "jest-bun/no-duplicate-hooks": "error",
        "jest-bun/valid-expect-in-promise": "error",
        "jest-bun/valid-title": [
          "error",
          { ignoreTypeOfTestName: true, ignoreTypeOfDescribeName: true },
        ],
        "jest-bun/valid-describe-callback": "error",
        "jest-bun/no-identical-title": "error",
        "jest-bun/no-disabled-tests": "error",
        "jest-bun/no-done-callback": "error",
        "jest-bun/no-test-return-statement": "error",
        "jest-bun/no-export": "error",
        "jest-bun/no-commented-out-tests": "error",
        "jest-bun/no-conditional-expect": "error",
        "jest-bun/no-restricted-matchers": [
          "error",
          {
            toBeTruthy: anyTruthyValue,
            toBeFalsy: anyFalsyValue,
            toBeDefined: anyValue,
            "not.toBeNull": "Passes for any value but null; assert the exact value, or its fields.",
            "not.toBeUndefined": anyValue,
            "not.toBeTruthy": anyFalsyValue,
            "not.toBeFalsy": anyTruthyValue,
            "resolves.toBeTruthy":
              "Passes for any truthy resolved value; assert the exact resolved value.",
            "resolves.toBeFalsy": anyFalsyResolved,
            "resolves.toBeDefined":
              "Passes for any resolved value but undefined; assert the exact resolved value.",
            "resolves.not.toBeNull":
              "Passes for any resolved value but null; assert the exact resolved value, or its fields.",
            "resolves.not.toBeUndefined":
              "Passes for any resolved value but undefined; assert the exact resolved value.",
            "resolves.not.toBeTruthy": anyFalsyResolved,
            "resolves.not.toBeFalsy":
              "Passes for any truthy resolved value; assert the exact resolved value.",
            "rejects.toBeTruthy":
              "Passes for any truthy rejection reason; assert the exact rejection reason.",
            "rejects.toBeFalsy": anyFalsyRejection,
            "rejects.toBeDefined":
              "Passes for any rejection reason but undefined; assert the exact rejection reason.",
            "rejects.not.toBeNull":
              "Passes for any rejection reason but null; assert the exact rejection reason, or its fields.",
            "rejects.not.toBeUndefined":
              "Passes for any rejection reason but undefined; assert the exact rejection reason.",
            "rejects.not.toBeTruthy": anyFalsyRejection,
            "rejects.not.toBeFalsy":
              "Passes for any truthy rejection reason; assert the exact rejection reason.",
          },
        ],
        "jest-bun/require-to-throw-message": "error",
        "jest-bun/prefer-called-with": "error",
        "jest-bun/prefer-to-have-length": "error",
        "no-restricted-properties": [
          "error",
          { object: "mock", property: "restore", message: restoresEverySpy },
          { object: "vi", property: "restoreAllMocks", message: restoresEverySpy },
          { object: "jest", property: "restoreAllMocks", message: restoresEverySpy },
          { object: "it", property: "if", message: bunOnlyForm },
          { object: "test", property: "if", message: bunOnlyForm },
          { object: "it", property: "todoIf", message: bunOnlyForm },
          { object: "test", property: "todoIf", message: bunOnlyForm },
          { object: "test", property: "serial", message: bunOnlyForm },
          { object: "it", property: "todo", message: placeholderTest },
          { object: "test", property: "todo", message: placeholderTest },
          {
            object: "describe",
            property: "todo",
            message:
              "A placeholder that never runs; write the tests, or file an issue for the missing cases.",
          },
        ],
      },
    },
  ],
};
