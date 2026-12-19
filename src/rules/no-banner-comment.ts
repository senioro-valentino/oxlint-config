// Vendored from eslint-plugin-no-comment-slop; see src/vendor/no-comment-slop/UPSTREAM.md and LICENSE.
import { defineRule } from "@oxlint/plugins";

import type { Comment, Context, FixFn } from "@oxlint/plugins";

import {
  commentLines,
  isDirective,
  isTrailing,
  lineLoc,
  lineStart,
  sourceComments,
} from "../vendor/no-comment-slop/comments.ts";

import { isOptionObject, isPrimitiveBoolean, isPrimitiveNumber } from "../shared/runtime-checks.ts";

import type { RuleOption } from "../shared/runtime-checks.ts";

/** A type alias, not an interface: `defaultOptions` needs a JSON-assignable type. */
type Settings = {
  flagTitled: boolean;
  minLength: number;
};

/** A banner line: a ruler has no title; a titled banner yields its title for the fix. */
interface Banner {
  ruler: boolean;
  title: string | undefined;
}

const defaultSettings: Settings = { flagTitled: true, minLength: 3 };

/** Three or more of the same ASCII punctuation character, alone on the line. */
const asciiRuler = /^([-=*_~#+/\\.<>|:•])\1{2,}$/;

/** A title fenced by ASCII punctuation, like `--- helpers ---` or `=== SECTION ===`. */
const asciiTitled = /^([-=*_~#+/\\|<>])\1{2,}\s*(.*?)\s*\1{3,}$/;

/** A box-drawing ruler, `─────`, at the configured minimum length. */
const boxRuler = (minLength: number): RegExp =>
  new RegExp(`^([\\u2500-\\u257F])\\1{${minLength - 1},}$`, "u");

/** A heading led by two or more box-drawing characters, closed by the same character or not: `── Title ──`. */
const boxTitled = /^([─-╿])\1+\s+(.+?)(?:\s+\1+)?$/u;

function readSettings(option: RuleOption): Settings {
  if (!isOptionObject(option)) return defaultSettings;

  const flagTitled =
    "flagTitled" in option && isPrimitiveBoolean(option.flagTitled) ? option.flagTitled : true;

  const minLength =
    "minLength" in option && isPrimitiveNumber(option.minLength) ? option.minLength : 3;

  return { flagTitled, minLength };
}

function matchBanner(text: string, settings: Settings): Banner | null {
  const ruler =
    settings.minLength === 3
      ? asciiRuler
      : new RegExp(`^([-=*_~#+/\\\\.<>|•])\\1{${settings.minLength - 1},}$`);

  if (ruler.test(text) || boxRuler(settings.minLength).test(text))
    return { ruler: true, title: undefined };

  if (!settings.flagTitled) return null;
  const titled = asciiTitled.exec(text) ?? boxTitled.exec(text);

  return titled === null ? null : { ruler: false, title: titled[2] };
}

/** The fix for a banner that is a whole `//` line: keep its title, or delete a ruler's line. */
function bannerFix(text: string, comment: Comment, title: string | undefined): FixFn | undefined {
  if (comment.type !== "Line" || isTrailing(text, comment)) return undefined;
  const rest = /^[ \t]*(\r?\n|$)/.exec(text.slice(comment.end));

  if (rest === null) return undefined;

  if (title !== undefined && title !== "") {
    return (fixer) => fixer.replaceTextRange([comment.start, comment.end], `// ${title}`);
  }

  const start = lineStart(text, comment.start);
  const end = comment.end + rest[0].length;

  return (fixer) => fixer.removeRange([start, end]);
}

/** Report each banner line of one comment, with a fix when the banner is a whole `//` line. */
function reportBanners(context: Context, comment: Comment, settings: Settings): void {
  for (const line of commentLines(comment)) {
    if (line.blank) continue;
    const banner = matchBanner(line.text, settings);

    if (banner === null) continue;
    const fix = bannerFix(context.sourceCode.text, comment, banner.title);
    const messageId = banner.ruler ? "ruler" : "titled";
    context.report(
      fix === undefined
        ? { loc: lineLoc(line), messageId }
        : { loc: lineLoc(line), messageId, fix },
    );
  }
}

/** Ban separator and banner comments, ASCII and box-drawing alike. */
export const noBannerCommentRule = defineRule({
  meta: {
    type: "suggestion",
    fixable: "code",
    docs: {
      description:
        "Disallow separator and banner comments made of ASCII punctuation or box-drawing characters.",
    },
    messages: {
      ruler: "No separator comments. Use a blank line, or split the file",
      titled: "No banner comments. Write the heading without the fencing",
    },
    schema: [
      {
        type: "object",
        properties: {
          flagTitled: { type: "boolean" },
          minLength: { type: "integer", minimum: 2 },
        },
        additionalProperties: false,
      },
    ],
    defaultOptions: [defaultSettings],
  },
  createOnce(context) {
    return {
      Program() {
        const settings = readSettings(context.options[0]);

        for (const comment of sourceComments(context.sourceCode.getAllComments())) {
          if (!isDirective(comment)) reportBanners(context, comment, settings);
        }
      },
    };
  },
});
