import { defineRule } from "@oxlint/plugins";

import { memberName } from "../shared/imports.ts";
import { resolveVariable } from "../shared/scope.ts";
import { isSpyOn } from "../shared/test-frameworks.ts";

import type { ESTree, SourceCode } from "@oxlint/plugins";

/**
 * Whether the member reads a spy's own restore, called or passed as a callback: `<spy>.mockRestore`. The process-wide
 * forms (`<vi|jest>.restoreAllMocks`, bun:test's `mock.restore`) do not count: they undo every spy in the process.
 */
function isRestoreMember(member: ESTree.MemberExpression): boolean {
  return memberName(member) === "mockRestore";
}

/**
 * Whether the spied object is a variable declared inside a function, such as a spinner or context a test builds for
 * itself: its spy goes when the object does. A parameter, module-level binding or member may be shared, so it counts.
 */
function isFunctionLocalObject(
  sourceCode: SourceCode,
  target: ESTree.Argument | undefined,
): boolean {
  if (target?.type !== "Identifier") return false;
  const variable = resolveVariable(sourceCode, target);

  if (variable === null || variable.scope.variableScope.type !== "function") return false;

  return (
    variable.defs.length > 0 && variable.defs.every((definition) => definition.type === "Variable")
  );
}

/** Require a test file that spies on an object to restore spies in the same file. */
export const requireSpyRestoreRule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Require a file that spies on a shared object to restore its spies with mockRestore; an unrestored spy outlives the file.",
    },
    messages: {
      unrestoredSpy:
        "Restore this spy with its own mockRestore in the same file: an unrestored spy stays installed for every later test file in the process, and restoreAllMocks or mock.restore undoes every spy in the process.",
    },
  },
  createOnce(context) {
    let spyCalls: ESTree.CallExpression[] = [];
    let restores = false;

    return {
      before() {
        spyCalls = [];
        restores = false;
      },
      CallExpression(node) {
        if (node.callee.type === "Super" || node.callee.type === "V8IntrinsicExpression") return;

        if (
          isSpyOn(context.sourceCode, node.callee) &&
          !isFunctionLocalObject(context.sourceCode, node.arguments[0])
        ) {
          spyCalls.push(node);
        }
      },
      MemberExpression(node) {
        if (isRestoreMember(node)) restores = true;
      },
      "Program:exit"() {
        if (restores) return;

        for (const node of spyCalls) context.report({ node, messageId: "unrestoredSpy" });
      },
    };
  },
});
