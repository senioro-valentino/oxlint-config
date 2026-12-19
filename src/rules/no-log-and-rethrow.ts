import { defineRule } from "@oxlint/plugins";

import { isLogCall } from "../shared/log-call.ts";

/** Ban a catch whose whole body is logger calls and a `throw` of the caught error; the log belongs to the catcher. */
export const noLogAndRethrowRule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description: "Disallow a catch that only logs the caught error and rethrows it unchanged.",
    },
    messages: {
      logAndRethrow:
        "This catch only logs and rethrows the same error, so the error is logged twice. Remove the catch and let the error propagate, or wrap it in a new error with a `cause`.",
    },
  },
  createOnce(context) {
    return {
      CatchClause(node) {
        const { param } = node;

        if (param?.type !== "Identifier") return;

        const [first, ...rest] = node.body.body;
        const last = rest.at(-1);

        if (first === undefined || last?.type !== "ThrowStatement") return;

        if (last.argument.type !== "Identifier" || last.argument.name !== param.name) return;

        if ([first, ...rest.slice(0, -1)].every((statement) => isLogCall(statement))) {
          // On the first statement, so a disable comment can sit inside the catch, above the code it excuses.
          context.report({ node: first, messageId: "logAndRethrow" });
        }
      },
    };
  },
});
