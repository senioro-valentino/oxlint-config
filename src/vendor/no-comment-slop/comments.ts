// Vendored from eslint-plugin-no-comment-slop; see UPSTREAM.md and LICENSE in this directory.
import type { Comment, LineColumn, Location } from "@oxlint/plugins";

/** Machine-readable instruction comments. Only the TypeScript ones start with `@`. */
const directivePattern = new RegExp(
  [
    /^\s*@ts-(?:ignore|expect-error|nocheck|check)/,
    /^\s*@(?:type|typedef|satisfies|license|preserve|jsx|jsxImportSource|vite-ignore|vue-ignore|__PURE__)\b/,
    /^\s*#__(?:PURE|NO_SIDE_EFFECTS)__/,
    /^\s*(?:eslint|oxlint|biome)-(?:disable|enable)/,
    /^\s*tslint:/,
    /^\s*biome-ignore/,
    /^\s*(?:prettier|deno-lint|deno-fmt)-ignore/,
    /^\s*(?:istanbul|c8|v8|node|jest|vitest)\s+ignore/,
    /^\s*SPDX-License-Identifier/,
    /^\s*\/\s*<(?:reference|amd-module|amd-dependency)\b/,
    /^\s*webpack[A-Z]/,
  ]
    .map((pattern) => `(?:${pattern.source})`)
    .join("|"),
  "i",
);

/** ESLint configuration directives, read only from a block comment; a line comment opening with them is prose. */
const blockDirectivePattern = /^\s*(?:globals?|exported|eslint(?:\s|-env\b|$))/i;

/** `comment.value` starts 2 characters after the comment's start: `//` or the block opener. */
const valueOffset = 2;

/** One physical line of a comment, with its markers and `*` gutter stripped. */
export interface CommentLine {
  text: string;
  blank: boolean;
  line: number;
  column: number;
  endColumn: number;
}

export function isDirective(comment: Comment): boolean {
  return (
    directivePattern.test(comment.value) ||
    (comment.type === "Block" && blockDirectivePattern.test(comment.value))
  );
}

export function isJsdoc(comment: Comment): boolean {
  return comment.type === "Block" && comment.value.startsWith("*");
}

/** Line and block comments; a shebang is not a comment for these rules. */
export function sourceComments(comments: readonly Comment[]): Comment[] {
  return comments.filter((comment) => comment.type === "Line" || comment.type === "Block");
}

/** Offset of the start of the line holding `index`. */
export function lineStart(text: string, index: number): number {
  const newline = text.lastIndexOf("\n", index - 1);

  return newline === -1 ? 0 : newline + 1;
}

/** True when code precedes the comment on its line. */
export function isTrailing(text: string, comment: Comment): boolean {
  return text.slice(lineStart(text, comment.start), comment.start).trim() !== "";
}

/** Consecutive `//` lines at one indentation form one block; block and trailing comments stand alone. */
export function commentBlocks(text: string, comments: readonly Comment[]): Comment[][] {
  const blocks: Comment[][] = [];
  let run: Comment[] | null = null;

  for (const comment of comments) {
    if (comment.type === "Block" || isTrailing(text, comment)) {
      blocks.push([comment]);
      run = null;
      continue;
    }

    const previous = run?.at(-1);

    if (
      run !== null &&
      previous !== undefined &&
      previous.loc.end.line + 1 === comment.loc.start.line &&
      previous.loc.start.column === comment.loc.start.column
    ) {
      run.push(comment);
    } else {
      run = [comment];
      blocks.push(run);
    }
  }

  return blocks;
}

export function blockLoc(block: readonly Comment[]): Location {
  const first = block[0];
  const last = block.at(-1);

  if (first === undefined || last === undefined) throw new Error("a comment block is never empty");

  return { start: first.loc.start, end: last.loc.end };
}

/** Physical lines of a comment; decoration-only lines, such as JSDoc fences, come back blank. */
export function commentLines(comment: Comment): CommentLine[] {
  return comment.value.split("\n").map((raw, index) => {
    const text = raw.replace(/^\s*\*+/, "").trim();
    const first = index === 0;

    return {
      text,
      blank: text === "",
      line: comment.loc.start.line + index,
      column: first ? comment.loc.start.column : 0,
      endColumn: first ? comment.loc.start.column + valueOffset + raw.length : raw.length,
    };
  });
}

/** True when only whitespace and an optional shebang precede `start`. */
export function isFileHeaderAt(text: string, start: number): boolean {
  return /^\s*(?:#![^\n]*\n\s*)?$/.test(text.slice(0, start));
}

/**
 * True when the comment at `firstStart..end` documents the export at `exportStart`; a file header with a gap does
 * not.
 */
export function documentsExportAt(
  text: string,
  firstStart: number,
  end: number,
  exportStart: number,
): boolean {
  if (exportStart < end) return false;
  const between = text.slice(end, exportStart);

  if (between.trim() !== "") return false;
  const newlines = between.split("\n").length - 1;

  if (newlines <= 1) return true;

  return !isFileHeaderAt(text, firstStart);
}

export function lineLoc(line: CommentLine): Location {
  const start: LineColumn = { line: line.line, column: line.column };

  return { start, end: { line: line.line, column: line.endColumn } };
}
