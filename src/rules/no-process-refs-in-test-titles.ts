import { defineRule } from "@oxlint/plugins";

import { isTestFunction, readTestModules, testModulesSchema } from "../shared/bun-test.ts";
import { isNamedImport, memberName } from "../shared/imports.ts";
import { extraPatternsSchema, readExtraPatterns, refMatches } from "../shared/process-refs.ts";
import { isPrimitiveString } from "../shared/runtime-checks.ts";
import { testTitleCallForms, testTitleFunctions } from "../shared/test-title-calls.ts";

import type { ESTree, SourceCode } from "@oxlint/plugins";

const titleFunctions = new Set(testTitleFunctions);
const k6GroupFunctions = new Set(["group"]);
const k6CheckFunctions = new Set(["check"]);

const modifiers = new Set(
  testTitleCallForms.flatMap((form) =>
    form.modifier !== null && !form.curried ? [form.modifier] : [],
  ),
);

const curriedModifiers = new Set(
  testTitleCallForms.flatMap((form) =>
    form.modifier !== null && form.curried ? [form.modifier] : [],
  ),
);

/** The modified function of `<fn>.<modifier>` when the modifier is in `names`, else null. */
function modifiedFunction(
  callee: ESTree.Node,
  names: ReadonlySet<string>,
): ESTree.Expression | null {
  if (callee.type !== "MemberExpression") return null;
  const name = memberName(callee);

  return name !== null && names.has(name) ? callee.object : null;
}

/** The title function a call goes through, in one of the test-title call forms, else null. */
function titleFunction(callee: ESTree.Expression): ESTree.Expression | null {
  if (callee.type === "Identifier") return callee;

  if (callee.type === "MemberExpression" && memberName(callee) === "describe") return callee;

  if (callee.type === "CallExpression") return modifiedFunction(callee.callee, curriedModifiers);

  return modifiedFunction(callee, modifiers);
}

/** Playwright's title-taking modifiers of `test`, kept out of the bun:test call forms: `fixme` and `fail`. */
const playwrightTestModifiers: ReadonlySet<string> = new Set(["fixme", "fail"]);

/** Playwright's title-taking modifiers of `test.describe`: `fixme`, and the deprecated `serial` and `parallel`. */
const playwrightDescribeModifiers: ReadonlySet<string> = new Set(["fixme", "serial", "parallel"]);

const playwrightTitleFunctions: ReadonlySet<string> = new Set(["test"]);

/** Whether a call goes through a Playwright-only title modifier on an imported `test` or `test.describe`. */
function isPlaywrightModifierCall(
  sourceCode: SourceCode,
  callee: ESTree.Expression,
  testModules: ReadonlySet<string>,
): boolean {
  if (callee.type !== "MemberExpression") return false;
  const name = memberName(callee);

  if (name === null) return false;

  if (callee.object.type === "MemberExpression") {
    return (
      playwrightDescribeModifiers.has(name) &&
      memberName(callee.object) === "describe" &&
      isTestFunction(sourceCode, callee.object, titleFunctions, testModules)
    );
  }

  return (
    playwrightTestModifiers.has(name) &&
    isTestFunction(sourceCode, callee.object, playwrightTitleFunctions, testModules)
  );
}

/** The literal text parts of a title: a string, or each text part of a template. */
function titleTexts(title: ESTree.Node): string[] {
  if (title.type === "Literal" && isPrimitiveString(title.value)) return [title.value];

  if (title.type === "TemplateLiteral")
    return title.quasis.map((quasi) => quasi.value.cooked ?? quasi.value.raw);

  return [];
}

/** One name a call gives: the node to report, and the literal text parts to read. */
interface CallName {
  node: ESTree.Node;
  texts: string[];
}

/** A name node with the literal text parts of its string or template. */
function literalName(node: ESTree.Node): CallName {
  return { node, texts: titleTexts(node) };
}

/** The title of a call, when the call goes through a bun:test, vitest, Playwright or configured title function. */
function testTitles(
  sourceCode: SourceCode,
  node: ESTree.CallExpression,
  testModules: ReadonlySet<string>,
): CallName[] {
  const fn = titleFunction(node.callee);

  const isTitleCall =
    (fn !== null && isTestFunction(sourceCode, fn, titleFunctions, testModules)) ||
    isPlaywrightModifierCall(sourceCode, node.callee, testModules);

  if (!isTitleCall) return [];
  const title = node.arguments[0];

  return title === undefined ? [] : [literalName(title)];
}

/** The check names of an entry: a plain key's name, or a quoted or template key's text; none for a spread. */
function checkNames(property: ESTree.ObjectPropertyKind): CallName[] {
  if (property.type !== "Property") return [];

  if (!property.computed && property.key.type === "Identifier")
    return [{ node: property.key, texts: [property.key.name] }];

  return [literalName(property.key)];
}

/** The names of a k6 call: a `group`'s first argument, or each key of a `check`'s second-argument object. */
function k6Names(sourceCode: SourceCode, node: ESTree.CallExpression): CallName[] {
  if (isNamedImport(sourceCode, node.callee, "k6", k6GroupFunctions)) {
    const name = node.arguments[0];

    return name === undefined ? [] : [literalName(name)];
  }

  if (!isNamedImport(sourceCode, node.callee, "k6", k6CheckFunctions)) return [];
  const sets = node.arguments[1];

  return sets?.type === "ObjectExpression" ? sets.properties.flatMap(checkNames) : [];
}

/** Ban process references in test titles and k6 group and check names, where they move once comments are cleaned. */
export const noProcessRefsInTestTitlesRule = defineRule({
  meta: {
    type: "suggestion",
    docs: {
      description:
        "Disallow process references in describe, it and test titles from bun:test, vitest, @playwright/test or a configured module, and in k6 group and check names; a name says the behaviour under test.",
    },
    messages: {
      processRef:
        "`{{ref}}` is a process reference in a test title or k6 name. Name the behaviour under test; the history belongs in git.",
    },
    schema: [
      {
        ...testModulesSchema,
        properties: { ...testModulesSchema.properties, extraPatterns: extraPatternsSchema },
      },
    ],
    defaultOptions: [{ testModules: [], extraPatterns: [] }],
  },
  createOnce(context) {
    let testModules: ReadonlySet<string> = new Set();
    let extraPatterns: readonly RegExp[] = [];

    return {
      before() {
        testModules = readTestModules(context.options[0]);
        extraPatterns = readExtraPatterns(context.options[0]);
      },
      CallExpression(node) {
        if (node.callee.type === "Super" || node.callee.type === "V8IntrinsicExpression") return;

        const names = [
          ...testTitles(context.sourceCode, node, testModules),
          ...k6Names(context.sourceCode, node),
        ];

        for (const name of names) {
          for (const text of name.texts) {
            for (const { ref } of refMatches(text, extraPatterns)) {
              context.report({ node: name.node, messageId: "processRef", data: { ref } });
            }
          }
        }
      },
    };
  },
});
