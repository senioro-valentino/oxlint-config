import { readdirSync, readFileSync } from "node:fs";
import { join, matchesGlob } from "node:path";
import { fileURLToPath } from "node:url";

import jest from "eslint-plugin-jest";
import { describe, expect, it } from "vitest";

import type { DummyRule, OxlintConfig, OxlintOverride } from "oxlint";

import packageJson from "../../package.json" with { type: "json" };
import expectedFull from "../../test/consumer/expected-full.json" with { type: "json" };
import { antiSlop, base, bunTest, react, sonarjs, unicornJs, withoutJsPlugins } from "../index.ts";
import plugin from "../plugin.ts";

import { packageName } from "./package-name.ts";

const layers = { base, antiSlop, bunTest, react, sonarjs, unicornJs };

/** The globs of the files that hold test cases, as the README documents them. */
const testCaseGlobs = ["**/*.test.ts", "**/*.test.tsx", "**/*.spec.ts", "**/*.spec.tsx"];

/** The globs of every test file: the test cases, and the helpers in the test folders. */
const testGlobs = [...testCaseGlobs, "**/__tests__/**", "**/tests/**"];

/** The keys `extends` carries from a layer; a layer sets no other. */
const carriedKeys = ["plugins", "jsPlugins", "categories", "rules", "overrides", "options"];

const droppedKeys = ["settings", "env", "globals", "ignorePatterns"];

/** Every rule id a config sets, at its root and in its overrides, once per place it is set. */
function ruleIds(config: OxlintConfig): string[] {
  const ruleMaps = [config.rules, ...(config.overrides ?? []).map((override) => override.rules)];

  return ruleMaps.flatMap((rules) => Object.keys(rules ?? {}));
}

/** The rule ids a config sets under `prefix/`, with the prefix removed. */
function namesUnder(config: OxlintConfig, prefix: string): string[] {
  return ruleIds(config)
    .filter((id) => id.startsWith(`${prefix}/`))
    .map((id) => id.slice(prefix.length + 1));
}

/** The severity of one rule entry, written alone or as the first item of an array. */
function severity(entry: DummyRule | undefined): DummyRule | undefined {
  return Array.isArray(entry) ? entry[0] : entry;
}

describe("package name", () => {
  it("equals the name in package.json", () => {
    expect(packageName).toBe(packageJson.name);
  });
});

describe("layer shape", () => {
  it.each(Object.entries(layers))("%s sets only the keys extends carries", (_name, layer) => {
    expect(Object.keys(layer).filter((key) => !carriedKeys.includes(key))).toStrictEqual([]);
  });

  it.each(Object.entries(layers))(
    "%s sets no settings, env, globals or ignorePatterns",
    (_name, layer) => {
      const parts = [layer, ...(layer.overrides ?? [])];

      expect(
        parts.flatMap((part) => Object.keys(part).filter((key) => droppedKeys.includes(key))),
      ).toStrictEqual([]);
    },
  );

  it.each([
    ["base", base],
    ["react", react],
  ])("%s declares no jsPlugins", (_name, layer) => {
    const parts = [layer, ...(layer.overrides ?? [])];

    expect(parts.filter((part) => "jsPlugins" in part)).toStrictEqual([]);
  });

  it.each(Object.entries(layers))(
    "%s scopes every test override to one of the two test glob lists",
    (_name, layer) => {
      const testOverrides = (layer.overrides ?? []).filter(
        (override) => !override.files.includes("**/src/**"),
      );

      for (const override of testOverrides) {
        expect([testCaseGlobs, testGlobs]).toContainEqual(override.files);
      }
    },
  );

  it("the layers turn off for test helpers only the rules that are wrong for them", () => {
    const relaxed = Object.values(layers)
      .flatMap((layer) => layer.overrides ?? [])
      .filter((override) => override.files.includes("**/tests/**"))
      .flatMap((override) => Object.entries(override.rules ?? {}))
      .filter(([, entry]) => severity(entry) === "off")
      .map(([id]) => id);

    expect(relaxed).toStrictEqual([
      "eslint/no-console",
      "unicorn/consistent-function-scoping",
      "typescript/await-thenable",
    ]);
  });

  it("no two layers set the same rule, apart from no-misused-promises in react", () => {
    const owners = new Map<string, string[]>();

    for (const [name, layer] of Object.entries(layers)) {
      for (const id of new Set(ruleIds(layer))) owners.set(id, [...(owners.get(id) ?? []), name]);
    }

    const shared = [...owners].filter(([, names]) => names.length > 1);

    expect(shared).toStrictEqual([["typescript/no-misused-promises", ["base", "react"]]]);
  });

  it("each layer holds the rule counts of the roster", () => {
    const counts = Object.entries(layers).map(([name, layer]) => [
      name,
      Object.keys(layer.rules ?? {}).length,
      (layer.overrides ?? []).map((override) => Object.keys(override.rules ?? {}).length),
    ]);

    expect(counts).toStrictEqual([
      ["base", 90, [2, 5, 6]],
      ["antiSlop", 28, [3]],
      ["bunTest", 0, [18]],
      ["react", 12, []],
      ["sonarjs", 27, [2, 9]],
      ["unicornJs", 2, [1]],
    ]);
  });

  it("base sets the root options for type-aware linting and unused directives", () => {
    expect(base.options).toStrictEqual({ typeAware: true, reportUnusedDisableDirectives: "error" });
  });

  it("the plugin layers load this package's plugin modules and the two external plugins", () => {
    expect([antiSlop, bunTest, sonarjs, unicornJs].map((layer) => layer.jsPlugins)).toStrictEqual([
      [{ name: "anti-slop", specifier: "@senioro.valentino/oxlint-config/plugin" }],
      [{ name: "jest-bun", specifier: "@senioro.valentino/oxlint-config/jest-bun" }],
      [{ name: "sonarjs", specifier: "eslint-plugin-sonarjs" }],
      [{ name: "unicorn-js", specifier: "eslint-plugin-unicorn" }],
    ]);
  });
});

