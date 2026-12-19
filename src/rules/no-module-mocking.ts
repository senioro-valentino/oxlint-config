import { defineRule } from "@oxlint/plugins";

import { memberName } from "../shared/imports.ts";
import { isBunTestMock, isSpyOn, isTestFrameworkObject } from "../shared/test-frameworks.ts";

import type { ESTree, SourceCode } from "@oxlint/plugins";

const moduleMockMethods = new Set(["doMock", "mock", "unstable_mockModule"]);

function moduleMockCall(sourceCode: SourceCode, callee: ESTree.Expression): boolean {
  if (callee.type !== "MemberExpression") return false;
  const method = memberName(callee);

  if (method === null) return false;

  // bun:test's `mock(fn)` is a spy; only its `mock.module(...)` replaces a module.
  if (method === "module" && isBunTestMock(sourceCode, callee.object)) return true;

  return isTestFrameworkObject(sourceCode, callee.object) && moduleMockMethods.has(method);
}

/** Whether the node is `<X>.prototype` or `<X>["prototype"]`. */
function isPrototypeMember(node: ESTree.Node): node is ESTree.MemberExpression {
  return node.type === "MemberExpression" && memberName(node) === "prototype";
}

/** Whether the node is `Object.getPrototypeOf(...)`. */
function isGetPrototypeOfCall(node: ESTree.Node): boolean {
  return (
    node.type === "CallExpression" &&
    node.callee.type === "MemberExpression" &&
    node.callee.object.type === "Identifier" &&
    node.callee.object.name === "Object" &&
    memberName(node.callee) === "getPrototypeOf"
  );
}

/** Whether the call spies on a class prototype, which patches every instance in the process. */
function prototypeSpyCall(
  sourceCode: SourceCode,
  callee: ESTree.Expression,
  target: ESTree.Node | undefined,
): boolean {
  if (target === undefined || !(isPrototypeMember(target) || isGetPrototypeOfCall(target)))
    return false;

  return isSpyOn(sourceCode, callee);
}

/** Whether the assignment target is `<X>.prototype` or a member of it. */
function isPrototypeAssignment(target: ESTree.Node): boolean {
  if (target.type !== "MemberExpression") return false;

  return memberName(target) === "prototype" || isPrototypeMember(target.object);
}

/** Ban test framework module mocking and prototype patching in favor of real dependency seams. */
export const noModuleMockingRule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Disallow Vitest, Jest and bun:test module mocking, prototype spies and prototype reassignment; tests must replace dependencies through real interfaces.",
    },
    messages: {
      moduleMock:
        "Replace module mocking with dependency injection through a real interface, service layer, or faithful test implementation.",
      prototypeSpy:
        "A spy on a class prototype patches every instance in the process; inject the dependency or fake it at a real seam (a faulty test DB, a fake binding) instead.",
      prototypePatch:
        "Reassigning a class prototype member patches every instance in the process; inject the dependency or fake it at a real seam instead.",
    },
  },
  createOnce(context) {
    return {
      CallExpression(node) {
        if (node.callee.type === "Super" || node.callee.type === "V8IntrinsicExpression") return;

        if (moduleMockCall(context.sourceCode, node.callee)) {
          context.report({ node, messageId: "moduleMock" });
        } else if (prototypeSpyCall(context.sourceCode, node.callee, node.arguments[0])) {
          context.report({ node, messageId: "prototypeSpy" });
        }
      },
      AssignmentExpression(node) {
        if (isPrototypeAssignment(node.left)) {
          context.report({ node, messageId: "prototypePatch" });
        }
      },
    };
  },
});
