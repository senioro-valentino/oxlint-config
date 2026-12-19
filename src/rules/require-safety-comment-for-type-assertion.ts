import { defineRule } from "@oxlint/plugins";

import type { ESTree, SourceCode } from "@oxlint/plugins";

import { childNodes } from "../shared/child-nodes.ts";
import { isOptionObject, isPrimitiveString } from "../shared/runtime-checks.ts";

import type { VisitorKeys } from "../shared/child-nodes.ts";
import type { RuleOption } from "../shared/runtime-checks.ts";

type TypeAssertion = ESTree.TSAsExpression | ESTree.TSTypeAssertion;

const DEFAULT_SAFETY_MARKERS = ["SAFETY"] as const;

const commentOwnerKinds = new Set([
  "ExpressionStatement",
  "PropertyDefinition",
  "ReturnStatement",
  "ThrowStatement",
  "VariableDeclaration",
]);

function isConstAssertion(node: TypeAssertion): boolean {
  return (
    node.typeAnnotation.type === "TSTypeReference" &&
    node.typeAnnotation.typeName.type === "Identifier" &&
    node.typeAnnotation.typeName.name === "const"
  );
}

function configuredSafetyMarkers(option: RuleOption): readonly string[] {
  if (!isOptionObject(option) || !("markers" in option)) {
    return DEFAULT_SAFETY_MARKERS;
  }

  const configured = option.markers;

  if (!Array.isArray(configured)) return DEFAULT_SAFETY_MARKERS;

  const markers = configured.flatMap((marker) =>
    isPrimitiveString(marker) && marker.trim().length > 0 ? [marker.trim()] : [],
  );

  return markers.length > 0 ? markers : DEFAULT_SAFETY_MARKERS;
}

function markerPattern(markers: readonly string[]): RegExp {
  const alternation = markers
    .map((marker) => marker.replaceAll(/[.*+?^${}()|[\]\\]/gu, String.raw`\$&`))
    .join("|");

  return new RegExp(String.raw`(?:^|[^\p{L}\p{N}_])(?:${alternation})\s*:\s*\S`, "u");
}

/** Stock justifications that name no invariant; compared lowercased and whitespace-normalised. */
const BOILERPLATE_SAFETY_TEXTS = [
  "local checks establish the asserted contract before this cast",
  "assertion documents a boundary the type checker cannot express",
] as const;

const assertionKinds = new Set(["TSAsExpression", "TSTypeAssertion"]);

/**
 * The justification of the nearest matching marker comment before the assertion: the text after the marker,
 * plus the `//` lines that directly continue it.
 */
function safetyJustificationBefore(
  sourceCode: SourceCode,
  owner: ESTree.Node,
  assertion: TypeAssertion,
  pattern: RegExp,
): string | null {
  const comments = sourceCode
    .getCommentsBefore(owner)
    .filter((comment) => comment.end <= assertion.start);

  let index = comments.length - 1;

  while (index >= 0 && !pattern.test(comments[index]?.value ?? "")) index -= 1;
  const marked = comments[index];

  if (marked === undefined) return null;
  const match = pattern.exec(marked.value);

  if (match === null) return null;
  // The pattern ends on the first non-space character after the marker's colon.
  let justification = marked.value.slice(match.index + match[0].length - 1);
  let previous = marked;

  for (const next of comments.slice(index + 1)) {
    const gap = sourceCode.text.slice(previous.end, next.start);

    if (previous.type !== "Line" || next.type !== "Line" || !/^[ \t]*\r?\n[ \t]*$/u.test(gap))
      break;
    justification += `\n${next.value}`;
    previous = next;
  }

  return justification;
}

function findSafetyJustification(
  sourceCode: SourceCode,
  node: TypeAssertion,
  pattern: RegExp,
): string | null {
  for (let current: ESTree.Node = node; current.type !== "Program"; current = current.parent) {
    const justification = safetyJustificationBefore(sourceCode, current, node, pattern);

    if (justification !== null) return justification;

    if (commentOwnerKinds.has(current.type)) {
      const exportDeclaration = current.parent;

      return exportDeclaration.type === "ExportNamedDeclaration" &&
        exportDeclaration.declaration === current
        ? safetyJustificationBefore(sourceCode, exportDeclaration, node, pattern)
        : null;
    }
  }

  return null;
}

