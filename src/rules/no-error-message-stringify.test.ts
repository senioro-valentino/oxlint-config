import { RuleTester } from "../testing/rule-tester.ts";

import { noErrorMessageStringifyRule } from "./no-error-message-stringify.ts";

const tester = new RuleTester({ languageOptions: { parserOptions: { lang: "tsx" } } });

/** The stringified caught error, `e` unless another name is given. */
function stringified(caught = "e"): string {
  return `${caught} instanceof Error ? ${caught}.message : String(${caught})`;
}

/** `body` as the catch of a function that calls `run()`. */
function inCatch(body: string, caught = "e"): string {
  return `function work() {\n  try {\n    run();\n  } catch (${caught}) {\n    ${body}\n  }\n}`;
}

const stringifiedError = { messageId: "stringifiedError" };

tester.run("anti-slop/no-error-message-stringify", noErrorMessageStringifyRule, {
  valid: [
    // Not a logger call's argument.
    inCatch(`throw new Error(${stringified()});`),
    inCatch(`return ${stringified()};`),
    inCatch(`return <Alert message={${stringified()}} />;`),
    // Another key keeps its string: the logger serializes an Error only under `error`.
    inCatch(
      `logger.error("x", { errorMessage: ${stringified()}, errorStack: e instanceof Error ? e.stack : undefined });`,
    ),
    inCatch('logger.error("x", { error: e });'),
    // The callee's object is not named exactly `logger`.
    inCatch(`out.error("x", { error: ${stringified()} });`),
    inCatch(`console.error(${stringified()});`),
    inCatch(`deps.log(\`failed: \${${stringified()}}\`);`),
    // A different value in one of the three places is not the stringify idiom.
    inCatch('logger.error("x", { error: e instanceof Error ? e.message : String(other) });'),
    inCatch('logger.error("x", { error: e instanceof Error ? e.name : String(e) });'),
    inCatch('logger.error("x", { error: e instanceof TypeError ? e.message : String(e) });'),
    // A const built first is out of the rule's reach.
    inCatch(`const message = ${stringified()};\n    logger.error("x", { error: message });`),
  ],
  invalid: [
    ...[
      `logger.error("x", { module: "m", error: ${stringified()} });`,
      `logger?.warn("x", { error: ${stringified()} });`,
      `logger.error("x", { "error": (${stringified()}) });`,
      `logger.error(${stringified()}, {});`,
      `logger.warn(\`failed: \${${stringified()}}\`, {});`,
    ].map((body) => ({ code: inCatch(body), errors: [stringifiedError] })),
    {
      code: inCatch(`logger.info("x", { error: ${stringified("cause")} });`, "cause"),
      errors: [stringifiedError],
    },
    // Reported on the ternary; oxlint's RuleTester compares 0-based columns.
    {
      code: `logger.error("x", { error: ${stringified()} });`,
      errors: [{ ...stringifiedError, line: 1, column: 27, endLine: 1, endColumn: 69 }],
    },
    {
      code: `logger.warn("x", { error: ${stringified()} });`,
      errors: [
        {
          message:
            "This logger call stringifies a caught error and drops its stack. Log the caught error itself under `error`, so the logger keeps its stack, and keep the message text free of it.",
        },
      ],
    },
  ],
});
