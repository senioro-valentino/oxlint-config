import { defineRule } from "@oxlint/plugins";

import type { ESTree, SourceCode } from "@oxlint/plugins";

/** `node` itself, or the outermost parentheses wrapped around it. */
function withParentheses(node: ESTree.Node): ESTree.Node {
  let current = node;

  while (current.parent?.type === "ParenthesizedExpression") {
    current = current.parent;
  }

  return current;
}

/** `x instanceof Error ? x.message : String(x)`, the same `x` in all three places. */
function isStringifiedError(sourceCode: SourceCode, node: ESTree.ConditionalExpression): boolean {
  const { test, consequent, alternate } = node;

  if (test.type !== "BinaryExpression" || test.operator !== "instanceof") return false;

  if (test.right.type !== "Identifier" || test.right.name !== "Error") return false;
  const caught = sourceCode.getText(test.left);

  if (consequent.type !== "MemberExpression" || consequent.computed) return false;

  if (consequent.property.type !== "Identifier" || consequent.property.name !== "message")
    return false;

  if (sourceCode.getText(consequent.object) !== caught) return false;

  if (alternate.type !== "CallExpression" || alternate.callee.type !== "Identifier") return false;

  if (alternate.callee.name !== "String" || alternate.arguments.length !== 1) return false;
  const [argument] = alternate.arguments;

  return argument !== undefined && sourceCode.getText(argument) === caught;
}

/** True when `node` is an argument of `logger.<method>(…)` or `logger?.<method>(…)`. */
function isLoggerArgument(node: ESTree.Node): boolean {
  const argument = withParentheses(node);
  const call = argument.parent;

  if (call?.type !== "CallExpression" || call.callee.type !== "MemberExpression") return false;

  const { object } = call.callee;

  return (
    object.type === "Identifier" &&
    object.name === "logger" &&
    call.arguments.some((candidate) => candidate === argument)
  );
}

/** True when `node` is the value of a non-computed `error` key: `error: …` or `"error": …`. */
function isErrorPropertyValue(node: ESTree.Node, property: ESTree.Node): boolean {
  if (property.type !== "Property" || property.computed || property.value !== node) return false;

  const { key } = property;

  return (
    (key.type === "Identifier" && key.name === "error") ||
    (key.type === "Literal" && key.value === "error")
  );
}

/**
 * Ban a caught error stringified inside a logger call's arguments: the logger serializes an Error with its stack only
 * under `error`, so `x instanceof Error ? x.message : String(x)` there drops the stack. Three positions are flagged:
 * the value of an `error` property of an object argument, a bare argument, and a template-literal argument's
 * interpolation. Any other key (`errorMessage` beside `errorStack`) stays a string, as the logger would leave an
 * Error under it unserialized. A value built in a const first is out of the rule's reach.
 */
export const noErrorMessageStringifyRule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description: "Disallow stringifying a caught error inside the arguments of a logger call.",
    },
    messages: {
      stringifiedError:
        "This logger call stringifies a caught error and drops its stack. Log the caught error itself under `error`, so the logger keeps its stack, and keep the message text free of it.",
    },
  },
  createOnce(context) {
    return {
      ConditionalExpression(node) {
        if (!isStringifiedError(context.sourceCode, node)) return;
        const self = withParentheses(node);
        const { parent } = self;

        if (parent === null) return;

        const flagged =
          (parent.type === "CallExpression" && isLoggerArgument(self)) ||
          (parent.type === "TemplateLiteral" && isLoggerArgument(parent)) ||
          (isErrorPropertyValue(self, parent) &&
            parent.parent?.type === "ObjectExpression" &&
            isLoggerArgument(parent.parent));

        if (flagged) context.report({ node, messageId: "stringifiedError" });
      },
    };
  },
});
