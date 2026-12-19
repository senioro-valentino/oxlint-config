import { defineRule } from "@oxlint/plugins";

import { isTestFunction, readTestModules, testModulesSchema } from "../shared/bun-test.ts";
import { memberName } from "../shared/imports.ts";

import type { ESTree } from "@oxlint/plugins";

const focusableTestFunctions = new Set(["describe", "it", "test"]);

/** The `<name>.only` member of a `<name>.only(...)` or `<name>.only.each(...)` callee, else null. */
function onlyMember(callee: ESTree.Expression): ESTree.MemberExpression | null {
  if (callee.type !== "MemberExpression") return null;
  const name = memberName(callee);

  if (name === "only") return callee;

  if (
    name === "each" &&
    callee.object.type === "MemberExpression" &&
    memberName(callee.object) === "only"
  ) {
    return callee.object;
  }

  return null;
}

/** Ban focused bun:test, vitest and Playwright tests, which silently skip every other test in the file. */
export const noFocusedTestsRule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Disallow `.only` on describe, it and test imported from bun:test, vitest, @playwright/test or a configured module; a focused test skips the rest of the file.",
    },
    messages: {
      focusedTest:
        "Remove `.only`: a focused test makes every other test in the file skip silently.",
    },
    schema: [testModulesSchema],
    defaultOptions: [{ testModules: [] }],
  },
  createOnce(context) {
    let testModules: ReadonlySet<string> = new Set();

    return {
      before() {
        testModules = readTestModules(context.options[0]);
      },
      CallExpression(node) {
        if (node.callee.type === "Super" || node.callee.type === "V8IntrinsicExpression") return;
        const member = onlyMember(node.callee);

        if (
          member !== null &&
          isTestFunction(context.sourceCode, member.object, focusableTestFunctions, testModules)
        ) {
          context.report({ node, messageId: "focusedTest" });
        }
      },
    };
  },
});
