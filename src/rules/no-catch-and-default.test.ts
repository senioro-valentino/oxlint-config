import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { afterAll, describe, expect, it } from "vitest";

import { RuleTester } from "../testing/rule-tester.ts";

import { noCatchAndDefaultRule } from "./no-catch-and-default.ts";

const tester = new RuleTester({ languageOptions: { parserOptions: { lang: "ts" } } });

/** `handler` as the catch of a function that calls `load()`. */
function withCatch(handler: string): string {
  return `function read() {\n  try {\n    return load();\n  } ${handler}\n}`;
}

const catchAndDefault = { messageId: "catchAndDefault" };

tester.run("anti-slop/no-catch-and-default", noCatchAndDefaultRule, {
  valid: [
    withCatch('catch (e) { throw new AppError("x", { cause: e }); }'),
    withCatch("catch (e) { return fallbackFrom(e); }"),
    withCatch("catch (e) { metrics.count++; return null; }"),
    withCatch("catch {}"),
    withCatch("catch (e) { logger.warn(e); return [e]; }"),
    withCatch('catch { return { reason: "x" }; }'),
    withCatch("catch { return /x/; }"),
    withCatch("catch { return 1n; }"),
    withCatch("catch { return -1n; }"),
    withCatch("catch (e) { return -e.code; }"),
    withCatch("catch { return !0; }"),
    withCatch('catch { return -"1"; }'),
    withCatch("catch { return [0]; }"),
    withCatch("catch (e) { return e; }"),
    withCatch("catch (e) { return `failed: ${e}`; }"),
    withCatch("catch (e) { log(e); }"),
    withCatch("catch (e) { logger?.warn(e); return [e]; }"),
    withCatch("catch (e) { logger.warn(e); throw e; }"),
  ],
  invalid: [
    { code: withCatch("catch (e) { return null; }"), errors: [catchAndDefault] },
    { code: withCatch('catch (e) { logger.warn("x", e); return []; }'), errors: [catchAndDefault] },
    { code: withCatch("catch (e) { console.error(e); }"), errors: [catchAndDefault] },
    { code: withCatch("catch { return; }"), errors: [catchAndDefault] },
    ...["undefined", "true", "false", "0", "-1", "+1", '"none"', "`none`", "{}"].map((literal) => ({
      code: withCatch(`catch { return ${literal}; }`),
      errors: [catchAndDefault],
    })),
    ...["log", "info", "debug", "trace"].map((method) => ({
      code: withCatch(`catch (e) { this.logger.${method}(e); return false; }`),
      errors: [catchAndDefault],
    })),
    { code: withCatch("catch (e) { logger?.warn(e); }"), errors: [catchAndDefault] },
    { code: withCatch("catch (e) { logger.warn?.(e); return null; }"), errors: [catchAndDefault] },
    // Reported on the catch's first statement; oxlint's RuleTester compares 0-based columns.
    {
      code: "try {\n  run();\n} catch (e) {\n  console.warn(e);\n  return null;\n}",
      errors: [{ ...catchAndDefault, line: 4, column: 2, endLine: 4, endColumn: 18 }],
    },
  ],
});

/** A reasoned disable comment for this rule, indented by `indent` spaces, with its newline. */
function disableLine(indent: number): string {
  const directive = [
    "//",
    "oxlint-disable-next-line",
    "anti-slop/no-catch-and-default",
    "--",
    "KV miss is a cache miss",
  ];

  return `${" ".repeat(indent)}${directive.join(" ")}\n`;
}

/** A function whose try block ends with `beforeCatch`, followed by `handler`. */
function cliFixture(beforeCatch: string, handler: string): string {
  return `export function read(): unknown {\n  try {\n    return JSON.parse("x");\n${beforeCatch}  } ${handler}\n}\n`;
}

const cliFixtures = {
  "plain.ts": cliFixture("", "catch { return null; }"),
  // The comment on the line before a one-line catch.
  "before-catch.ts": cliFixture(disableLine(4), "catch { return null; }"),
  // The comment inside a multi-line catch, above the statement the rule reports.
  "inside-catch.ts": cliFixture(
    "",
    `catch (error) {\n${disableLine(4)}    console.warn(error);\n    return null;\n  }`,
  ),
};

const oxlintTimeoutMs = 60_000;

// RuleTester registers the rule as `rule-to-test/...` and applies no disable comments, so the
// disable cases run through the oxlint CLI with this plugin loaded from source.
const root = mkdtempSync(join(tmpdir(), "no-catch-and-default-"));

afterAll(() => rmSync(root, { recursive: true, force: true }));

describe("anti-slop/no-catch-and-default under the oxlint CLI", () => {
  it("a reasoned disable comment silences the report and counts as used", () => {
    const config = {
      options: { reportUnusedDisableDirectives: "error" },
      jsPlugins: [
        { name: "anti-slop", specifier: fileURLToPath(new URL("../plugin.ts", import.meta.url)) },
      ],
      rules: { "anti-slop/no-catch-and-default": "error" },
    };

    writeFileSync(join(root, ".oxlintrc.json"), JSON.stringify(config));

    for (const [name, code] of Object.entries(cliFixtures)) writeFileSync(join(root, name), code);

    const oxlint = fileURLToPath(new URL("../../node_modules/.bin/oxlint", import.meta.url));

    const run = spawnSync(
      oxlint,
      ["-c", ".oxlintrc.json", "-f", "json", ...Object.keys(cliFixtures)],
      {
        cwd: root,
        encoding: "utf8",
        timeout: oxlintTimeoutMs,
      },
    );

    expect(run.error).toBeUndefined();
    // plain.ts keeps its error, so oxlint exits 1; an unused disable would add a diagnostic of its own.
    expect(run.status).toBe(1);
    // toMatchObject pins the array's length, so plain.ts's diagnostic is the only one.
    expect(JSON.parse(run.stdout)).toMatchObject({
      diagnostics: [{ filename: "plain.ts", code: "anti-slop(no-catch-and-default)" }],
    });
  });
});
