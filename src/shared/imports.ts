import type { ESTree, SourceCode } from "@oxlint/plugins";

import { isPrimitiveString } from "./runtime-checks.ts";
import { resolveVariable } from "./scope.ts";

/** The exported name a named import binds, e.g. `vi` for `import { vi as v }`, else null. */
export function importedName(node: ESTree.Node): string | null {
  if (node.type !== "ImportSpecifier") return null;

  return node.imported.type === "Identifier" ? node.imported.name : node.imported.value;
}

/** The accessed property name of `object.name` or `object["name"]`, else null. */
export function memberName(member: ESTree.MemberExpression): string | null {
  const property = member.property;

  if (member.computed) {
    return property.type === "Literal" && isPrimitiveString(property.value) ? property.value : null;
  }

  return property.type === "Identifier" ? property.name : null;
}

/** Whether the expression is a function in `names` imported from the module `source`, under any local name. */
export function isNamedImport(
  sourceCode: SourceCode,
  expression: ESTree.Expression,
  source: string,
  names: ReadonlySet<string>,
): boolean {
  if (expression.type !== "Identifier") return false;
  const variable = resolveVariable(sourceCode, expression);

  if (variable === null) return false;

  return variable.defs.some((definition) => {
    if (definition.type !== "ImportBinding" || definition.parent?.type !== "ImportDeclaration")
      return false;
    const name = importedName(definition.node);

    return definition.parent.source.value === source && name !== null && names.has(name);
  });
}
