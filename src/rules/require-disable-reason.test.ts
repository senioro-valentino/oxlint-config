import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { afterAll, describe, expect, it } from "vitest";

import { RuleTester } from "../testing/rule-tester.ts";

import { requireDisableReasonRule } from "./require-disable-reason.ts";

const tester = new RuleTester({ languageOptions: { parserOptions: { lang: "ts" } } });

/** The directory oxlint runs from in these cases; allowlist globs match paths relative to it. */
const cwd = fileURLToPath(new URL("../../", import.meta.url));

// Comment openers are joined at runtime so that no tool scanning this file for disable comments
// reads these fixtures as real ones.
const lineOpener = "/".repeat(2);
const blockOpener = ["/", "*"].join("");
const blockCloser = ["*", "/"].join("");
const reason = "the reason names the real consequence";

/** The allowlist classes the cases run with, as a consumer's config declares them. */
const allow = [
  { class: "catch-and-default", rules: ["anti-slop/no-catch-and-default"], paths: ["**"] },
  {
    class: "invalid-test-input",
    rules: ["typescript/no-unsafe-type-assertion", "typescript/no-unnecessary-type-assertion"],
    paths: ["**/*.test.ts"],
  },
  { class: "vendored-code", rules: ["complexity", "max-lines"], paths: ["src/vendor/**"] },
];

const options = [{ minReasonWords: 4, allow }];

/** A `-next-line` directive naming `rules`, with ` -- <text>` when `text` is given, above a statement. */
function nextLine(rules: string, text?: string): string {
  const suffix = text === undefined ? "" : ` -- ${text}`;

  return `${lineOpener} oxlint-disable-next-line ${rules}${suffix}\nconst value = 1;`;
}

/** One case at `path`, relative to `cwd`, with the allowlist classes. */
function at(path: string, code: string) {
  return { code, filename: path, cwd, options };
}

/** One invalid case at `path` expecting the given message IDs, in report order. */
function rejected(path: string, code: string, messageIds: string[]) {
  return { ...at(path, code), errors: messageIds.map((messageId) => ({ messageId })) };
}

/** A file path a class's path glob matches: `**\/` matches no directory, `**` and `*` match a sample name. */
function samplePath(glob: string): string {
  return glob.replaceAll("**/", "").replaceAll("**", "any/file.ts").replaceAll("*", "a");
}

/** Each class, disabling all its rules at a sample of each of its paths. */
const classCases = allow.flatMap((entry) =>
  entry.paths.map((glob) =>
    Object.assign(at(samplePath(glob), nextLine(entry.rules.join(", "), reason)), {
      name: `${entry.class} at ${glob}`,
    }),
  ),
);

/** Each class limited to some paths, disabling its rules in a file of its own that no class path glob names. */
const outsideCases = allow.flatMap((entry) =>
  entry.paths.includes("**")
    ? []
    : [
        Object.assign(
          rejected(
            `src/outside/${entry.class}.ts`,
            nextLine(entry.rules.join(", "), reason),
            entry.rules.map(() => "notAllowed"),
          ),
          { name: `${entry.class} outside its paths` },
        ),
      ],
);

