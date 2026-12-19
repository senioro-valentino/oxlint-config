import { defineRule } from "@oxlint/plugins";

import { isNamedImport, memberName } from "../shared/imports.ts";

import type { ESTree, SourceCode } from "@oxlint/plugins";

const mockFactory: ReadonlySet<string> = new Set(["mock"]);
const mockObjects: ReadonlySet<string> = new Set(["vi", "jest"]);

/**
 * Whether the callee is bun:test's `mock`, or `fn` on bun:test's `vi` or `jest`. Vitest mocks are left to the native
 * `vitest/require-mock-type-parameters` rule.
 */
function isBunMockFactory(sourceCode: SourceCode, callee: ESTree.Expression): boolean {
  if (callee.type === "MemberExpression") {
    return (
      memberName(callee) === "fn" &&
      isNamedImport(sourceCode, callee.object, "bun:test", mockObjects)
    );
  }

  return isNamedImport(sourceCode, callee, "bun:test", mockFactory);
}

/** Require a type argument or an implementation on bun:test mock functions. */
export const requireTypedMockRule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Require a type argument or an implementation on bun:test `mock()`, `vi.fn()` and `jest.fn()`; an untyped mock is typed `(...args: any[]) => any`.",
    },
    messages: {
      typedMock:
        "Give this mock its signature, `vi.fn<Signature>()`, or pass an implementation: an untyped mock is typed `(...args: any[]) => any`, so its calls and return values escape type checking.",
    },
  },
  createOnce(context) {
    return {
      CallExpression(node) {
        if (node.callee.type === "Super" || node.callee.type === "V8IntrinsicExpression") return;

        if (
          node.arguments.length > 0 ||
          (node.typeArguments !== undefined && node.typeArguments !== null)
        )
          return;

        if (isBunMockFactory(context.sourceCode, node.callee))
          context.report({ node, messageId: "typedMock" });
      },
    };
  },
});
