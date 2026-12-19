import { defineRule } from "@oxlint/plugins";

import type { ESTree } from "@oxlint/plugins";

import { isLogCall } from "../shared/log-call.ts";
import { isPrimitiveNumber } from "../shared/runtime-checks.ts";

/** `null`, `undefined`, a boolean, number (signed too) or string literal, a template with no `${}`, `[]` or `{}`. */
function isLiteralDefault(expression: ESTree.Expression): boolean {
  if (expression.type === "Literal") return !("regex" in expression) && !("bigint" in expression);

  if (expression.type === "UnaryExpression") {
    return (
      (expression.operator === "-" || expression.operator === "+") &&
      expression.argument.type === "Literal" &&
      isPrimitiveNumber(expression.argument.value)
    );
  }

  if (expression.type === "TemplateLiteral") return expression.expressions.length === 0;

  if (expression.type === "Identifier") return expression.name === "undefined";

  if (expression.type === "ArrayExpression") return expression.elements.length === 0;

  return expression.type === "ObjectExpression" && expression.properties.length === 0;
}

/** `return;` or `return <literal default>;`. */
function isLiteralReturn(statement: ESTree.Statement): boolean {
  if (statement.type !== "ReturnStatement") return false;

  return statement.argument === null || isLiteralDefault(statement.argument);
}

/** Ban a catch whose whole body only logs and/or returns a literal; the caller cannot tell the failure from a value. */
export const noCatchAndDefaultRule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description: "Disallow a catch that only logs and/or returns a literal default.",
    },
    messages: {
      catchAndDefault:
        "This catch only logs and/or returns a literal, so the caller cannot tell the failure from a value. Rethrow with a `cause` or handle the error; for a real fallback, add a disable comment with ` -- <reason>`.",
    },
  },
  createOnce(context) {
    return {
      CatchClause(node) {
        const [first, ...rest] = node.body.body;

        if (first === undefined) return;

        if (
          [first, ...rest].every((statement) => isLogCall(statement) || isLiteralReturn(statement))
        ) {
          // On the first statement, so a disable comment can sit inside the catch, above the code it excuses.
          context.report({ node: first, messageId: "catchAndDefault" });
        }
      },
    };
  },
});