tester.run("anti-slop/require-disable-reason", requireDisableReasonRule, {
  valid: [
    ...classCases,
    {
      ...at("scripts/lib/checks.ts", nextLine("anti-slop/no-catch-and-default", reason)),
      name: "catch-and-default at scripts/lib/checks.ts",
    },
    {
      ...at("src/any/file.ts", nextLine("anti-slop/no-catch-and-default", reason)),
      name: "catch-and-default anywhere",
    },
    {
      ...at("src/a.test.ts", nextLine("typescript/no-unsafe-type-assertion", reason)),
      name: "invalid-test-input in a test file",
    },
    {
      ...at(
        "src/__tests__/a.test.ts",
        nextLine("typescript/no-unnecessary-type-assertion", reason),
      ),
      name: "invalid-test-input in a test file under __tests__",
    },
    {
      code: nextLine("max-lines", reason),
      filename: join(cwd, "packages/app/src/vendor/table.ts"),
      cwd: join(cwd, "packages/app"),
      options,
      name: "a class path matches relative to the directory oxlint runs from",
    },
    {
      ...at("src/a.ts", nextLine("eslint/no-underscore-dangle", reason)),
      options: [
        {
          minReasonWords: 4,
          allow: [{ class: "core", rules: ["no-underscore-dangle"], paths: ["**"] }],
        },
      ],
      name: "a core rule with the eslint/ prefix",
    },
    {
      ...at(
        "src/a.ts",
        `const value = 1; ${lineOpener} oxlint-disable-line anti-slop/no-catch-and-default -- ${reason}`,
      ),
      name: "the -line form",
    },
    {
      ...at(
        "src/a.ts",
        `${lineOpener} eslint-disable-next-line anti-slop/no-catch-and-default -- ${reason}\nconst value = 1;`,
      ),
      name: "the eslint- prefix",
    },
    {
      ...at(
        "src/a.ts",
        `${blockOpener} oxlint-disable-next-line anti-slop/no-catch-and-default -- ${reason} ${blockCloser}\nconst value = 1;`,
      ),
      name: "a block comment",
    },
    {
      ...at("src/a.ts", `${lineOpener} Counts each oxlint-disable comment.\nconst value = 1;`),
      name: "prose",
    },
    {
      ...at("src/a.ts", nextLine("anti-slop/no-catch-and-default", "one two three")),
      options: [{ minReasonWords: 3, allow }],
      name: "a configured minimum of 3 words",
    },
  ],
  invalid: [
    {
      ...rejected("src/a.ts", nextLine("anti-slop/no-catch-and-default"), ["missingReason"]),
      name: "no reason",
    },
    {
      ...rejected("src/a.ts", nextLine("anti-slop/no-catch-and-default", ""), ["missingReason"]),
      name: "an empty reason",
    },
    {
      ...rejected("src/a.ts", nextLine("anti-slop/no-catch-and-default", "one two three"), [
        "shortReason",
      ]),
      name: "a 3-word reason",
    },
    {
      ...rejected("src/a.ts", nextLine("eslint/no-console", reason), ["notAllowed"]),
      name: "a rule not on the allowlist",
    },
    ...outsideCases,
    {
      ...rejected(
        "src/modules/avatar.ts",
        nextLine("typescript/no-unsafe-type-assertion", reason),
        ["notAllowed"],
      ),
      name: "an invalid-test-input rule outside test paths",
    },
    {
      ...rejected(
        "src/__tests__/support/fake.ts",
        nextLine("typescript/no-unnecessary-type-assertion", reason),
        ["notAllowed"],
      ),
      name: "an invalid-test-input rule in a non-test file under __tests__",
    },
    {
      ...rejected("tests/helpers.ts", nextLine("typescript/no-unsafe-type-assertion", reason), [
        "notAllowed",
      ]),
      name: "an invalid-test-input rule in a non-test file under tests",
    },
    {
      ...rejected(
        "src/a.test.ts",
        nextLine("typescript/no-unsafe-type-assertion, eslint/no-console", reason),
        ["notAllowed"],
      ),
      name: "one allowed and one disallowed rule",
    },
    {
      ...rejected(
        "src/a.ts",
        `${blockOpener} oxlint-disable anti-slop/no-catch-and-default -- ${reason} ${blockCloser}\nconst value = 1;`,
        ["rangeForm"],
      ),
      name: "a range disable",
    },
    {
      ...rejected("src/a.ts", `${blockOpener} eslint-disable ${blockCloser}\nconst value = 1;`, [
        "rangeForm",
      ]),
      name: "a file-level disable",
    },
    {
      ...rejected(
        "src/a.ts",
        `${lineOpener} oxlint-enable anti-slop/no-catch-and-default\nconst value = 1;`,
        ["rangeForm"],
      ),
      name: "a range enable",
    },
    {
      ...rejected("src/a.ts", nextLine("anti-slop/require-disable-reason", reason), [
        "selfReference",
      ]),
      name: "a directive naming this rule",
    },
    {
      ...rejected(
        "src/a.ts",
        `${lineOpener} oxlint-disable-next-line -- ${reason}\nconst value = 1;`,
        ["missingRule"],
      ),
      name: "a directive naming no rule",
    },
    {
      code: nextLine("anti-slop/no-catch-and-default", reason),
      filename: "src/a.ts",
      cwd,
      errors: [{ messageId: "notAllowed" }],
      name: "no allowlist configured",
    },
    {
      ...rejected("src/a.ts", nextLine("eslint/no-console", "one two three"), [
        "notAllowed",
        "shortReason",
      ]),
      name: "a disallowed rule and a short reason",
    },
    {
      code: nextLine("max-lines", reason),
      filename: join(cwd, "packages/app/src/vendor/table.ts"),
      cwd,
      options,
      errors: [
        {
          messageId: "notAllowed",
          data: { rule: "max-lines", path: "packages/app/src/vendor/table.ts" },
        },
      ],
      name: "a class path does not match from a directory above the one it names",
    },
  ],
});