function normalisedText(text: string): string {
  return text
    .replaceAll(/^\s*\*+/gmu, " ")
    .replaceAll(/\s+/gu, " ")
    .trim()
    .toLowerCase();
}

function isBoilerplateSafety(justification: string): boolean {
  const text = normalisedText(justification);

  return BOILERPLATE_SAFETY_TEXTS.some((stock) => text.startsWith(stock));
}

function collectIdentifierNames(
  node: ESTree.Node,
  visitorKeys: VisitorKeys,
  names: Set<string>,
): void {
  if (node.type === "Identifier" || node.type === "PrivateIdentifier") names.add(node.name);

  for (const child of childNodes(node, visitorKeys))
    collectIdentifierNames(child, visitorKeys, names);
}

/**
 * The identifier names in the asserted expression and the type names in the asserted type. A chained cast
 * (`value as unknown as User`) is one assertion: every link takes the names of the whole chain.
 */
function assertionNames(node: TypeAssertion, visitorKeys: VisitorKeys): Set<string> {
  let outermost: ESTree.Node = node;

  while (outermost.parent !== null && assertionKinds.has(outermost.parent.type))
    outermost = outermost.parent;
  const names = new Set<string>();
  collectIdentifierNames(outermost, visitorKeys, names);

  return names;
}

/** Whether the justification contains one of the names as a whole word (case-sensitive). */
function namesAny(justification: string, names: ReadonlySet<string>): boolean {
  return (justification.match(/[\p{L}\p{N}_$]+/gu) ?? []).some((word) => names.has(word));
}

/**
 * Require every non-const type assertion to state the invariant TypeScript cannot express, in a comment that is
 * not a stock string and names the asserted value or type.
 */
export const requireSafetyCommentForTypeAssertionRule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Require a nearby SAFETY comment for every TypeScript type assertion except const assertions. The comment must not start with a stock string and must name an identifier or type from the assertion, when the assertion has one.",
    },
    messages: {
      missingSafetyComment:
        "This type assertion has no `{{marker}}:` justification. State the checked invariant immediately before the assertion or its containing statement.",
      boilerplateSafety:
        "This `{{marker}}:` comment is a stock string. State the invariant that makes this assertion safe.",
      safetyNamesNothing:
        "This `{{marker}}:` comment names nothing from the assertion. Name the asserted value or the target type, and the invariant that holds for it.",
    },
    schema: [
      {
        type: "object",
        properties: {
          markers: {
            type: "array",
            items: { type: "string", minLength: 1 },
            minItems: 1,
            uniqueItems: true,
          },
        },
        additionalProperties: false,
      },
    ],
    defaultOptions: [{ markers: ["SAFETY"] }],
  },
  createOnce(context) {
    const patterns = new Map<string, RegExp>();

    const checkAssertion = (node: TypeAssertion) => {
      if (isConstAssertion(node)) return;
      const markers = configuredSafetyMarkers(context.options[0]);
      const patternKey = markers.join("\u0000");
      const pattern = patterns.get(patternKey) ?? markerPattern(markers);
      patterns.set(patternKey, pattern);
      const data = { marker: markers[0] ?? DEFAULT_SAFETY_MARKERS[0] };
      const justification = findSafetyJustification(context.sourceCode, node, pattern);

      if (justification === null) {
        context.report({ node, messageId: "missingSafetyComment", data });

        return;
      }

      if (isBoilerplateSafety(justification)) {
        context.report({ node, messageId: "boilerplateSafety", data });

        return;
      }

      const names = assertionNames(node, context.sourceCode.visitorKeys);

      // An assertion with no identifier and no named type (`[] as string[]`) leaves nothing to name.
      if (names.size === 0 || namesAny(justification, names)) return;
      context.report({ node, messageId: "safetyNamesNothing", data });
    };

    return {
      TSAsExpression: checkAssertion,
      TSTypeAssertion: checkAssertion,
    };
  },
});
