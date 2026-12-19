import { importedName, memberName } from "./imports.ts";
import { isOptionObject, isPrimitiveString } from "./runtime-checks.ts";
import { resolveVariable } from "./scope.ts";

import type { ESTree, SourceCode } from "@oxlint/plugins";

import type { RuleOption } from "./runtime-checks.ts";

/** The test frameworks whose `describe`, `it` and `test` exports are test functions. */
const testFrameworkModules: ReadonlySet<string> = new Set([
  "bun:test",
  "vitest",
  "@playwright/test",
]);

const playwrightTest: ReadonlySet<string> = new Set(["test"]);

/** The JSON schema of the `testModules` option: modules besides the test frameworks that re-export a test function. */
export const testModulesSchema = {
  type: "object",
  properties: {
    testModules: { type: "array", items: { type: "string" } },
  },
  additionalProperties: false,
} as const;

/** The `testModules` list of a rule's first option, else empty. */
export function readTestModules(option: RuleOption): ReadonlySet<string> {
  if (!isOptionObject(option)) return new Set();
  const modules = option["testModules"];

  if (!Array.isArray(modules)) return new Set();

  return new Set(modules.filter((module) => isPrimitiveString(module)));
}

function isImportedTestFunction(
  sourceCode: SourceCode,
  expression: ESTree.Expression,
  names: ReadonlySet<string>,
  testModules: ReadonlySet<string>,
): boolean {
  if (expression.type !== "Identifier") return false;
  const variable = resolveVariable(sourceCode, expression);

  if (variable === null) return false;

  return variable.defs.some((definition) => {
    if (definition.type !== "ImportBinding" || definition.parent?.type !== "ImportDeclaration")
      return false;
    const source = definition.parent.source.value;
    const name = importedName(definition.node);

    return (
      (testFrameworkModules.has(source) || testModules.has(source)) &&
      name !== null &&
      names.has(name)
    );
  });
}

/** Playwright's deprecated modes of `test.describe`, which still count as `describe`. */
const playwrightDescribeModes: ReadonlySet<string> = new Set(["serial", "parallel"]);

/** The test function a Playwright member stands for: `test.describe` and its modes, or `test.fail`. */
function playwrightMemberFunction(
  sourceCode: SourceCode,
  expression: ESTree.MemberExpression,
  testModules: ReadonlySet<string>,
): "describe" | "test" | null {
  const name = memberName(expression);

  if (
    name !== null &&
    playwrightDescribeModes.has(name) &&
    expression.object.type === "MemberExpression"
  ) {
    return playwrightMemberFunction(sourceCode, expression.object, testModules) === "describe" &&
      memberName(expression.object) === "describe"
      ? "describe"
      : null;
  }

  if (!isImportedTestFunction(sourceCode, expression.object, playwrightTest, testModules))
    return null;

  if (name === "describe") return "describe";

  if (name === "fail") return "test";

  return null;
}

/**
 * Whether the expression is a function in `names` imported, under any local name, from bun:test, vitest,
 * @playwright/test or one of `testModules`. Playwright's `test.describe`, `test.describe.serial` and
 * `test.describe.parallel` count as `describe`, and `test.fail` counts as `test`.
 */
export function isTestFunction(
  sourceCode: SourceCode,
  expression: ESTree.Expression,
  names: ReadonlySet<string>,
  testModules: ReadonlySet<string>,
): boolean {
  if (expression.type === "MemberExpression") {
    const name = playwrightMemberFunction(sourceCode, expression, testModules);

    return name !== null && names.has(name);
  }

  return isImportedTestFunction(sourceCode, expression, names, testModules);
}
