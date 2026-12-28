import { resolveVariable } from "./scope.ts";

import type { ESTree, SourceCode } from "@oxlint/plugins";

/** Every function form: arrow, declaration, expression and the bodiless TypeScript ones. */
export type FunctionExpression = ESTree.ArrowFunctionExpression | ESTree.Function;

/** Strip parentheses and type-only wrappers from an expression. */
export function unwrapExpression(expression: ESTree.Expression): ESTree.Expression {
  let current = expression;

  while (
    current.type === "ParenthesizedExpression" ||
    current.type === "TSAsExpression" ||
    current.type === "TSSatisfiesExpression" ||
    current.type === "TSTypeAssertion" ||
    current.type === "TSNonNullExpression"
  ) {
    current = current.expression;
  }

  return current;
}

/** Whether a node is one of the function forms. */
export function isFunctionExpression(node: ESTree.Node): node is FunctionExpression {
  return (
    node.type === "ArrowFunctionExpression" ||
    node.type === "FunctionDeclaration" ||
    node.type === "FunctionExpression" ||
    node.type === "TSDeclareFunction" ||
    node.type === "TSEmptyBodyFunctionExpression"
  );
}

/**
 * The function an expression names in this file, or is; null when unknown. A name with several definitions, such as an
 * overloaded function, is unknown. A later write to the name is not checked.
 */
export function localFunction(
  sourceCode: SourceCode,
  expression: ESTree.Expression,
): FunctionExpression | null {
  const unwrapped = unwrapExpression(expression);

  if (isFunctionExpression(unwrapped)) return unwrapped;

  if (unwrapped.type !== "Identifier") return null;
  const variable = resolveVariable(sourceCode, unwrapped);

  if (variable === null || variable.defs.length !== 1) return null;
  const [definition] = variable.defs;

  if (definition === undefined) return null;

  if (definition.type === "FunctionName" && isFunctionExpression(definition.node)) {
    return definition.node;
  }

  if (definition.type !== "Variable" || definition.node.type !== "VariableDeclarator") {
    return null;
  }

  const initializer = definition.node.init;

  if (initializer === null) return null;
  const unwrappedInitializer = unwrapExpression(initializer);

  return isFunctionExpression(unwrappedInitializer) ? unwrappedInitializer : null;
}
