import { defineRule } from "@oxlint/plugins";

import { isTestFunction } from "../shared/bun-test.ts";
import { memberName } from "../shared/imports.ts";

import type { ESTree, SourceCode } from "@oxlint/plugins";

const expectFunction: ReadonlySet<string> = new Set(["expect"]);
const noTestModules: ReadonlySet<string> = new Set();

/** The members that may sit between `expect(subject)` and its matcher. */
const matcherModifiers: ReadonlySet<string> = new Set(["not", "rejects", "resolves"]);
const equalityMatchers: ReadonlySet<string> = new Set(["toBe", "toEqual", "toStrictEqual"]);
const errorMatchers: ReadonlySet<string> = new Set(["toThrow", "toThrowError", "toBeInstanceOf"]);

/** Methods whose boolean result hides the value a failure should show. */
const booleanMethods: ReadonlySet<string> = new Set([
  "includes",
  "has",
  "some",
  "every",
  "startsWith",
  "endsWith",
  "test",
  "isArray",
  "hasOwn",
]);

const booleanOperators: ReadonlySet<string> = new Set([
  "in",
  "instanceof",
  "<",
  ">",
  "<=",
  ">=",
  "==",
  "!=",
  "===",
  "!==",
]);

const countProperties: ReadonlySet<string> = new Set(["length", "size"]);
const vagueTypes: ReadonlySet<string> = new Set(["Object", "Function"]);
const errorType: ReadonlySet<string> = new Set(["Error"]);

interface Matcher {
  name: string;
  negated: boolean;
  subject: ESTree.Argument | undefined;
}

/** The matcher of `expect(subject).<modifiers>.<name>(...)` with a test-module `expect`, else null. */
function matcherOf(sourceCode: SourceCode, call: ESTree.CallExpression): Matcher | null {
  if (call.callee.type !== "MemberExpression") return null;
  const name = memberName(call.callee);

  if (name === null) return null;
  let target = call.callee.object;
  let negated = false;

  while (target.type === "MemberExpression") {
    const modifier = memberName(target);

    if (modifier === null || !matcherModifiers.has(modifier)) return null;

    if (modifier === "not") negated = true;
    target = target.object;
  }

  if (
    target.type !== "CallExpression" ||
    !isTestFunction(sourceCode, target.callee, expectFunction, noTestModules)
  ) {
    return null;
  }

  return { name, negated, subject: target.arguments[0] };
}

/** The called name of `name(...)` or `object.name(...)`, else null. */
function calleeName(callee: ESTree.Expression): string | null {
  if (callee.type === "Identifier") return callee.name;

  return callee.type === "MemberExpression" ? memberName(callee) : null;
}

/** The expression an optional chain wraps, else the expression itself. */
function unwrapChain(subject: ESTree.Argument): ESTree.Argument {
  return subject.type === "ChainExpression" ? subject.expression : subject;
}

/** Whether the subject is a boolean computed from a value: a predicate call, a comparison, a `&&`/`||` or a `!`. */
function isBooleanWrapper(subject: ESTree.Argument): boolean {
  const expression = unwrapChain(subject);

  if (expression.type === "BinaryExpression") return booleanOperators.has(expression.operator);

  if (expression.type === "LogicalExpression") return expression.operator !== "??";

  if (expression.type === "UnaryExpression") return expression.operator === "!";

  if (expression.type !== "CallExpression") return false;
  const name = calleeName(expression.callee);

  return name !== null && booleanMethods.has(name);
}

function isBooleanLiteral(argument: ESTree.Argument | undefined): boolean {
  return argument?.type === "Literal" && (argument.value === true || argument.value === false);
}

function isNumberLiteral(argument: ESTree.Argument | undefined, value: number): boolean {
  return argument?.type === "Literal" && argument.value === value;
}

function isIdentifierNamed(
  argument: ESTree.Argument | undefined,
  names: ReadonlySet<string>,
): boolean {
  return argument?.type === "Identifier" && names.has(argument.name);
}

