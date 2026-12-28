// Vendored from eslint-plugin-no-comment-slop; see src/vendor/no-comment-slop/UPSTREAM.md and LICENSE.
import { defineRule } from "@oxlint/plugins";

import type { Comment, Context, SourceCode } from "@oxlint/plugins";

import {
  blockLoc,
  commentBlocks,
  commentLines,
  documentsExportAt,
  isDirective,
  isFileHeaderAt,
  isJsdoc,
  sourceComments,
} from "../vendor/no-comment-slop/comments.ts";

import type { CommentLine } from "../vendor/no-comment-slop/comments.ts";

import { isOptionObject, isPrimitiveNumber } from "../shared/runtime-checks.ts";

import type { RuleOption } from "../shared/runtime-checks.ts";

/** A type alias, not an interface: `defaultOptions` needs a JSON-assignable type. */
type Limits = {
  max: number;
  headerMax: number;
  jsdocMax: number;
  jsdocProseMax: number;
  exportMax: number;
  maxWidth: number;
};

/** Non-blank line counts of one JSDoc comment; `prose` leaves out the structural tag lines. */
interface JsdocCounts {
  total: number;
  prose: number;
}

const defaultLimits: Limits = {
  max: 3,
  headerMax: 5,
  jsdocMax: 5,
  jsdocProseMax: 3,
  exportMax: 10,
  maxWidth: 120,
};

/** The only tags whose lines may use a non-export JSDoc's budget beyond its prose limit. */
const structuralTag = /^@(?:param|returns|throws|template|typeParam)\b/;
const anyTag = /^@\w/;
const exampleTag = /^@example\b/;
const fenceMarker = "```";

/** A URL cannot be wrapped, so a line holding one is exempt from the width cap. */
const urlScheme = /[a-z][\d+.a-z-]*:\/\//i;
const tabColumns = 4;

function readLimits(option: RuleOption): Limits {
  if (!isOptionObject(option)) return defaultLimits;

  const limit = (key: keyof Limits): number => {
    const value = option[key];

    return isPrimitiveNumber(value) ? value : defaultLimits[key];
  };

  return {
    max: limit("max"),
    headerMax: limit("headerMax"),
    jsdocMax: limit("jsdocMax"),
    jsdocProseMax: limit("jsdocProseMax"),
    exportMax: limit("exportMax"),
    maxWidth: limit("maxWidth"),
  };
}

/** Index of the last fence marker line, or -1; only an opening marker before it has a closing partner. */
function lastFenceIndex(lines: readonly CommentLine[]): number {
  let last = -1;

  for (const [index, line] of lines.entries()) if (line.text.startsWith(fenceMarker)) last = index;

  return last;
}

/**
 * Blank lines never reset the count and fences count; only an `@example` section is exempt.
 * A tag's section runs to the next tag or to a blank line outside a fence, so prose after it counts again.
 */
function jsdocCounts(comment: Comment): JsdocCounts {
  let total = 0;
  let prose = 0;
  let inExample = false;
  let inExampleFence = false;
  let inStructuralTag = false;
  const lines = commentLines(comment);
  const lastFence = lastFenceIndex(lines);

  for (const [index, line] of lines.entries()) {
    if (inExampleFence) {
      inExampleFence = !line.text.startsWith(fenceMarker);
      continue;
    }

    if (line.blank) {
      inExample = false;
      inStructuralTag = false;
      continue;
    }

    if (inExample && index < lastFence && line.text.startsWith(fenceMarker)) {
      inExampleFence = true;
      continue;
    }

    if (anyTag.test(line.text)) {
      inExample = exampleTag.test(line.text);
      inStructuralTag = structuralTag.test(line.text);
    }

    if (inExample) continue;
    total++;

    if (!inStructuralTag) prose++;
  }

  return { total, prose };
}

/** Width of a physical line in Unicode code points, with a tab as 4 columns. */
function lineWidth(line: string): number {
  let width = 0;

  for (const char of line) width += char === "\t" ? tabColumns : 1;

  return width;
}

/**
 * Line numbers inside an `@example` section or a closed fenced block, fence lines included; code samples keep their
 * width. An unclosed fence exempts nothing after it.
 */
function codeExampleLines(block: readonly Comment[]): Set<number> {
  const lines = new Set<number>();
  let inExample = false;
  let inFence = false;
  const blockLines = block.flatMap(commentLines);
  const lastFence = lastFenceIndex(blockLines);

  for (const [index, line] of blockLines.entries()) {
    if (line.text.startsWith(fenceMarker) && (inFence || index < lastFence)) {
      inFence = !inFence;
      lines.add(line.line);
      continue;
    }

    if (inFence) {
      lines.add(line.line);
      continue;
    }

    if (line.blank) {
      inExample = false;
      continue;
    }

    if (anyTag.test(line.text)) inExample = exampleTag.test(line.text);

    if (inExample) lines.add(line.line);
  }

  return lines;
}

/** A physical line of a comment block that is wider than the cap and not exempt. */
interface WideLine {
  line: number;
  column: number;
  endColumn: number;
  width: number;
}