describe("plugin rule ids", () => {
  const registered = Object.keys(plugin.rules);

  it.each(Object.entries(layers))(
    "every anti-slop id in %s is a registered rule",
    (_name, layer) => {
      expect(
        namesUnder(layer, "anti-slop").filter((name) => !registered.includes(name)),
      ).toStrictEqual([]);
    },
  );

  /** The rules that fit some projects only, so no layer sets them; the README says why. */
  const optInRules = [
    "no-redundant-optional-undefined",
    "no-shape-in-symbol-names",
    "require-zod-namespace-import",
  ];

  it("every registered rule is on at error in antiSlop, or opt-in and set by no layer", () => {
    const entries = [
      antiSlop.rules,
      ...(antiSlop.overrides ?? []).map((override) => override.rules),
    ];

    const off = registered.filter((name) =>
      entries.every((rules) => severity(rules?.[`anti-slop/${name}`]) !== "error"),
    );

    const setByLayers = Object.values(layers).flatMap((layer) => namesUnder(layer, "anti-slop"));

    expect(registered).toHaveLength(34);

    expect(off.toSorted()).toStrictEqual(optInRules);

    expect(setByLayers.filter((name) => optInRules.includes(name))).toStrictEqual([]);
  });

  it.each(Object.entries(layers))(
    "every jest-bun id in %s names an eslint-plugin-jest rule",
    (_name, layer) => {
      expect(namesUnder(layer, "jest-bun").filter((name) => !(name in jest.rules))).toStrictEqual(
        [],
      );
    },
  );
});

describe("consumer fixtures", () => {
  const fixturesDir = fileURLToPath(new URL("../../test/consumer/fixtures", import.meta.url));

  /** The plugins from other packages: an update of one can silence a rule without any warning. */
  const externalPlugins = ["sonarjs", "unicorn-js"];

  it("every rule of an external plugin has a report in expected-full.json", () => {
    const reported = new Set(
      expectedFull.map(({ code }) => code.replace(/^([\w-]+)\((.+)\)$/u, "$1/$2")),
    );

    const silent = Object.values(layers)
      .flatMap((layer) => ruleIds(layer))
      .filter((id) => externalPlugins.some((name) => id.startsWith(`${name}/`)))
      .filter((id) => !reported.has(id));

    expect([...new Set(silent)]).toStrictEqual([]);
  });

  it("every fixture under the test globs imports a test library", () => {
    const testFixtures = readdirSync(fixturesDir, { recursive: true, encoding: "utf8" }).filter(
      (path) => /\.tsx?$/u.test(path) && testGlobs.some((glob) => matchesGlob(path, glob)),
    );

    const withoutImport = testFixtures.filter(
      (path) =>
        !/^import (?!type ).+ from "(?:bun:test|@playwright\/test)";$/mu.test(
          readFileSync(join(fixturesDir, path), "utf8"),
        ),
    );

    expect(testFixtures).toContain("bun-test.test.ts");

    expect(withoutImport).toStrictEqual([]);
  });
});

describe("README rules table", () => {
  const readme = readFileSync(new URL("../../README.md", import.meta.url), "utf8");

  /** The rule named in the first cell of each rules-table row, in README order. */
  const tableRules = [...readme.matchAll(/^\| `anti-slop\/([a-z-]+)` *\|/gmu)].map(
    (match) => match[1],
  );

  it("lists every registered rule once, and no other", () => {
    const byName = (left: string | undefined, right: string | undefined) =>
      (left ?? "").localeCompare(right ?? "");

    expect(tableRules.toSorted(byName)).toStrictEqual(Object.keys(plugin.rules).toSorted(byName));
  });
});

