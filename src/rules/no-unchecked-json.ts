import { defineRule } from "@oxlint/plugins";

import type { ESTree, SourceCode } from "@oxlint/plugins";

import { memberName as accessedName } from "../shared/imports.ts";
import { isOptionObject, isPrimitiveString } from "../shared/runtime-checks.ts";
import { resolveVariable } from "../shared/scope.ts";

import type { RuleOption } from "../shared/runtime-checks.ts";

type FunctionNode = ESTree.ArrowFunctionExpression | ESTree.Function;

/** Calls that validate their argument in every project: schema parses. */
const schemaParseNames: readonly string[] = ["parse", "safeParse", "parseAsync", "safeParseAsync"];

const jsFilePattern = /\.[cm]?js$/;
const jsdocUnknownPattern = /@type\s*\{\s*unknown\s*\}/;

/** The names of the calls that validate their argument: schema parses and the first option's `extraParsers`. */
function readParserNames(option: RuleOption): ReadonlySet<string> {
  const extra = isOptionObject(option) ? option["extraParsers"] : undefined;

  if (!Array.isArray(extra)) return new Set(schemaParseNames);

  return new Set([...schemaParseNames, ...extra.filter((name) => isPrimitiveString(name))]);
}

function isIdentifierNamed(node: ESTree.Node, name: string): boolean {
  return node.type === "Identifier" && node.name === name;
}

/** The name of a member's property, e.g. `json` in `res.json` or `res["json"]`; null otherwise. */
function memberName(node: ESTree.Node): string | null {
  return node.type === "MemberExpression" ? accessedName(node) : null;
}

/** Which unchecked JSON source a call is, or null: `.json()`, `JSON.parse`, `.storage.get` or `deserialize`. */
function jsonSource(call: ESTree.CallExpression): string | null {
  const { callee } = call;

  if (isIdentifierNamed(callee, "deserialize")) return "deserialize()";

  if (callee.type !== "MemberExpression") return null;
  const name = memberName(callee);
  const receiver = callee.object;

  if (name === "json" && call.arguments.length === 0 && !isIdentifierNamed(receiver, "z"))
    return ".json()";

  if (name === "parse" && isIdentifierNamed(receiver, "JSON")) return "JSON.parse()";

  if (name === "get" && memberName(receiver) === "storage") return ".storage.get()";

  if (name === "deserialize" && isIdentifierNamed(receiver, "v8")) return "v8.deserialize()";

  return null;
}

/** Wrappers that pass the value through unchanged: `await`, `?.` chains, parentheses and `!`. */
function isPassThrough(node: ESTree.Node, child: ESTree.Node): boolean {
  if (node.type === "AwaitExpression") return node.argument === child;

  return (
    (node.type === "TSNonNullExpression" ||
      node.type === "ChainExpression" ||
      node.type === "ParenthesizedExpression") &&
    node.expression === child
  );
}

function isUnknownType(type: ESTree.TSType | undefined): boolean {
  return type?.type === "TSUnknownKeyword";
}

/** A function declared to return `unknown` or `Promise<unknown>`. */
function returnsUnknown(fn: FunctionNode): boolean {
  const type = fn.returnType?.typeAnnotation;

  if (type === undefined) return false;

  if (isUnknownType(type)) return true;

  if (type.type !== "TSTypeReference" || !isIdentifierNamed(type.typeName, "Promise")) return false;
  const params = type.typeArguments?.params ?? [];

  return params.length === 1 && isUnknownType(params[0]);
}

function enclosingFunction(node: ESTree.Node): FunctionNode | null {
  let current: ESTree.Node | null = node.parent;

  while (current !== null) {
    if (
      current.type === "ArrowFunctionExpression" ||
      current.type === "FunctionDeclaration" ||
      current.type === "FunctionExpression"
    ) {
      return current;
    }

    current = current.type === "Program" ? null : current.parent;
  }

  return null;
}

/** A JSDoc `@type {unknown}` on the declaration, or on the `export` that wraps it. */
function hasJsdocUnknown(sourceCode: SourceCode, declaration: ESTree.Node): boolean {
  const owner =
    declaration.parent?.type === "ExportNamedDeclaration" ? declaration.parent : declaration;

  const comments = sourceCode.getCommentsBefore(owner);
  const last = comments.at(-1);

  return (
    last !== undefined &&
    last.type === "Block" &&
    last.value.startsWith("*") &&
    jsdocUnknownPattern.test(last.value)
  );
}

