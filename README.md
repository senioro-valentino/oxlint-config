# @senioro.valentino/oxlint-config

Layered [oxlint](https://oxc.rs/docs/guide/usage/linter.html) config presets and the `anti-slop` JS plugin: 34 rules
that reject low-evidence and low-signal code, plus a wrapper that runs eslint-plugin-jest's rules on Bun tests.

## Install

```sh
npm i -D @senioro.valentino/oxlint-config oxlint oxlint-tsgolint
# or
bun add -d @senioro.valentino/oxlint-config oxlint oxlint-tsgolint
```

- `oxlint-tsgolint` is the backend for the type-aware rules in `base`. Without it, those rules do not run.
- Add `eslint-plugin-sonarjs` only when you use the `sonarjs` layer. Read its licence first (see [Licence](#licence)).
- Add `eslint-plugin-unicorn` only when you use the `unicornJs` layer (see
  [The plugin of `unicornJs`](#the-plugin-of-unicornjs)).
- Run `oxlint` with Node 22.18 or later on `PATH`: oxlint needs Node to load an `oxlint.config.ts`. A Bun project
  still needs Node where it runs `oxlint`, CI included.
- Bun's own `bun lint` reads the same config. It needs the file to be named `oxlint.config.ts`: with `-c` and any other
  name it warns that no configuration matches, lints nothing and exits 0.

## Usage

Write a root `oxlint.config.ts` that extends the layers you want:

```ts
import { defineConfig } from "oxlint";
import { base, antiSlop, bunTest, react } from "@senioro.valentino/oxlint-config";

export default defineConfig({
  extends: [base, antiSlop, bunTest, react],
  ignorePatterns: ["dist"],
});
```

- List `base` first. A later layer wins on a rule both set; the only such rule is `typescript/no-misused-promises`,
  which `react` relaxes for JSX.
- `extends` carries `plugins`, `jsPlugins`, `categories`, `rules`, `overrides` and `options`. It does not carry
  `settings`, `env`, `globals` or `ignorePatterns`, so the layers set none of them: put yours in your own config.
- `base` turns on `options.typeAware` and sets `options.reportUnusedDisableDirectives` to `"error"`. They apply when
  `base` is extended from the root config. Turn either off in your root `options`.
- To change or turn off one rule, set it in your root `rules`; your config wins over the layers. For example,
  `"anti-slop/no-object-parameters": "off"`.
- `anti-slop/require-disable-reason` ships with an empty allowlist, so every disable comment is reported until you add
  your own allow classes: `["error", { "minReasonWords": 4, "allow": [{ "class", "rules", "paths" }] }]`. Paths are
  globs relative to the directory oxlint runs from. When one shared config serves runs from several folders, as in a
  monorepo, name a file that sits in the root folder: with `"rootMarker": "shared.oxlintrc.json"`, paths are relative to
  the nearest folder above the linted file that holds that file. If no folder holds it, they stay relative to the
  directory oxlint runs from.
- `anti-slop/no-unchecked-json` accepts schema parses only. If your own helpers validate what they read, name them:
  `["error", { "extraParsers": ["readJson"] }]`. A call to a function or method of that exact name then counts as a
  parse; the rule does not check that the helper validates.

## Layers

The layers use two lists of test globs:

- Test files: `**/*.test.ts`, `**/*.test.tsx`, `**/*.spec.ts`, `**/*.spec.tsx`, `**/__tests__/**` and
  `**/tests/**`. The rules about tests run here, and `base` relaxes the few rules that are wrong for any test code,
  such as `no-console`.
- Test cases: only the first four. Rules that are noisy in test data, such as `unicorn/prefer-structured-clone`, are
  relaxed here and nowhere else, so every other file in your test folders keeps them: helpers, and also test cases with
  another name, such as `__tests__/button.ts` or `tests/button.test.mts`.

Some rules can report code that is right. For example, `JSON.parse(JSON.stringify(value))` may be there to drop what
JSON cannot hold, and `unicorn/prefer-structured-clone` reports it. Turn such a rule off in your root `rules`, or
disable it on that line.

The autofix of `unicorn-js/prefer-includes` can also break a type guard on an `as const` tuple. With
`const NAMES = ["a", "b"] as const` and `value: string`, `oxlint --fix` turns `NAMES.some((name) => name === value)` into
`NAMES.includes(value)`, which TypeScript rejects because `value` may be none of the names. Disable the rule on that
line, or widen the tuple first: `const names: readonly string[] = NAMES`.

`anti-slop/no-multi-parameter-callback-reference` has no type information, so it reports two kinds of right code:

- A reducer that takes only the accumulator and the item, or that reads the index on purpose. `[1, 2].reduce(add, 0)`
  with `function add(a: number, b: number)` works today; the rule reports it because a third parameter added to `add`
  later would take the index. Write `reduce((sum, value) => add(sum, value), 0)`.
- A method of the same name on an object that is no array, such as `option.map(parse)`, `repo.find(lookup)` or
  `stream.map(transform, { concurrency: 2 })`, when the function has an optional or rest parameter. Write
  `option.map((text) => parse(text))`.

If the arrow function does not suit your code, disable the rule on that line or turn it off in your root `rules`.

| Export             | JS plugin    | Contents                                                                                                                                                                                                                                      |
| ------------------ | ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `base`             | none         | Plugins `typescript`, `unicorn`, `oxc`, `eslint`, `node`, `import` and `promise`; `correctness` and `suspicious` at `error`; type-aware linting; 90 built-in rules; `no-console`, test-file and test-case relaxations                         |
| `antiSlop`         | `anti-slop`  | 31 of the 34 plugin rules below, at `error`: 28 on every file and 3 on test files. The other 3 are opt-in                                                                                                                                     |
| `bunTest`          | `jest-bun`   | On test files: 17 eslint-plugin-jest rules that read tests from `bun:test`, and `no-restricted-properties` for global spy restores and Bun-only test forms                                                                                    |
| `react`            | none         | Plugins `react` and `jsx-a11y`, 11 react rules, and `typescript/no-misused-promises` without the void-return checks on attributes, arguments and properties                                                                                   |
| `sonarjs`          | `sonarjs`    | 27 eslint-plugin-sonarjs rules; `no-trivial-assertions` and `no-fixed-wait-in-tests` on test files; nine of the 27 are off in test cases. Needs `eslint-plugin-sonarjs` installed                                                             |
| `unicornJs`        | `unicorn-js` | The eslint-plugin-unicorn rules `prefer-includes` and `prefer-string-raw`, which report more than oxlint's own `unicorn` rules of those names; the second is off in test cases. Needs `eslint-plugin-unicorn` `^81.0.2` installed (see below) |
| `withoutJsPlugins` | removes them | A function: the plugin-free fallback below                                                                                                                                                                                                    |

Two subpaths hold the plugin modules the layers load: `@senioro.valentino/oxlint-config/plugin` (the `anti-slop` rules) and
`@senioro.valentino/oxlint-config/jest-bun` (eslint-plugin-jest's rules with `settings.jest.globalPackage` set to `bun:test`,
because oxlint does not carry `settings` through `extends`). Importing `@senioro.valentino/oxlint-config` itself loads no plugin
code.

### The plugin of `unicornJs`

The layer needs `eslint-plugin-unicorn` 81.0.2 or a later 81.x version, which needs ESLint 10.4 or later:

```sh
npm i -D eslint-plugin-unicorn@^81.0.2 eslint@^10.4
# or
bun add -d eslint-plugin-unicorn@^81.0.2 eslint@^10.4
```

- This package does not list the plugin as a peer dependency, so an older version in a project that does not use the
  layer never blocks the install. It also means that npm does not check the version for you.
- With an older version the layer can miss reports without a warning: with 60.0.0, `prefer-string-raw` reports nothing
  for `` `\\d+${name}` ``.
- Without the plugin, both linters stop with "Failed to load JS plugin: eslint-plugin-unicorn".

## Process references outside the linter

The two `no-process-refs` rules read comments and test titles. A script can check any other text, such as commit
messages or Markdown, for the same references with `@senioro.valentino/oxlint-config/process-refs`. That subpath loads
no plugin code and imports no package.

```ts
import { readFileSync } from "node:fs";

import { createProcessRefMatcher } from "@senioro.valentino/oxlint-config/process-refs";

const findProcessRefs = createProcessRefMatcher({ extraPatterns: ["\\bTICKET-\\d+\\b"] });

for (const { index, ref } of findProcessRefs(readFileSync("CHANGES.md", "utf8"))) {
  console.log(`${index}: ${ref} is a process reference`);
}
```

- `createProcessRefMatcher(options?)` compiles the patterns once and returns a function that takes a text and returns
  its references as `{ index, ref }`, earliest first. Of matches that overlap, it keeps the earliest and longest.
- `extraPatterns` is the same list the rules take: regex sources, compiled with the flags `gu`. Keep one list and pass
  it to both. A source that is not a valid regular expression throws.
- The types `ProcessRef` and `ProcessRefMatcherOptions` are exported too.

## JS plugins are alpha

- `antiSlop`, `bunTest`, `sonarjs` and `unicornJs` run through oxlint's JS plugin API. oxlint calls that API alpha and
  exempts it from semver, so any oxlint release, minor or patch, can break it. Lint may then fail to start, or the
  plugin rules may stop reporting.
- Plugin rules cannot use type information. The type-aware checks in `base` come from oxlint's own backend.
- Under oxlint, `sonarjs/no-trivial-assertions` can report nothing in a whole run, with no warning. It happens when the
  first test file oxlint checks imports no test library: eslint-plugin-sonarjs then takes every later file for one
  without tests. `bun lint` is not affected, nor is a project with `jest` in its `package.json`.
- This package limits the risk in four ways:
  1. `withoutJsPlugins` removes every JS plugin part of your root config, so linting goes on with the built-in and
     type-aware rules.
  2. It states the oxlint version it is tested with (below).
  3. Every oxlint upgrade reruns all rule tests and a consumer test against the packed package before a release.
  4. A break caused by an oxlint release ships as a new major version.

### The fallback: `withoutJsPlugins`

When a JS plugin breaks, wrap your root config:

```ts
import { defineConfig } from "oxlint";
import { base, antiSlop, bunTest, react, withoutJsPlugins } from "@senioro.valentino/oxlint-config";

const config = defineConfig({
  extends: [base, antiSlop, bunTest, react],
  ignorePatterns: ["dist"],
});

export default withoutJsPlugins(config);
```

It returns a copy and never changes its argument. The copy has:

- no `jsPlugins` entry, at the root, in any override or in any extended config at any depth;
- in the same places, no rule whose id starts with `<name>/`, where `<name>` is a removed entry's `name` or, for a bare
  string entry, the name oxlint derives from its package name (`eslint-plugin-x` is `x`, `@s/eslint-plugin-x` is
  `@s/x`, `@s/eslint-plugin` is `@s`; the same for `oxlint-plugin`);
- root `options.reportUnusedDisableDirectives` set to `"off"`, so a disable comment for a removed rule does not fail
  the run. The other options are kept.

Built-in and type-aware rules keep running, including built-in rules set inside a plugin layer, and no plugin JS is
loaded. What it cannot do:

- Run any plugin rule.
- Remove the rules of a bare string entry whose plugin names itself differently from its package, or of a path entry.
  oxlint then stops with "Plugin '…' not found": write that entry as `{ name, specifier }`.
- Report unused disable directives for built-in rules while it is on.
- Override the CLI. `--report-unused-disable-directives` with `--deny-warnings` still fails on plugin disable
  comments; drop that flag while you use the fallback.
- Cover nested config files. See below.

### Nested configs

Every directory with a config that extends `antiSlop`, `bunTest`, `sonarjs` or `unicornJs` must be able to resolve this
package. Only the root config's `options` apply; a nested config that sets its own `options` fails to load.

On the fallback, wrapping the root does not stop a nested config from loading a plugin. Wrap each nested config that
extends a plugin layer too, in two steps: call `withoutJsPlugins`, then remove `options` from the result.

```ts
import { defineConfig } from "oxlint";
import { antiSlop, withoutJsPlugins } from "@senioro.valentino/oxlint-config";

const { options: _rootOnly, ...nested } = withoutJsPlugins({ extends: [antiSlop] });

export default defineConfig(nested);
```

## Rules

The `antiSlop` layer sets every rule at `error`, except the three whose scope is `opt-in`. The options column names each
option with its default; the layer sets only the values it lists.

The opt-in rules fit some projects only. Turn one on in your root `rules`, for example
`"anti-slop/no-redundant-optional-undefined": "error"`:

- `anti-slop/no-redundant-optional-undefined`: leave it off if you set TypeScript's `exactOptionalPropertyTypes`, or
  publish types for users who may set it. Under that flag `label?: string | undefined` accepts an explicit `undefined`
  and `label?: string` does not, so the `undefined` is not redundant.
- `anti-slop/no-shape-in-symbol-names`: "shape" is a domain word in graphics, geometry and machine-learning code.
- `anti-slop/require-zod-namespace-import`: it only makes a bundle smaller, which matters little to code that is not
  bundled for a browser or an edge runtime.

| Rule                                                  | Purpose                                                                                                                                                                                                               | Options                                                                                                                              | Scope      |
| ----------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ | ---------- |
| `anti-slop/max-comment-lines`                         | Limits how many non-blank lines a comment may span and how wide each line may be                                                                                                                                      | `max` 3, `headerMax` 5, `jsdocMax` 5, `jsdocProseMax` 3, `exportMax` 10, `maxWidth` 120; the layer sets `maxWidth` 120               | all files  |
| `anti-slop/no-array-filter-map`                       | Disallows adjacent `filter`/`map` passes; use one transformation or lazy iterator helpers                                                                                                                             | none                                                                                                                                 | all files  |
| `anti-slop/no-banner-comment`                         | Disallows separator and banner comments made of ASCII punctuation or box-drawing characters                                                                                                                           | `flagTitled` true, `minLength` 3                                                                                                     | all files  |
| `anti-slop/no-catch-and-default`                      | Disallows a catch that only logs and/or returns a literal default                                                                                                                                                     | none                                                                                                                                 | all files  |
| `anti-slop/no-chained-type-assertions`                | Disallows chained `as` and angle-bracket assertions, parenthesized chains included                                                                                                                                    | none                                                                                                                                 | all files  |
| `anti-slop/no-conditional-empty-object-spread`        | Disallows spreading a conditional empty object to omit fields                                                                                                                                                         | none                                                                                                                                 | all files  |
| `anti-slop/no-error-message-stringify`                | Disallows stringifying a caught error inside the arguments of a logger call; log the error itself                                                                                                                     | none                                                                                                                                 | all files  |
| `anti-slop/no-focused-tests`                          | Disallows `.only` on `describe`, `it` and `test` from bun:test, vitest, @playwright/test or a configured module                                                                                                       | `testModules` []                                                                                                                     | all files  |
| `anti-slop/no-known-value-widening`                   | Disallows known values flowing into explicitly broad or anonymous target types that discard evidence                                                                                                                  | none                                                                                                                                 | all files  |
| `anti-slop/no-log-and-rethrow`                        | Disallows a catch that only logs the caught error and rethrows it unchanged                                                                                                                                           | none                                                                                                                                 | all files  |
| `anti-slop/no-module-mocking`                         | Disallows module mocking, prototype spies and prototype reassignment in Vitest, Jest and bun:test                                                                                                                     | none                                                                                                                                 | all files  |
| `anti-slop/no-multi-parameter-callback-reference`     | Disallows passing a function of the same file by name to an array method when the index or the array would fill an optional or rest parameter, and to `reduce` or `reduceRight` when it takes more than one parameter | none                                                                                                                                 | all files  |
| `anti-slop/no-object-parameters`                      | Disallows object function parameters; inputs use an owner-provided type, parsed at their boundary                                                                                                                     | none                                                                                                                                 | all files  |
| `anti-slop/no-process-refs-in-comments`               | Disallows process references in comments: `rev-N`, a stage word with a number, changelog wording, and your own patterns                                                                                               | `extraPatterns` [] (regex sources, flags `gu`)                                                                                       | all files  |
| `anti-slop/no-process-refs-in-test-titles`            | Disallows the same process references in test titles and in k6 group and check names                                                                                                                                  | `testModules` [], `extraPatterns` []                                                                                                 | all files  |
| `anti-slop/no-reduce-accumulator-copy`                | Disallows copying a growing reducer accumulator with `Object.assign`, `Array.from` or array copy methods                                                                                                              | `requireArrayReceiver` false                                                                                                         | all files  |
| `anti-slop/no-redundant-optional-undefined`           | Disallows `undefined` in the union type of an optional property, which `?` already allows; reads the syntax only, so a type alias passes                                                                              | none                                                                                                                                 | opt-in     |
| `anti-slop/no-reflect-apply`                          | Disallows `Reflect.apply`; call typed functions directly                                                                                                                                                              | none                                                                                                                                 | all files  |
| `anti-slop/no-reflect-get`                            | Disallows `Reflect.get`; use typed property access or parse dynamic input                                                                                                                                             | none                                                                                                                                 | all files  |
| `anti-slop/no-runtime-typeof`                         | Disallows runtime `typeof` checks; decode external values at their I/O boundary                                                                                                                                       | `allowInTypeGuards` false                                                                                                            | all files  |
| `anti-slop/no-shape-in-symbol-names`                  | Disallows "shape", in any letter case, in the symbol names a file declares or uses; member reads, object keys and the imported side of a renamed import pass                                                          | none                                                                                                                                 | opt-in     |
| `anti-slop/no-unchecked-json`                         | Disallows unchecked results of `.json()`, `JSON.parse`, `.storage.get` and `deserialize`                                                                                                                              | `extraParsers` []                                                                                                                    | all files  |
| `anti-slop/no-unknown-parameters`                     | Disallows explicitly `unknown` parameters, except `cause` and type-predicate subjects                                                                                                                                 | none                                                                                                                                 | all files  |
| `anti-slop/no-unknown-returns`                        | Disallows an explicit return type of `unknown` or `Promise<unknown>`                                                                                                                                                  | none                                                                                                                                 | all files  |
| `anti-slop/no-unknown-type-aliases`                   | Disallows type aliases whose resolved type is `unknown`                                                                                                                                                               | none                                                                                                                                 | all files  |
| `anti-slop/no-unsafe-dictionary-type`                 | Disallows dictionary types whose value type is `unknown`, `any`, `object`, `{}` or a union holding one                                                                                                                | none                                                                                                                                 | all files  |
| `anti-slop/no-widen-then-assert`                      | Disallows widening a known local value and then asserting it to a narrower type                                                                                                                                       | none                                                                                                                                 | all files  |
| `anti-slop/require-disable-reason`                    | Requires `oxlint-disable-next-line <rule> -- <reason>` disables whose rules an allow class covers at that path                                                                                                        | `minReasonWords` 4, `allow` [] of `{ class, description?, rules, paths }`, `rootMarker` unset; the layer sets the first two defaults | all files  |
| `anti-slop/require-readable-spacing`                  | Requires blank lines between declarations and logical statement groups                                                                                                                                                | none                                                                                                                                 | all files  |
| `anti-slop/require-safety-comment-for-type-assertion` | Requires a nearby `SAFETY` comment, naming the asserted identifier or type, on every type assertion except `as const`                                                                                                 | `markers` ["SAFETY"]                                                                                                                 | all files  |
| `anti-slop/require-specific-assertion`                | Requires specific assertions: no boolean-wrapped subjects, key-only `toHaveProperty`, any-value matchers or non-empty count checks                                                                                    | none                                                                                                                                 | test files |
| `anti-slop/require-spy-restore`                       | Requires a file that spies on a shared object to restore its spies with `mockRestore`                                                                                                                                 | none                                                                                                                                 | test files |
| `anti-slop/require-typed-mock`                        | Requires a type argument or an implementation on bun:test `mock()`, `vi.fn()` and `jest.fn()`                                                                                                                         | none                                                                                                                                 | test files |
| `anti-slop/require-zod-namespace-import`              | Requires `import * as z` from `zod`: no `z` or default import from `zod` or `@hono/zod-openapi`, which keep all of zod in a bundle                                                                                    | none                                                                                                                                 | opt-in     |

## Compatibility and versions

- Tested with oxlint 1.98.0 and oxlint-tsgolint 7.1.2000, and with `bun lint` of Bun 1.5.0. Both linters must give the
  same reports on this repo's fixtures. The `oxlint` peer range starts at the tested version.
- Versions follow SemVer. A breaking change (a removed or renamed export, layer, rule or option; a higher minimum
  oxlint or Node; a rule turned on or an option tightened in a layer) raises the major version. A fix that only removes
  false positives is a patch. Because oxlint's JS plugin API is alpha, a new major version may follow an oxlint release
  that breaks the plugins.
- eslint-plugin-jest brings `eslint` and `@typescript-eslint/utils`, whose `typescript` peer is `<6.1.0`. With
  TypeScript 6.1 or later, npm prints ERESOLVE peer warnings and still installs. To silence them, add an npm
  `overrides` entry for that peer in your `package.json`.

## Licence

MIT; see `LICENSE`. The vendored rule code under `src/vendor/` is MIT too and keeps its own `LICENSE` and
`UPSTREAM.md`, which ship in the package.

This package never bundles the two plugins you install yourself; their layers only name them:

- `eslint-plugin-sonarjs`: its `package.json` declares LGPL-3.0-only, and its `LICENSE` file is the
  Sonar Source-Available License v1.0. Read that file before you use the plugin.
- `eslint-plugin-unicorn`: MIT.
