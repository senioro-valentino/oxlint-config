import type { ESTree } from "@oxlint/plugins";

/** Method names that count as logging when called on any object, e.g. `logger.warn` or `console.error`. */
const logMethodNames: ReadonlySet<string> = new Set([
  "log",
  "info",
  "warn",
  "error",
  "debug",
  "trace",
]);

/** `logger.warn(...)` or `logger?.warn(...)` as a whole statement: a call to a member named like a log method. */
export function isLogCall(statement: ESTree.Statement): boolean {
  if (statement.type !== "ExpressionStatement") return false;

  const call =
    statement.expression.type === "ChainExpression"
      ? statement.expression.expression
      : statement.expression;

  if (call.type !== "CallExpression" || call.callee.type !== "MemberExpression") return false;
  const { property } = call.callee;

  return property.type === "Identifier" && logMethodNames.has(property.name);
}
