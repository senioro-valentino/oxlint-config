import { importedName, memberName } from "./imports.ts";
import { resolveVariable } from "./scope.ts";

import type { ESTree, SourceCode } from "@oxlint/plugins";

/** Whether the expression is `mock` imported from `"bun:test"`, under any local name. */
export function isBunTestMock(sourceCode: SourceCode, expression: ESTree.Expression): boolean {
  if (expression.type !== "Identifier") return false;
  const variable = resolveVariable(sourceCode, expression);

  if (variable === null) return false;

  return variable.defs.some(
    (definition) =>
      definition.type === "ImportBinding" &&
      definition.parent?.type === "ImportDeclaration" &&
      definition.parent.source.value === "bun:test" &&
      importedName(definition.node) === "mock",
  );
}

/** Whether the expression is `vi` or `jest`: a global, or an import from vitest, @jest/globals or bun:test. */
export function isTestFrameworkObject(
  sourceCode: SourceCode,
  expression: ESTree.Expression,
): expression is ESTree.IdentifierReference {
  if (expression.type !== "Identifier") return false;

  if (
    (expression.name === "vi" || expression.name === "jest") &&
    sourceCode.isGlobalReference(expression)
  ) {
    return true;
  }

  const variable = resolveVariable(sourceCode, expression);

  if (variable === null || variable.defs.length === 0) {
    return expression.name === "vi" || expression.name === "jest";
  }

  return variable.defs.some((definition) => {
    if (definition.type !== "ImportBinding" || definition.parent?.type !== "ImportDeclaration") {
      return false;
    }

    const source = definition.parent.source.value;
    const name = importedName(definition.node);

    return (
      (source === "vitest" && name === "vi") ||
      (source === "@jest/globals" && name === "jest") ||
      (source === "bun:test" && (name === "vi" || name === "jest"))
    );
  });
}

/** Whether the expression is `spyOn` imported from `"bun:test"`, or `<vi|jest>.spyOn`. */
export function isSpyOn(sourceCode: SourceCode, callee: ESTree.Expression): boolean {
  if (callee.type === "MemberExpression") {
    return memberName(callee) === "spyOn" && isTestFrameworkObject(sourceCode, callee.object);
  }

  if (callee.type !== "Identifier") return false;
  const variable = resolveVariable(sourceCode, callee);

  return (
    variable?.defs.some(
      (definition) =>
        definition.type === "ImportBinding" &&
        definition.parent?.type === "ImportDeclaration" &&
        definition.parent.source.value === "bun:test" &&
        importedName(definition.node) === "spyOn",
    ) ?? false
  );
}