describe("withoutJsPlugins", () => {
  /** A root config with all six layers, plugin rules at the root and in an override, and two bare string entries. */
  const full: OxlintConfig = {
    extends: [base, antiSlop, bunTest, react, sonarjs, unicornJs],
    jsPlugins: ["eslint-plugin-x", "@s/eslint-plugin"],
    options: { typeAware: true, denyWarnings: true },
    rules: {
      "anti-slop/no-object-parameters": "off",
      "jest-bun/no-export": "off",
      "sonarjs/no-small-switch": "off",
      "x/first-rule": "error",
      "@s/second-rule": "error",
      "eslint/eqeqeq": "off",
    },
    overrides: [
      {
        files: ["src/legacy/**"],
        rules: {
          "anti-slop/require-disable-reason": [
            "error",
            {
              allow: [
                {
                  class: "legacy",
                  rules: ["anti-slop/no-catch-and-default"],
                  paths: ["src/legacy/**"],
                },
              ],
            },
          ],
          "jest-bun/no-disabled-tests": "off",
          "sonarjs/cognitive-complexity": "off",
          "eslint/no-console": "off",
        },
      },
      {
        files: ["**/*.stories.tsx"],
        jsPlugins: [{ name: "stories", specifier: "eslint-plugin-storybook" }],
        rules: { "stories/default-exports": "error", "react/no-danger": "off" },
      },
    ],
  };

  const removedNames = ["anti-slop", "jest-bun", "sonarjs", "unicorn-js", "x", "@s", "stories"];

  /** The built-in plugin prefixes the layers use; a rule id under one, or with no prefix, is a built-in rule. */
  const builtInPrefixes = [
    "eslint",
    "typescript",
    "unicorn",
    "oxc",
    "import",
    "promise",
    "react",
    "jsx-a11y",
  ];

  /** The config and every config it extends, at any depth. */
  function configsIn(config: OxlintConfig): OxlintConfig[] {
    return [config, ...(config.extends ?? []).flatMap(configsIn)];
  }

  /** Every part of a config tree that may hold `jsPlugins` or `rules`: each config and each of its overrides. */
  function partsIn(config: OxlintConfig): (OxlintConfig | OxlintOverride)[] {
    const configs = configsIn(config);

    return [...configs, ...configs.flatMap((part) => part.overrides ?? [])];
  }

  function allRuleIds(config: OxlintConfig): string[] {
    return partsIn(config).flatMap((part) => Object.keys(part.rules ?? {}));
  }

  function isBuiltIn(id: string): boolean {
    return !id.includes("/") || builtInPrefixes.some((prefix) => id.startsWith(`${prefix}/`));
  }

  it("leaves no jsPlugins entry at any depth", () => {
    expect(partsIn(withoutJsPlugins(full)).filter((part) => "jsPlugins" in part)).toStrictEqual([]);
  });

  it("leaves no rule id under a removed plugin name", () => {
    const left = allRuleIds(withoutJsPlugins(full)).filter((id) =>
      removedNames.some((name) => id.startsWith(`${name}/`)),
    );

    expect(left).toStrictEqual([]);
  });

  it("keeps every built-in rule id, in every place it was set", () => {
    const before = allRuleIds(full).filter((id) => isBuiltIn(id));

    expect(before).toContain("no-restricted-properties");

    expect(allRuleIds(withoutJsPlugins(full))).toStrictEqual(before);
  });

  it("turns root unused-directive reports off and keeps the other options", () => {
    const result = withoutJsPlugins(full);

    expect(result.options).toStrictEqual({
      typeAware: true,
      denyWarnings: true,
      reportUnusedDisableDirectives: "off",
    });

    expect(result.extends?.[0]?.options).toStrictEqual({
      typeAware: true,
      reportUnusedDisableDirectives: "error",
    });
  });

  it("sets the option on a root config that has no options", () => {
    expect(withoutJsPlugins({ extends: [antiSlop] })).toStrictEqual({
      extends: [{ overrides: [{ files: testGlobs, rules: {} }], rules: {} }],
      options: { reportUnusedDisableDirectives: "off" },
    });
  });

  it("leaves its argument unchanged", () => {
    const copy = structuredClone(full);

    withoutJsPlugins(full);

    expect(full).toStrictEqual(copy);
  });

  it("returns a copy that shares no object with its argument", () => {
    const result = withoutJsPlugins(full);

    result.extends?.[0]?.plugins?.push("vue");

    expect(base.plugins).toStrictEqual([
      "typescript",
      "unicorn",
      "oxc",
      "eslint",
      "node",
      "import",
      "promise",
    ]);
  });
});
