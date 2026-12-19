import { defineRule } from "@oxlint/plugins";

import { extraPatternsSchema, readExtraPatterns, refMatches } from "../shared/process-refs.ts";

import type { Comment } from "@oxlint/plugins";

/** Length of the comment's opening delimiter, `//` or `/*`, which `value` omits. */
const commentOpenerLength = 2;

function isSourceComment(comment: Comment): boolean {
  return comment.type === "Line" || comment.type === "Block";
}

/** Ban revision and work-stage references and changelog wording in comments; they rot once the work ships. */
export const noProcessRefsInCommentsRule = defineRule({
  meta: {
    type: "suggestion",
    docs: {
      description:
        "Disallow process references in comments: `rev-N`, `phase N`, changelog wording and the configured `extraPatterns`.",
    },
    messages: {
      processRef:
        "`{{ref}}` is a process reference. State what the code does and why; the history belongs in git and the spec.",
    },
    schema: [
      {
        type: "object",
        properties: {
          extraPatterns: extraPatternsSchema,
        },
        additionalProperties: false,
      },
    ],
    defaultOptions: [{ extraPatterns: [] }],
  },
  createOnce(context) {
    return {
      Program() {
        const { sourceCode } = context;
        const extraPatterns = readExtraPatterns(context.options[0]);

        for (const comment of sourceCode.getAllComments()) {
          if (!isSourceComment(comment)) continue;

          for (const { index, ref } of refMatches(comment.value, extraPatterns)) {
            const start = comment.start + commentOpenerLength + index;
            context.report({
              loc: {
                start: sourceCode.getLocFromIndex(start),
                end: sourceCode.getLocFromIndex(start + ref.length),
              },
              messageId: "processRef",
              data: { ref },
            });
          }
        }
      },
    };
  },
});
