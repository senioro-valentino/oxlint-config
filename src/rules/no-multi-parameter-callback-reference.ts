import { defineRule } from "@oxlint/plugins";

import { arrayMethodTarget } from "../shared/array-method.ts";
import { localFunction, unwrapExpression } from "../shared/local-function.ts";
import { resolveVariable } from "../shared/scope.ts";

import type { ESTree, SourceCode } from "@oxlint/plugins";

import type { FunctionParameter } from "../shared/function-parameters.ts";
import type { FunctionExpression } from "../shared/local-function.ts";

/** The methods where two parameters are enough for a report: a third one added later would take the index. */
const reducers = ["reduce", "reduceRight"];

/** The methods that pass the item, the index and the array. `forEach` is left out: a Map passes the key there. */
const itemMethods = [
  "map",
  "filter",
  "find",
  "findIndex",
  "findLast",
  "findLastIndex",
  "some",
  "every",
  "flatMap",
];

/** The parameters a caller fills; TypeScript's `this` parameter is none of them. */
function callParameters(owner: FunctionExpression): FunctionParameter[] {
  const [first] = owner.params;
  const hasThis = first?.type === "Identifier" && first.name === "this";

  return hasThis ? owner.params.slice(1) : owner.params;
}

/** Whether a call may leave the parameter out: it has a default or a `?`. */
function isOmittable(parameter: FunctionParameter): boolean {
  if (parameter.type === "TSParameterProperty") return false;

  return parameter.type === "AssignmentPattern" || parameter.optional === true;
}

/** Whether `method` would fill a parameter of `owner` that its author may not expect to be filled. */
function takesUnplannedArguments(method: string, owner: FunctionExpression): boolean {
  const parameters = callParameters(owner);

  if (reducers.includes(method))
    return parameters.length > 1 || parameters[0]?.type === "RestElement";

  const passed = parameters.slice(0, 3);

  return passed.some(
    (parameter, index) => parameter.type === "RestElement" || (index > 0 && isOmittable(parameter)),
  );
}

/** Whether the name is assigned again after its initializer, so its function at the call is unknown. */
function isWrittenAgain(sourceCode: SourceCode, name: ESTree.IdentifierReference): boolean {
  const references = resolveVariable(sourceCode, name)?.references ?? [];

  return references.some((reference) => reference.isWrite() && !reference.init);
}

/** Disallow passing a function of this file by name to an array method that fills more parameters than the item. */
export const noMultiParameterCallbackReferenceRule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Disallow passing a function of the same file by name to an array method when the index or the array would fill an optional or rest parameter, and to `reduce` or `reduceRight` when it takes more than one parameter.",
    },
    messages: {
      multiParameterCallback:
        "`.{{method}}()` also passes the index and the array, and `{{name}}` takes more than one argument. Pass an arrow function that names the arguments.",
      multiParameterReducer:
        "`.{{method}}()` passes the accumulator, the item, the index and the array. Pass an arrow function that names the ones `{{name}}` needs, so a parameter added to `{{name}}` later cannot take the index.",
    },
  },
  createOnce(context) {
    return {
      CallExpression(node) {
        const method = arrayMethodTarget(node.callee)?.name;

        if (method === undefined || ![...reducers, ...itemMethods].includes(method)) return;
        const [argument] = node.arguments;

        if (argument === undefined || argument.type === "SpreadElement") return;
        const callback = unwrapExpression(argument);

        if (callback.type !== "Identifier") return;
        const owner = localFunction(context.sourceCode, callback);

        if (owner === null || !takesUnplannedArguments(method, owner)) return;

        if (isWrittenAgain(context.sourceCode, callback)) return;
        context.report({
          node: argument,
          messageId: reducers.includes(method) ? "multiParameterReducer" : "multiParameterCallback",
          data: { method, name: callback.name },
        });
      },
    };
  },
});