/** A scratch root for the cases that read the disk: the `rootMarker` lookups and the oxlint CLI runs. */
const root = mkdtempSync(join(tmpdir(), "require-disable-reason-"));

afterAll(() => rmSync(root, { recursive: true, force: true }));

/** The marker file's name; `root` and `root/packages/nested` each hold one. */
const rootMarker = "lint.base.json";

mkdirSync(join(root, "packages/app"), { recursive: true });

mkdirSync(join(root, "packages/nested"), { recursive: true });

writeFileSync(join(root, rootMarker), "{}");

writeFileSync(join(root, "packages/nested", rootMarker), "{}");

/** Options that let `max-lines` be disabled at `paths`, resolved from the folder that holds `marker`. */
function markedOptions(paths: string[], marker = rootMarker) {
  return [
    {
      minReasonWords: 4,
      rootMarker: marker,
      allow: [{ class: "long", rules: ["max-lines"], paths }],
    },
  ];
}

/** One `max-lines` disable in `filename`, a path under `root`, linted from the directory `from` under `root`. */
function underRoot(filename: string, from: string) {
  return {
    code: nextLine("max-lines", reason),
    filename: join(root, filename),
    cwd: join(root, from),
  };
}

tester.run("anti-slop/require-disable-reason with rootMarker", requireDisableReasonRule, {
  valid: [
    {
      ...underRoot("packages/app/src/table.ts", "packages/app"),
      options: markedOptions(["packages/app/src/table.ts"]),
      name: "a class path matches from the marked folder when oxlint runs below it",
    },
    {
      ...underRoot("packages/app/src/table.ts", "."),
      options: markedOptions(["packages/app/src/table.ts"]),
      name: "the same class path matches when oxlint runs from the marked folder",
    },
    {
      ...underRoot("packages/app/src/table.ts", "packages/app"),
      filename: "src/table.ts",
      options: markedOptions(["packages/app/src/table.ts"]),
      name: "a relative file name resolves from the directory oxlint runs from",
    },
    {
      ...underRoot("packages/nested/src/table.ts", "."),
      options: markedOptions(["src/table.ts"]),
      name: "the nearest marked folder above the file wins",
    },
    {
      ...underRoot("packages/app/src/table.ts", "packages/app"),
      options: markedOptions(["src/table.ts"], "no-such-marker.json"),
      name: "paths stay relative to the directory oxlint runs from when no folder is marked",
    },
  ],
  invalid: [
    {
      ...underRoot("packages/app/src/table.ts", "packages/app"),
      options: markedOptions(["src/table.ts"]),
      errors: [
        {
          messageId: "notAllowed",
          data: { rule: "max-lines", path: "packages/app/src/table.ts" },
        },
      ],
      name: "a class path relative to the directory oxlint runs from does not match",
    },
  ],
});

// RuleTester applies no disable comments, so the runs below check under the oxlint CLI that directive
// comments reach the plugin's getAllComments() at all.

function runOxlint(args: string[], from: string) {
  const oxlint = fileURLToPath(new URL("../../node_modules/.bin/oxlint", import.meta.url));

  return spawnSync(oxlint, args, { cwd: from, encoding: "utf8", timeout: 60_000 });
}