/** Whether the subject reads `.length` or `.size`. */
function isCount(subject: ESTree.Argument | undefined): boolean {
  if (subject === undefined) return false;
  const expression = unwrapChain(subject);

  if (expression.type !== "MemberExpression") return false;
  const name = memberName(expression);

  return name !== null && countProperties.has(name);
}

/** Whether `toBeGreaterThan(0)` or `toBeGreaterThanOrEqual(1)` only checks that a count is not zero. */
function isNonZeroBound(name: string, bound: ESTree.Argument | undefined): boolean {
  if (name === "toBeGreaterThan") return isNumberLiteral(bound, 0);

  return name === "toBeGreaterThanOrEqual" && isNumberLiteral(bound, 1);
}

type MessageId = "booleanWrapped" | "keyOnly" | "anyValue" | "anyError" | "nonEmptyCount";

/** The weakness of one matcher call, else null. */
function matcherWeakness(matcher: Matcher, args: ESTree.Argument[]): MessageId | null {
  const [expected] = args;
  const single = args.length === 1;

  if (single && equalityMatchers.has(matcher.name) && isBooleanLiteral(expected)) {
    return matcher.subject !== undefined && isBooleanWrapper(matcher.subject)
      ? "booleanWrapped"
      : null;
  }

  if (!single || matcher.negated) return null;

  if (matcher.name === "toHaveProperty") return "keyOnly";

  if (errorMatchers.has(matcher.name) && isIdentifierNamed(expected, errorType)) return "anyError";

  return isCount(matcher.subject) && isNonZeroBound(matcher.name, expected)
    ? "nonEmptyCount"
    : null;
}

/** Whether the call is `expect.anything()`, `expect.any(Object)` or `expect.any(Function)`, on a test-module expect. */
function isAnyValue(sourceCode: SourceCode, call: ESTree.CallExpression): boolean {
  if (call.callee.type !== "MemberExpression") return false;
  const name = memberName(call.callee);

  if (name !== "anything" && name !== "any") return false;

  if (!isTestFunction(sourceCode, call.callee.object, expectFunction, noTestModules)) return false;

  return name === "anything" || isIdentifierNamed(call.arguments[0], vagueTypes);
}

/** Require assertions that state the expected value, so a failure shows what the code produced. */
export const requireSpecificAssertionRule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Require specific assertions on expect from bun:test, vitest or @playwright/test: no boolean-wrapped subjects, key-only toHaveProperty, any-value or any-error matchers, or non-empty count checks.",
    },
    messages: {
      booleanWrapped:
        "Assert the value, not a boolean built from it: the failure then shows the value. Use toContain (an array, string, Set or iterator; for a Map, `expect(map.keys()).toContain(key)` or assert `map.get(key)`), toStartWith, toEndWith, toMatch, toHaveProperty, toBeInstanceOf or toBeGreaterThan; for every or some, assert the filtered list.",
      keyOnly: "Add the expected value: `toHaveProperty(key)` passes for any value at that key.",
      anyValue:
        "Assert the value or its schema: `expect.anything()`, `expect.any(Object)` and `expect.any(Function)` accept almost any value. `expect.any(String)` and `expect.any(Number)` stay for generated ids and times.",
      anyError:
        "Assert the specific error class or message: `Error` matches every error. Or narrow it with `narrow(error, Error)` and assert its message.",
      nonEmptyCount:
        "Assert the exact count with `toHaveLength(n)`, or the exact list: a non-empty check passes for any number of items.",
    } satisfies Record<MessageId, string>,
  },
  createOnce(context) {
    return {
      CallExpression(node) {
        if (node.callee.type === "Super" || node.callee.type === "V8IntrinsicExpression") return;

        if (isAnyValue(context.sourceCode, node)) {
          context.report({ node, messageId: "anyValue" });

          return;
        }

        const matcher = matcherOf(context.sourceCode, node);
        const weakness = matcher === null ? null : matcherWeakness(matcher, node.arguments);

        if (weakness !== null) context.report({ node, messageId: weakness });
      },
    };
  },
});