/** A declarator whose binding is annotated `unknown`; in JS files, also one with JSDoc `@type {unknown}`. */
function isUnknownBinding(
  sourceCode: SourceCode,
  filename: string,
  declarator: ESTree.VariableDeclarator,
): boolean {
  if (declarator.id.type !== "Identifier") return false;

  if (isUnknownType(declarator.id.typeAnnotation?.typeAnnotation)) return true;

  return jsFilePattern.test(filename) && hasJsdocUnknown(sourceCode, declarator.parent);
}

/** An identifier whose binding is declared `unknown`, found through scope analysis. */
function isUnknownVariable(
  sourceCode: SourceCode,
  filename: string,
  identifier: ESTree.IdentifierReference,
): boolean {
  const variable = resolveVariable(sourceCode, identifier);

  if (variable === null) return false;

  return variable.defs.some(
    (def) =>
      def.node.type === "VariableDeclarator" && isUnknownBinding(sourceCode, filename, def.node),
  );
}

function isCheckingCall(call: ESTree.CallExpression, parserNames: ReadonlySet<string>): boolean {
  const { callee } = call;

  if (callee.type === "Identifier") return callee.name === "expect" || parserNames.has(callee.name);
  const name = memberName(callee);

  return name !== null && parserNames.has(name);
}

/** Whether `parent` takes the value `child` in one of the accepted ways. */
function isAcceptedFlow(
  sourceCode: SourceCode,
  filename: string,
  parserNames: ReadonlySet<string>,
  parent: ESTree.Node,
  child: ESTree.Node,
): boolean {
  if (parent.type === "ExpressionStatement") return true;

  if (parent.type === "CallExpression")
    return parent.callee !== child && isCheckingCall(parent, parserNames);

  if (parent.type === "VariableDeclarator") {
    return parent.init === child && isUnknownBinding(sourceCode, filename, parent);
  }

  if (parent.type === "AssignmentExpression") {
    return (
      parent.operator === "=" &&
      parent.right === child &&
      parent.left.type === "Identifier" &&
      isUnknownVariable(sourceCode, filename, parent.left)
    );
  }

  if (parent.type === "ReturnStatement") {
    const fn = enclosingFunction(parent);

    return fn !== null && returnsUnknown(fn);
  }

  return (
    parent.type === "ArrowFunctionExpression" && parent.body === child && returnsUnknown(parent)
  );
}

/** Ban `any` values from JSON sources flowing anywhere but a parse, `expect(`, an `unknown` binding or a discard. */
export const noUncheckedJsonRule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Disallow unchecked results of `.json()`, `JSON.parse`, `.storage.get` and `deserialize` outside a parse, `expect(`, an `unknown` binding or a discard.",
    },
    messages: {
      unchecked:
        "`{{source}}` returns an unchecked value. Pass it to a schema parse or `expect(`, or bind it as `unknown` and narrow it with a full check.",
      typeArgument:
        "`.json<T>()` asserts the body's type without checking it. Call `.json()` and parse the result with a schema.",
    },
    schema: [
      {
        type: "object",
        properties: {
          extraParsers: { type: "array", items: { type: "string" } },
        },
        additionalProperties: false,
      },
    ],
    defaultOptions: [{ extraParsers: [] }],
  },
  createOnce(context) {
    let parserNames: ReadonlySet<string> = new Set();

    return {
      before() {
        parserNames = readParserNames(context.options[0]);
      },
      CallExpression(node) {
        const source = jsonSource(node);

        if (source === null) return;

        if (source === ".json()" && (node.typeArguments?.params.length ?? 0) > 0) {
          context.report({ node, messageId: "typeArgument" });

          return;
        }

        let child: ESTree.Node = node;
        let parent = node.parent;

        while (parent.type !== "Program" && isPassThrough(parent, child)) {
          child = parent;
          parent = parent.parent;
        }

        if (!isAcceptedFlow(context.sourceCode, context.filename, parserNames, parent, child)) {
          context.report({ node, messageId: "unchecked", data: { source } });
        }
      },
    };
  },
});