/** Every line the block spans, measured over the whole physical line, code before a trailing comment included. */
function wideLines(
  sourceCode: SourceCode,
  block: readonly Comment[],
  maxWidth: number,
): WideLine[] {
  const exempt = codeExampleLines(block);
  const wide: WideLine[] = [];

  for (const comment of block) {
    for (let line = comment.loc.start.line; line <= comment.loc.end.line; line++) {
      const text = sourceCode.lines[line - 1];

      if (text === undefined || exempt.has(line) || urlScheme.test(text)) continue;
      const width = lineWidth(text);

      if (width <= maxWidth) continue;
      const column = line === comment.loc.start.line ? comment.loc.start.column : 0;
      wide.push({ line, column, endColumn: text.length, width });
    }
  }

  return wide;
}

/** Lines of a `//` run or plain block comment that count; directive comments in a run are left out. */
function plainLineCount(block: readonly Comment[]): number {
  return block
    .filter((comment) => !isDirective(comment))
    .flatMap(commentLines)
    .filter((line) => !line.blank).length;
}

/** Report each line of the block that is too wide, once per line of the file. */
function reportWideLines(
  context: Context,
  block: readonly Comment[],
  maxWidth: number,
  reported: Set<number>,
): void {
  for (const { line, column, endColumn, width } of wideLines(context.sourceCode, block, maxWidth)) {
    if (reported.has(line)) continue;
    reported.add(line);
    context.report({
      loc: { start: { line, column }, end: { line, column: endColumn } },
      messageId: "tooWide",
      data: { width, max: maxWidth },
    });
  }
}

/** Report a block over its line budget; `first` is its first comment, `exportStarts` the file's export offsets. */
function reportLength(
  context: Context,
  block: readonly Comment[],
  first: Comment,
  limits: Limits,
  exportStarts: readonly number[],
): void {
  const text = context.sourceCode.text;
  const header = isFileHeaderAt(text, first.start);

  if (block.length === 1 && isDirective(first)) return;

  if (!isJsdoc(first)) {
    const lines = plainLineCount(block);
    const max = header ? limits.headerMax : limits.max;

    if (lines > max)
      context.report({ loc: blockLoc(block), messageId: "tooLong", data: { lines, max } });

    return;
  }

  const { total, prose } = jsdocCounts(first);

  const documentsExport = exportStarts.some((start) =>
    documentsExportAt(text, first.start, first.end, start),
  );

  const max = documentsExport ? limits.exportMax : limits.jsdocMax;
  const proseMax = header ? limits.headerMax : limits.jsdocProseMax;

  if (total > max) {
    context.report({ loc: first.loc, messageId: "tooLong", data: { lines: total, max } });
  } else if (!documentsExport && prose > proseMax) {
    context.report({
      loc: first.loc,
      messageId: "proseTooLong",
      data: { lines: prose, max: proseMax },
    });
  }
}

/**
 * Limit comment length with one total budget per comment, so blank lines and `//` to JSDoc conversions gain nothing,
 * and cap each comment line's width, so merging lines to fit the budget fails too.
 */
export const maxCommentLinesRule = defineRule({
  meta: {
    type: "suggestion",
    docs: {
      description:
        "Limit how many lines a comment may span, counting every non-blank line of the whole comment, and how wide each comment line may be.",
    },
    messages: {
      tooLong:
        "Comment is {{lines}} lines (max {{max}}). If it needs this much explaining, put it in the docs and leave a link",
      proseTooLong:
        "This JSDoc has {{lines}} lines of prose (max {{max}}). Only @param, @returns, @throws, @template and @typeParam lines may use the rest of its budget",
      tooWide:
        "Comment line is {{width}} columns wide (max {{max}}, a tab counts 4). Wrap it or cut words; never merge lines to fit the line budget",
    },
    schema: [
      {
        type: "object",
        properties: {
          max: { type: "integer", minimum: 1 },
          headerMax: { type: "integer", minimum: 1 },
          jsdocMax: { type: "integer", minimum: 1 },
          jsdocProseMax: { type: "integer", minimum: 1 },
          exportMax: { type: "integer", minimum: 1 },
          maxWidth: { type: "integer", minimum: 1 },
        },
        additionalProperties: false,
      },
    ],
    defaultOptions: [defaultLimits],
  },
  createOnce(context) {
    let exportStarts: number[] = [];

    const collect = (node: { start: number }): void => {
      exportStarts.push(node.start);
    };

    return {
      before() {
        exportStarts = [];
      },
      ExportNamedDeclaration: collect,
      ExportDefaultDeclaration: collect,
      "Program:exit"() {
        const { sourceCode } = context;
        const limits = readLimits(context.options[0]);
        const reportedWide = new Set<number>();

        for (const block of commentBlocks(
          sourceCode.text,
          sourceComments(sourceCode.getAllComments()),
        )) {
          const [first] = block;

          if (first === undefined) continue;
          reportWideLines(context, block, limits.maxWidth, reportedWide);
          reportLength(context, block, first, limits, exportStarts);
        }
      },
    };
  },
});
