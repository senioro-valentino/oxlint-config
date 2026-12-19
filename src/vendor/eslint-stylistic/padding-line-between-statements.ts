// Vendored from ESLint Stylistic; see UPSTREAM.md and LICENSE in this directory.
import type {
  ESTree,
  Context as RuleContext,
  SourceCode,
  Token as SyntaxToken,
  Comment,
  CreateRule,
  Location,
} from "@oxlint/plugins";

type ASTNode = ESTree.Node;

type Token = SyntaxToken | Comment;

import type { PaddingType, SelectorOption, StatementMatcher } from "./padding-line-options.ts";
import { isPrimitiveString } from "../../shared/runtime-checks.ts";
import {
  isClosingBraceToken,
  isFunction,
  isNotSemicolonToken,
  isParenthesized,
  isSemicolonToken,
  isSingleLine,
  isTokenOnSameLine,
  isTopLevelExpressionStatement,
  LINEBREAKS,
  skipChainExpression,
} from "./padding-line-ast.ts";

const CJS_EXPORT = /^(?:module\s*\.\s*)?exports(?:\s*\.|\s*\[|$)/u;
const CJS_IMPORT = /^require\(/u;

/**
 * Replica of padding-line-between-statements with TypeScript-specific support, because ESLint exposes too
 * little state and has frozen its stylistic rules (https://eslint.org/blog/2020/05/changes-to-rules-policies).
 * Kept close to https://github.com/eslint/eslint/blob/main/lib/rules/padding-line-between-statements.js for patching.
 */

type NodeTest = (node: ASTNode, sourceCode: SourceCode) => boolean;

export interface NodeTestObject {
  test: NodeTest;
}

/**
 * A policy entry may name a caller-defined statement type (registered through
 * `createPaddingLineRule`) anywhere the upstream statement types are accepted.
 */
type PolicyStatementOption<Extra extends string = never> =
  | StatementMatcher
  | Extra
  | [StatementMatcher | Extra, ...(StatementMatcher | Extra)[]];

export type PolicyOptions<Extra extends string = never> = {
  blankLine: PaddingType;
  prev: PolicyStatementOption<Extra>;
  next: PolicyStatementOption<Extra>;
}[];

const LT = `[${Array.from(LINEBREAKS).join("")}]`;

const PADDING_LINE_SEQUENCE = new RegExp(String.raw`^(\s*?${LT})\s*${LT}(\s*;?)$`, "u");

function isSelectorOption(option: PolicyStatementOption<string>): option is SelectorOption {
  return !isPrimitiveString(option) && !Array.isArray(option);
}

/**
 * Creates tester which check if a node starts with specific keyword with the
 * appropriate AST_NODE_TYPES.
 * @param keyword The keyword to test.
 * @returns the created tester.
 * @private
 */
function newKeywordTester(type: string | string[], keyword: string): NodeTestObject {
  return {
    test(node, sourceCode): boolean {
      const isSameKeyword = sourceCode.getFirstToken(node)?.value === keyword;

      const isSameType = Array.isArray(type) ? type.includes(node.type) : type === node.type;

      return isSameKeyword && isSameType;
    },
  };
}

/**
 * Creates tester which check if a node is specific type.
 * @param type The node type to test.
 * @returns the created tester.
 * @private
 */
function newNodeTypeTester(type: string): NodeTestObject {
  return {
    test: (node): boolean => node.type === type,
  };
}

/**
 * Checks the given node is an expression statement of IIFE.
 * @param node The node to check.
 * @returns `true` if the node is an expression statement of IIFE.
 * @private
 */
function isIIFEStatement(node: ASTNode): boolean {
  if (node.type === "ExpressionStatement") {
    let expression = skipChainExpression(node.expression);

    if (expression.type === "UnaryExpression")
      expression = skipChainExpression(expression.argument);

    if (expression.type === "CallExpression") {
      let callee: ASTNode = expression.callee;

      while (callee.type === "SequenceExpression") {
        const lastExpression = callee.expressions.at(-1);

        if (lastExpression === undefined)
          throw new Error("Padding rule invariant: sequence expression is empty");
        callee = lastExpression;
      }

      return isFunction(callee);
    }
  }

  return false;
}

/**
 * Checks the given node is a CommonJS require statement
 * @param node The node to check.
 * @returns `true` if the node is a CommonJS require statement.
 * @private
 */
function isCJSRequire(node: ASTNode): boolean {
  if (node.type === "VariableDeclaration") {
    const declaration = node.declarations[0];

    if (declaration?.init) {
      let call = declaration.init;

      while (call.type === "MemberExpression") call = call.object;

      if (call.type === "CallExpression" && call.callee.type === "Identifier") {
        return call.callee.name === "require";
      }
    }
  }

  return false;
}

/**
 * Checks whether the given node is a block-like statement, i.e. its last token is the closing brace of a block.
 * @param sourceCode The source code to get tokens.
 * @param node The node to check.
 * @returns `true` if the node is a block-like statement.
 */
function isBlockLikeStatement(node: ASTNode, sourceCode: SourceCode): boolean {
  // do-while with a block is a block-like statement.
  if (node.type === "DoWhileStatement" && node.body.type === "BlockStatement") {
    return true;
  }

  /**
   * IIFE is a block-like statement specially from
   * JSCS#disallowPaddingNewLinesAfterBlocks.
   */
  if (isIIFEStatement(node)) return true;

  // Checks the last token is a closing brace of blocks.
  const lastToken = sourceCode.getLastToken(node, isNotSemicolonToken);

  const belongingNode =
    lastToken && isClosingBraceToken(lastToken)
      ? sourceCode.getNodeByRangeIndex(lastToken.range[0])
      : null;

  return (
    belongingNode !== null &&
    (belongingNode.type === "BlockStatement" || belongingNode.type === "SwitchStatement")
  );
}

/**
 * Check whether the given node is a directive or not.
 * @param node The node to check.
 * @param sourceCode The source code object to get tokens.
 * @returns `true` if the node is a directive.
 */
function isDirective(node: ASTNode, sourceCode: SourceCode): boolean {
  return (
    isTopLevelExpressionStatement(node) &&
    node.expression.type === "Literal" &&
    isPrimitiveString(node.expression.value) &&
    !isParenthesized(node.expression, sourceCode)
  );
}

/**
 * Check whether the given node is a part of directive prologue or not.
 * @param node The node to check.
 * @param sourceCode The source code object to get tokens.
 * @returns `true` if the node is a part of directive prologue.
 */
function isDirectivePrologue(node: ASTNode, sourceCode: SourceCode): boolean {
  if (
    isDirective(node, sourceCode) &&
    node.parent &&
    "body" in node.parent &&
    Array.isArray(node.parent.body)
  ) {
    for (const sibling of node.parent.body) {
      if (sibling === node) break;

      if (!isDirective(sibling, sourceCode)) return false;
    }

    return true;
  }

  return false;
}

/**
 * Checks the given node is a CommonJS export statement
 * @param node The node to check.
 * @returns `true` if the node is a CommonJS export statement.
 * @private
 */
function isCJSExport(node: ASTNode): boolean {
  if (node.type === "ExpressionStatement") {
    const expression = node.expression;

    if (expression.type === "AssignmentExpression") {
      let left = expression.left;

      if (left.type === "MemberExpression") {
        while (left.object.type === "MemberExpression") left = left.object;

        return (
          left.object.type === "Identifier" &&
          (left.object.name === "exports" ||
            (left.object.name === "module" &&
              left.property.type === "Identifier" &&
              left.property.name === "exports"))
        );
      }
    }
  }

  return false;
}

/**
 * Check whether the given node is an expression
 * @param node The node to check.
 * @param sourceCode The source code object to get tokens.
 * @returns `true` if the node is an expression
 */
function isExpression(node: ASTNode, sourceCode: SourceCode): boolean {
  return node.type === "ExpressionStatement" && !isDirectivePrologue(node, sourceCode);
}

/**
 * Gets the actual last token, ignoring a semicolon that is semicolon-less style's leading semicolon,
 * as in `foo()` followed by `;[1, 2, 3].forEach(bar)`.
 * @param sourceCode The source code to get tokens.
 * @param node The node to get.
 * @returns The actual last token.
 */
function getActualLastToken(node: ASTNode, sourceCode: SourceCode): Token {
  const semiToken = sourceCode.getLastToken(node);

  if (semiToken === null) throw new Error("Padding rule invariant: statement has no last token");
  const prevToken = sourceCode.getTokenBefore(semiToken);
  const nextToken = sourceCode.getTokenAfter(semiToken);

  const isSemicolonLessStyle =
    prevToken &&
    nextToken &&
    prevToken.range[0] >= node.range[0] &&
    isSemicolonToken(semiToken) &&
    !isTokenOnSameLine(prevToken, semiToken) &&
    isTokenOnSameLine(semiToken, nextToken);

  return isSemicolonLessStyle ? prevToken : semiToken;
}

/**
 * Returns the concatenation of the first 2 captured strings.
 * @param _ Unused. Whole matched string.
 * @param trailingSpaces The trailing spaces of the first line.
 * @param indentSpaces The indentation spaces of the last line.
 * @returns The concatenation of trailingSpaces and indentSpaces.
 */
function replacerToRemovePaddingLines(
  _: string,
  trailingSpaces: string,
  indentSpaces: string,
): string {
  return trailingSpaces + indentSpaces;
}

function getReportLoc(node: ASTNode, sourceCode: SourceCode): Location {
  if (isSingleLine(node)) return node.loc;

  const line = node.loc.start.line;
  const sourceLine = sourceCode.lines[line - 1];

  if (sourceLine === undefined)
    throw new Error("Padding rule invariant: statement source line is missing");

  return {
    start: node.loc.start,
    end: {
      line,
      column: sourceLine.length,
    },
  };
}

/**
 * Check and report statements for `any` configuration.
 * It does nothing.
 *
 * @private
 */
function verifyForAny(): void {
  // Empty
}

/**
 * Reports `never` padding: the autofix removes blank lines between the 2 statements, unless comments sit between them.
 * @param context The rule context to report.
 * @param _ Unused. The previous node to check.
 * @param nextNode The next node to check.
 * @param paddingLines The array of token pairs that blank lines exist between the pair.
 */
function verifyForNever(
  context: RuleContext,
  _: ASTNode,
  nextNode: ASTNode,
  paddingLines: [Token, Token][],
): void {
  if (paddingLines.length === 0) return;

  context.report({
    node: nextNode,
    messageId: "unexpectedBlankLine",
    loc: getReportLoc(nextNode, context.sourceCode),
    fix(fixer) {
      if (paddingLines.length >= 2) return null;

      const paddingPair = paddingLines[0];

      if (paddingPair === undefined)
        throw new Error("Padding rule invariant: reported padding pair is missing");
      const [prevToken, nextToken] = paddingPair;
      const start = prevToken.range[1];
      const end = nextToken.range[0];

      const text = context.sourceCode.text
        .slice(start, end)
        .replace(PADDING_LINE_SEQUENCE, replacerToRemovePaddingLines);

      return fixer.replaceTextRange([start, end], text);
    },
  });
}

/**
 * Reports `always` padding: the autofix inserts a blank line between the 2 statements, after any trailing comments.
 * @param context The rule context to report.
 * @param prevNode The previous node to check.
 * @param nextNode The next node to check.
 * @param paddingLines The array of token pairs that blank lines exist between the pair.
 */
function verifyForAlways(
  context: RuleContext,
  prevNode: ASTNode,
  nextNode: ASTNode,
  paddingLines: [Token, Token][],
): void {
  if (paddingLines.length > 0) return;

  context.report({
    node: nextNode,
    messageId: "expectedBlankLine",
    loc: getReportLoc(nextNode, context.sourceCode),
    fix(fixer) {
      const sourceCode = context.sourceCode;
      let prevToken = getActualLastToken(prevNode, sourceCode);

      const nextToken =
        sourceCode.getFirstTokenBetween(prevToken, nextNode, {
          includeComments: true,

          /**
           * Skips the trailing comments of the previous node, so the blank line goes after the last of them.
           * `foo(); // trailing` followed by `// comment.` and `bar();` gets the blank line before `// comment.`.
           * @param token The token to check.
           * @returns `true` if the token is not a trailing comment.
           */
          filter(token) {
            if (isTokenOnSameLine(prevToken, token)) {
              prevToken = token;

              return false;
            }

            return true;
          },
        }) ?? nextNode;

      const insertText = isTokenOnSameLine(prevToken, nextToken) ? "\n\n" : "\n";

      return fixer.insertTextAfter(prevToken, insertText);
    },
  });
}

/** Types of blank lines (`any`, `never`, `always`), each with a `verify` method that checks and reports statements. */
const PaddingTypes = {
  any: { verify: verifyForAny },
  never: { verify: verifyForNever },
  always: { verify: verifyForAlways },
};

const MaybeMultilineStatementType = {
  "block-like": { test: isBlockLikeStatement },
  expression: { test: isExpression },
  return: newKeywordTester("ReturnStatement", "return"),
  export: newKeywordTester(
    ["ExportAllDeclaration", "ExportDefaultDeclaration", "ExportNamedDeclaration"],
    "export",
  ),
  var: newKeywordTester("VariableDeclaration", "var"),
  let: newKeywordTester("VariableDeclaration", "let"),
  const: newKeywordTester("VariableDeclaration", "const"),
  using: {
    test: (node) =>
      node.type === "VariableDeclaration" && (node.kind === "using" || node.kind === "await using"),
  },
  type: newKeywordTester("TSTypeAliasDeclaration", "type"),
} satisfies Record<string, NodeTestObject>;

/**
 * Types of statements.
 * Those have `test` method to check it matches to the given statement.
 * @private
 */
const StatementTypes: ReadonlyMap<string, NodeTestObject> = new Map(
  Object.entries({
    "*": { test: (): boolean => true },
    exports: { test: isCJSExport },
    require: { test: isCJSRequire },
    directive: { test: isDirectivePrologue },
    iife: { test: isIIFEStatement },

    block: newNodeTypeTester("BlockStatement"),
    empty: newNodeTypeTester("EmptyStatement"),
    function: newNodeTypeTester("FunctionDeclaration"),
    "ts-method": newNodeTypeTester("TSMethodSignature"),

    break: newKeywordTester("BreakStatement", "break"),
    case: newKeywordTester("SwitchCase", "case"),
    class: newKeywordTester("ClassDeclaration", "class"),
    continue: newKeywordTester("ContinueStatement", "continue"),
    debugger: newKeywordTester("DebuggerStatement", "debugger"),
    default: newKeywordTester(["SwitchCase", "ExportDefaultDeclaration"], "default"),
    do: newKeywordTester("DoWhileStatement", "do"),
    for: newKeywordTester(["ForStatement", "ForInStatement", "ForOfStatement"], "for"),
    if: newKeywordTester("IfStatement", "if"),
    import: newKeywordTester("ImportDeclaration", "import"),
    switch: newKeywordTester("SwitchStatement", "switch"),
    throw: newKeywordTester("ThrowStatement", "throw"),
    try: newKeywordTester("TryStatement", "try"),
    while: newKeywordTester(["WhileStatement", "DoWhileStatement"], "while"),
    with: newKeywordTester("WithStatement", "with"),

    "cjs-export": {
      test: (node, sourceCode) =>
        node.type === "ExpressionStatement" &&
        node.expression.type === "AssignmentExpression" &&
        CJS_EXPORT.test(sourceCode.getText(node.expression.left)),
    },
    "cjs-import": {
      test: (node, sourceCode) =>
        node.type === "VariableDeclaration" &&
        node.declarations.length > 0 &&
        node.declarations[0]?.init !== undefined &&
        node.declarations[0].init !== null &&
        CJS_IMPORT.test(sourceCode.getText(node.declarations[0].init)),
    },

    enum: newKeywordTester("TSEnumDeclaration", "enum"),
    interface: newKeywordTester("TSInterfaceDeclaration", "interface"),
    "function-overload": newNodeTypeTester("TSDeclareFunction"),
    ...Object.fromEntries(
      Object.entries(MaybeMultilineStatementType).flatMap(([key, value]) => [
        [key, value],
        [
          `singleline-${key}`,
          {
            ...value,
            test: (node, sourceCode) => value.test(node, sourceCode) && isSingleLine(node),
          },
        ],
        [
          `multiline-${key}`,
          {
            ...value,
            test: (node, sourceCode) => value.test(node, sourceCode) && !isSingleLine(node),
          },
        ],
      ]),
    ),
  } satisfies Record<string, NodeTestObject>),
);

/**
 * Build the vendored padding rule with caller-owned, typed policy options.
 * `statementTypes` registers caller-defined statement types, looked up before
 * the upstream table, for syntax the upstream matchers do not distinguish.
 */
export default function createPaddingLineRule<Extra extends string = never>(
  options: PolicyOptions<NoInfer<Extra>>,
  statementTypes?: Record<Extra, NodeTestObject>,
  skipPair?: (prevNode: ASTNode, nextNode: ASTNode) => boolean,
): CreateRule {
  const customStatementTypes: Partial<Record<string, NodeTestObject>> = statementTypes ?? {};

  return {
    meta: {
      type: "layout",
      docs: {
        description: "Require or disallow padding lines between statements",
      },
      fixable: "whitespace",
      hasSuggestions: false,
      // This is intentionally an array schema as you can pass 0..n config objects
      schema: {
        $defs: {
          paddingType: {
            type: "string",
            enum: Object.keys(PaddingTypes),
          },
          statementType: {
            type: "string",
            enum: [...StatementTypes.keys()],
          },
          selectorOption: {
            type: "object",
            properties: {
              selector: {
                type: "string",
              },
              lineMode: {
                type: "string",
                enum: ["any", "singleline", "multiline"],
              },
            },
            required: ["selector"],
            additionalProperties: false,
          },
          statementMatcher: {
            anyOf: [{ $ref: "#/$defs/statementType" }, { $ref: "#/$defs/selectorOption" }],
          },
          statementOption: {
            anyOf: [
              { $ref: "#/$defs/statementMatcher" },
              {
                type: "array",
                items: { $ref: "#/$defs/statementMatcher" },
                minItems: 1,
                uniqueItems: true,
                additionalItems: false,
              },
            ],
          },
        },
        type: "array",
        additionalItems: false,
        items: {
          type: "object",
          properties: {
            blankLine: { $ref: "#/$defs/paddingType" },
            prev: { $ref: "#/$defs/statementOption" },
            next: { $ref: "#/$defs/statementOption" },
          },
          additionalProperties: false,
          required: ["blankLine", "prev", "next"],
        },
      },
      messages: {
        unexpectedBlankLine: "Unexpected blank line before this statement.",
        expectedBlankLine: "Expected blank line before this statement.",
      },
    },
    create(context) {
      const sourceCode = context.sourceCode;

      const selectorMatchedNodes = new Map<string, Set<ASTNode>>();
      const pendingPairs: { prevNode: ASTNode; nextNode: ASTNode }[] = [];

      function collectSelectorOption(option: PolicyStatementOption<Extra>): void {
        if (Array.isArray(option)) {
          for (const item of option) collectSelectorOption(item);

          return;
        }

        if (!isSelectorOption(option)) return;

        selectorMatchedNodes.set(option.selector, new Set());
      }

      for (const configure of options) {
        collectSelectorOption(configure.prev);
        collectSelectorOption(configure.next);
      }

      type Scope = {
        upper: Scope;
        prevNode: ASTNode | null;
      } | null;

      let scopeInfo: Scope = null;

      /**
       * Processes to enter to new scope.
       * This manages the current previous statement.
       *
       * @private
       */
      function enterScope(): void {
        scopeInfo = {
          upper: scopeInfo,
          prevNode: null,
        };
      }

      /**
       * Processes to exit from the current scope.
       *
       * @private
       */
      function exitScope(): void {
        if (scopeInfo) scopeInfo = scopeInfo.upper;
      }

      /**
       * Checks whether the given node matches the given type.
       * @param node The statement node to check.
       * @param type The statement type to check.
       * @returns `true` if the statement node matched the type.
       * @private
       */
      function match(node: ASTNode, type: PolicyStatementOption<Extra>): boolean {
        let innerStatementNode = node;

        while (innerStatementNode.type === "LabeledStatement")
          innerStatementNode = innerStatementNode.body;

        if (Array.isArray(type)) return type.some(match.bind(null, node));

        if (isSelectorOption(type)) return matchSelector(node, innerStatementNode, type);

        // Caller-defined types see the export wrapper: they match exported
        // syntax and comment ownership themselves.
        const customStatementType = customStatementTypes[type];

        if (customStatementType !== undefined)
          return customStatementType.test(innerStatementNode, sourceCode);

        if (
          (innerStatementNode.type === "ExportNamedDeclaration" ||
            innerStatementNode.type === "ExportDefaultDeclaration") &&
          innerStatementNode.declaration &&
          !["export", "singleline-export", "multiline-export", "default"].includes(type)
        )
          innerStatementNode = innerStatementNode.declaration;

        const statementType = StatementTypes.get(type);

        if (statementType === undefined)
          throw new Error(`Padding rule invariant: unsupported statement type ${type}`);

        return statementType.test(innerStatementNode, sourceCode);
      }

      /**
       * Checks whether the selector matched the statement, labeled or not, in the selector's line mode.
       * @param node The statement node to check.
       * @param innerStatementNode The statement inside any labels.
       * @param type The selector option to check.
       * @returns `true` if the statement matched the selector.
       */
      function matchSelector(
        node: ASTNode,
        innerStatementNode: ASTNode,
        type: SelectorOption,
      ): boolean {
        const matchedNodes = selectorMatchedNodes.get(type.selector);

        if (!matchedNodes?.has(node) && !matchedNodes?.has(innerStatementNode)) return false;

        const lineMode = type.lineMode;

        if (lineMode === "singleline") return isSingleLine(innerStatementNode);
        else if (lineMode === "multiline") return !isSingleLine(innerStatementNode);

        return true;
      }

      /**
       * Finds the last matched configure from options.
       * @param prevNode The previous statement to match.
       * @param nextNode The current statement to match.
       * @returns The tester of the last matched configure.
       * @private
       */
      function getPaddingType(
        prevNode: ASTNode,
        nextNode: ASTNode,
      ): (typeof PaddingTypes)[keyof typeof PaddingTypes] {
        for (let i = options.length - 1; i >= 0; --i) {
          const configure = options[i];

          if (configure === undefined)
            throw new Error("Padding rule invariant: configuration entry is missing");

          if (match(prevNode, configure.prev) && match(nextNode, configure.next)) {
            return PaddingTypes[configure.blankLine];
          }
        }

        return PaddingTypes.any;
      }

      /**
       * Gets padding line sequences between the given 2 statements.
       * Comments are separators of the padding line sequences.
       * @param prevNode The previous statement to count.
       * @param nextNode The current statement to count.
       * @returns The array of token pairs.
       */
      function getPaddingLineSequences(prevNode: ASTNode, nextNode: ASTNode): [Token, Token][] {
        const pairs: [Token, Token][] = [];
        let prevToken: Token = getActualLastToken(prevNode, sourceCode);

        if (nextNode.loc.start.line - prevToken.loc.end.line >= 2) {
          do {
            const token = sourceCode.getTokenAfter(prevToken, {
              includeComments: true,
            });

            if (token === null)
              throw new Error(
                "Padding rule invariant: no token follows a statement before the next one",
              );

            if (token.loc.start.line - prevToken.loc.end.line >= 2) pairs.push([prevToken, token]);

            prevToken = token;
          } while (prevToken.range[0] < nextNode.range[0]);
        }

        return pairs;
      }

      /**
       * Verify padding lines between the given node and the previous node.
       * @param node The node to verify.
       *
       * @private
       */
      function verify(node: ASTNode): void {
        if (
          !node.parent ||
          ![
            "BlockStatement",
            "Program",
            "StaticBlock",
            "SwitchCase",
            "SwitchStatement",
            "TSInterfaceBody",
            "TSModuleBlock",
            "TSTypeLiteral",
          ].includes(node.parent.type)
        ) {
          return;
        }

        if (scopeInfo === null)
          throw new Error("Padding rule invariant: statement is outside every scope");

        // Save this node as the current previous statement.
        const prevNode = scopeInfo.prevNode;

        // Verify.
        if (prevNode) pendingPairs.push({ prevNode, nextNode: node });

        scopeInfo.prevNode = node;
      }

      function verifyPendingPairs(): void {
        for (const { prevNode, nextNode } of pendingPairs) {
          if (skipPair?.(prevNode, nextNode)) continue;

          const type = getPaddingType(prevNode, nextNode);
          const paddingLines = getPaddingLineSequences(prevNode, nextNode);

          type.verify(context, prevNode, nextNode, paddingLines);
        }
      }

      /**
       * Verify padding lines between the given node and the previous node.
       * Then process to enter to new scope.
       * @param node The node to verify.
       *
       * @private
       */
      function verifyThenEnterScope(node: ASTNode): void {
        verify(node);
        enterScope();
      }

      const selectorMatchListeners = Object.fromEntries(
        Array.from(selectorMatchedNodes.keys(), (selector) => [
          selector,
          (node: ASTNode): void => {
            selectorMatchedNodes.get(selector)?.add(node);
          },
        ]),
      );

      return {
        Program: enterScope,
        "Program:exit": () => {
          verifyPendingPairs();
          exitScope();
        },
        BlockStatement: enterScope,
        "BlockStatement:exit": exitScope,
        SwitchStatement: enterScope,
        "SwitchStatement:exit": exitScope,
        SwitchCase: verifyThenEnterScope,
        "SwitchCase:exit": exitScope,
        StaticBlock: enterScope,
        "StaticBlock:exit": exitScope,

        TSInterfaceBody: enterScope,
        "TSInterfaceBody:exit": exitScope,
        TSModuleBlock: enterScope,
        "TSModuleBlock:exit": exitScope,
        TSTypeLiteral: enterScope,
        "TSTypeLiteral:exit": exitScope,
        TSDeclareFunction: verifyThenEnterScope,
        "TSDeclareFunction:exit": exitScope,
        TSMethodSignature: verifyThenEnterScope,
        "TSMethodSignature:exit": exitScope,

        ":statement": verify,
        ...selectorMatchListeners,
      };
    },
  };
}