/** Lints `fixtures` with the oxlint CLI in a scratch root that allowlists `eqeqeq` for every path. */
function lintFixtures(fixtures: Record<string, string>) {
  const config = {
    options: { reportUnusedDisableDirectives: "error" },
    jsPlugins: [
      { name: "anti-slop", specifier: fileURLToPath(new URL("../plugin.ts", import.meta.url)) },
    ],
    rules: {
      eqeqeq: "error",
      "anti-slop/require-disable-reason": [
        "error",
        {
          minReasonWords: 4,
          allow: [{ class: "catch-and-default", rules: ["eqeqeq"], paths: ["**"] }],
        },
      ],
    },
  };

  writeFileSync(join(root, ".oxlintrc.json"), JSON.stringify(config));

  for (const [name, code] of Object.entries(fixtures)) writeFileSync(join(root, name), code);

  return runOxlint(["-c", ".oxlintrc.json", "-f", "json", ...Object.keys(fixtures)], root);
}

describe("anti-slop/require-disable-reason under the oxlint CLI", () => {
  it("reports a directive with a short reason and passes a reasoned allowlisted one", () => {
    const run = lintFixtures({
      "reasoned.ts": `export function same(a: number, b: string): boolean {\n  ${lineOpener} oxlint-disable-next-line eqeqeq -- ${reason}\n  return a == Number(b);\n}\n`,
      "short.ts": `export function same(a: number, b: string): boolean {\n  ${lineOpener} oxlint-disable-next-line eqeqeq -- too short here\n  return a == Number(b);\n}\n`,
    });

    expect(run.error).toBeUndefined();
    expect(run.status).toBe(1);
    const output: unknown = JSON.parse(run.stdout);
    expect(output).toMatchObject({
      diagnostics: [{ code: "anti-slop(require-disable-reason)", filename: "short.ts" }],
    });
    expect(output).toHaveProperty("diagnostics.length", 1);
  });

  // oxlint applies directives to plugin reports, so only the next-line form surfaces selfReference.
  it("reports a next-line directive naming this rule as selfReference in the CLI output", () => {
    const run = lintFixtures({
      "next-line.ts": `export function same(a: number, b: string): boolean {\n  ${lineOpener} oxlint-disable-next-line anti-slop/require-disable-reason, eqeqeq -- ${reason}\n  return a == Number(b);\n}\n`,
    });

    expect(run.error).toBeUndefined();
    expect(run.status).toBe(1);
    const output: unknown = JSON.parse(run.stdout);
    expect(output).toHaveProperty(
      "diagnostics",
      expect.arrayContaining([
        expect.objectContaining({
          code: "anti-slop(require-disable-reason)",
          filename: "next-line.ts",
          message: "`anti-slop/require-disable-reason` cannot be disabled.",
        }),
      ]),
    );
  });

  it("resolves one shared config's allow paths from the marked folder in a run below it", () => {
    const app = join(root, "packages/app");
    const disabled = `${nextLine("max-lines", reason)}\nexport default value;\n`;

    const config = {
      jsPlugins: [
        { name: "anti-slop", specifier: fileURLToPath(new URL("../plugin.ts", import.meta.url)) },
      ],
      rules: {
        "anti-slop/require-disable-reason": ["error", ...markedOptions(["packages/app/listed.ts"])],
      },
    };

    writeFileSync(join(root, "shared.json"), JSON.stringify(config));

    for (const name of ["listed.ts", "unlisted.ts"]) writeFileSync(join(app, name), disabled);

    const run = runOxlint(["-c", "../../shared.json", "-f", "json", "."], app);

    expect(run.error).toBeUndefined();
    expect(run.status).toBe(1);
    const output: unknown = JSON.parse(run.stdout);
    expect(output).toMatchObject({
      diagnostics: [{ code: "anti-slop(require-disable-reason)", filename: "unlisted.ts" }],
    });
    expect(output).toHaveProperty("diagnostics.length", 1);
  });
});
