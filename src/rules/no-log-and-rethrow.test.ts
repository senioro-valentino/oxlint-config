import { RuleTester } from "../testing/rule-tester.ts";

import { noLogAndRethrowRule } from "./no-log-and-rethrow.ts";

const tester = new RuleTester({ languageOptions: { parserOptions: { lang: "ts" } } });

/** `handler` as the catch of a function that calls `load()`. */
function withCatch(handler: string): string {
  return `function read() {\n  try {\n    return load();\n  } ${handler}\n}`;
}

const logAndRethrow = { messageId: "logAndRethrow" };

tester.run("anti-slop/no-log-and-rethrow", noLogAndRethrowRule, {
  valid: [
    withCatch('catch (e) { logger.error("x", e); throw new AppError("x", { cause: e }); }'),
    withCatch('catch (e) { logger.error("x", e); throw other; }'),
    withCatch('catch (e) { logger.error("x", e); throw e.cause; }'),
    withCatch('catch (e) { logger.error("x", e); cleanup(); throw e; }'),
    withCatch('catch (e) { logger.error("x", e); if (retry) throw e; }'),
    withCatch('catch (e) { logger.error("x", e); return null; }'),
    withCatch("catch (e) { throw e; }"),
    withCatch('catch { logger.error("x"); throw new Error("y"); }'),
    withCatch('catch { logger.error("x"); }'),
    withCatch("catch (e) { log(e); throw e; }"),
    withCatch("catch ({ message }) { logger.error(message); throw message; }"),
    withCatch("catch (e) { metrics.count++; throw e; }"),
  ],
  invalid: [
    { code: withCatch('catch (e) { logger.error("x", e); throw e; }'), errors: [logAndRethrow] },
    {
      code: withCatch('catch (error) { logger.warn("x"); logger.error("y", error); throw error; }'),
      errors: [logAndRethrow],
    },
    { code: withCatch('catch (e) { logger?.error("x", e); throw e; }'), errors: [logAndRethrow] },
    { code: withCatch("catch (e) { console.error(e); throw e; }"), errors: [logAndRethrow] },
    ...["log", "info", "warn", "debug", "trace"].map((method) => ({
      code: withCatch(`catch (e) { this.logger.${method}(e); throw e; }`),
      errors: [logAndRethrow],
    })),
    // Reported on the catch's first statement; oxlint's RuleTester compares 0-based columns.
    {
      code: "try {\n  run();\n} catch (e) {\n  console.warn(e);\n  throw e;\n}",
      errors: [{ ...logAndRethrow, line: 4, column: 2, endLine: 4, endColumn: 18 }],
    },
  ],
});
