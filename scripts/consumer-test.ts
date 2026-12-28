// Tests the package as an npm consumer gets it, after `npm run build`: packs it, checks the tarball's file list and
// installs it in a temp dir. It lints the fixtures with every layer (the full config) under oxlint and `bun lint`, then
// with `withoutJsPlugins` of it (the builtin config) while the plugin modules throw on import. Each run's (file, code)
// pairs must equal its expected file. The builtin config must also pass `clean.ts`, whose plugin disable comment would
// otherwise fail the run, and a script must find references through the process-refs subpath.
import { spawnSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import packageJson from "../package.json" with { type: "json" };
import { isObjectValue, isPrimitiveString } from "../src/shared/runtime-checks.ts";
import expectedBuiltin from "../test/consumer/expected-builtin.json" with { type: "json" };
import expectedFull from "../test/consumer/expected-full.json" with { type: "json" };

/** One diagnostic as the expected files list it: the linted file and the oxlint code. */
interface Pair {
  file: string;
  code: string;
}

/** The tarball `npm pack` wrote: its file name and the paths of the files it holds. */
interface Packed {
  filename: string;
  paths: string[];
}

/** One finished child process: its exit status and its output. */
interface Run {
  status: number | null;
  stdout: string;
  stderr: string;
}

/** One of the two linters a consumer can run the config with. */
type Linter = "oxlint" | "bun lint";

const repoDir = fileURLToPath(new URL("../", import.meta.url));

const fixturesDir = join(repoDir, "test/consumer/fixtures");

/** The fixture whose one plugin disable comment the builtin run must pass on its own. */
const cleanFixture = "clean.ts";

/** The full config's file name: `bun lint` loads a TypeScript config only from a file of this name. */
const fullConfigFile = "oxlint.config.ts";

/** The full config: all six layers, one layer rule turned off at the root and one allow class for `clean.ts`. */
const fullConfig = `import { defineConfig } from "oxlint";
import { antiSlop, base, bunTest, react, sonarjs, unicornJs } from "${packageJson.name}";

export default defineConfig({
  extends: [base, antiSlop, bunTest, react, sonarjs, unicornJs],
  rules: { "anti-slop/no-object-parameters": "off" },
  overrides: [
    {
      files: ["${cleanFixture}"],
      rules: {
        "anti-slop/require-disable-reason": [
          "error",
          {
            minReasonWords: 4,
            allow: [{ class: "readable-chain", rules: ["anti-slop/no-array-filter-map"], paths: ["${cleanFixture}"] }],
          },
        ],
      },
    },
  ],
});
`;

/** The builtin config: the full config through the plugin-free fallback. */
const builtinConfig = `import { withoutJsPlugins } from "${packageJson.name}";

import full from "./${fullConfigFile}";

export default withoutJsPlugins(full);
`;

/** Type-aware linting reads the fixtures through this; the react fixture needs JSX, `toSorted` needs ES2023. */
const consumerTsconfig = {
  compilerOptions: {
    target: "ES2023",
    module: "ESNext",
    moduleResolution: "bundler",
    jsx: "preserve",
    strict: true,
    skipLibCheck: true,
  },
  include: ["**/*.ts", "**/*.tsx"],
};

/** A script outside the linter that uses the matcher; it prints the references it finds as JSON. */
const matcherScript = `import { createProcessRefMatcher } from "${packageJson.name}/process-refs";

const findProcessRefs = createProcessRefMatcher({ extraPatterns: ["TICKET-[0-9]+"] });

console.log(JSON.stringify(findProcessRefs("TICKET-7 lands with rev-2.").map(({ ref }) => ref)));
`;

/** A module that stands in for a plugin module: loading it fails, as when the JS plugin API breaks. */
const throwingModule = 'throw new Error("This plugin module must not be loaded.");\n';

const failures: string[] = [];

function run(command: string, args: string[], cwd: string): Run {
  const result = spawnSync(command, args, { cwd, encoding: "utf8", timeout: 300_000 });

  if (result.error !== undefined) throw result.error;

  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}

/** A run that must exit 0; any other exit stops the test with the command's output. */
function runOrExit(command: string, args: string[], cwd: string): string {
  const result = run(command, args, cwd);

  if (result.status !== 0) {
    console.error(`${command} ${args.join(" ")} exited ${String(result.status)}`);
    console.error(result.stdout, result.stderr);
    process.exit(1);
  }

  return result.stdout;
}

/** The tarball's file name and the files it holds, read from the output of `npm pack --json`; undefined if absent. */
function packedTarball(stdout: string): Packed | undefined {
  const parsed: unknown = JSON.parse(stdout);
  const first: unknown = Array.isArray(parsed) ? parsed[0] : undefined;

  if (!isObjectValue(first) || !("filename" in first) || !("files" in first)) return undefined;

  const { filename, files } = first;

  if (!isPrimitiveString(filename) || !Array.isArray(files)) return undefined;

  const entries: unknown[] = files;
  const paths: string[] = [];

  for (const entry of entries) {
    if (isObjectValue(entry) && "path" in entry && isPrimitiveString(entry.path)) {
      paths.push(entry.path);
    }
  }

  return { filename, paths };
}

/** The tarball may hold the build, the notices and the package's own files, and nothing else. */
function isAllowedPath(path: string): boolean {
  if (path.includes(".test.")) return false;

  if (["package.json", "README.md", "LICENSE"].includes(path)) return true;

  if (path.startsWith("dist/")) return path.endsWith(".js") || path.endsWith(".d.ts");

  return /^src\/vendor\/[^/]+\/(?:LICENSE|UPSTREAM\.md)$/.test(path);
}

/** The files the tarball must hold: the entries, the readme, and every vendored notice; the licence once it exists. */
function requiredPaths(): string[] {
  const vendored = readdirSync(join(repoDir, "src/vendor")).flatMap((name) => [
    `src/vendor/${name}/LICENSE`,
    `src/vendor/${name}/UPSTREAM.md`,
  ]);

  const licence = existsSync(join(repoDir, "LICENSE")) ? ["LICENSE"] : [];

  return [
    "package.json",
    "README.md",
    "dist/index.js",
    "dist/plugin.js",
    "dist/jest-bun.js",
    "dist/process-refs.js",
    ...licence,
    ...vendored,
  ];
}

/** Packs the package into `packDir`, checks the tarball's file list and returns the tarball's path. */
function packAndCheck(packDir: string): string {
  const packed = packedTarball(
    runOrExit("npm", ["pack", "--json", "--pack-destination", packDir], repoDir),
  );

  if (packed === undefined || packed.paths.length === 0) {
    console.error("npm pack --json printed no file list");
    process.exit(1);
  }

  for (const path of packed.paths.filter((entry) => !isAllowedPath(entry))) {
    failures.push(`tarball: ${path} is not on the allowlist`);
  }

  for (const path of requiredPaths().filter((entry) => !packed.paths.includes(entry))) {
    failures.push(`tarball: ${path} is missing`);
  }

  return join(packDir, packed.filename);
}

/** Installs the tarball with the oxlint, backend and plugin versions this repo tests, and writes the configs. */
function installConsumer(consumerDir: string, tarball: string): void {
  const versions = packageJson.devDependencies;

  writeFileSync(
    join(consumerDir, "package.json"),
    `${JSON.stringify({ name: "consumer", private: true, type: "module" }, null, 2)}\n`,
  );

  runOrExit(
    "npm",
    [
      "install",
      "--no-audit",
      "--no-fund",
      tarball,
      `oxlint@${versions.oxlint}`,
      `oxlint-tsgolint@${versions["oxlint-tsgolint"]}`,
      `eslint-plugin-sonarjs@${versions["eslint-plugin-sonarjs"]}`,
      `eslint-plugin-unicorn@${versions["eslint-plugin-unicorn"]}`,
    ],
    consumerDir,
  );

  cpSync(fixturesDir, consumerDir, { recursive: true });
  writeFileSync(
    join(consumerDir, "tsconfig.json"),
    `${JSON.stringify(consumerTsconfig, null, 2)}\n`,
  );
  writeFileSync(join(consumerDir, fullConfigFile), fullConfig);
  writeFileSync(join(consumerDir, "builtin.config.ts"), builtinConfig);
}

/** Lints with the consumer's own oxlint, or with this repo's Bun, which a consumer has as its runtime. */
function lint(linter: Linter, consumerDir: string, config: string, files: string[]): Run {
  const options = ["-c", config, "--format", "json", ...files];

  return linter === "oxlint"
    ? run(join(consumerDir, "node_modules/.bin/oxlint"), options, consumerDir)
    : run(join(repoDir, "node_modules/.bin/bun"), ["lint", "--no-script", ...options], consumerDir);
}

/**
 * One `file code` line per diagnostic, or undefined when the output is not a JSON report. A diagnostic without a
 * code, such as an unused disable directive, shows its message instead, so it never matches an expected pair.
 */
function diagnosticKeys(stdout: string): string[] | undefined {
  // A config error prints plain text, not a JSON report.
  if (!stdout.trimStart().startsWith("{")) return undefined;

  const parsed: unknown = JSON.parse(stdout);

  if (!isObjectValue(parsed) || !("diagnostics" in parsed) || !Array.isArray(parsed.diagnostics)) {
    return undefined;
  }

  const diagnostics: unknown[] = parsed.diagnostics;
  const keys: string[] = [];

  for (const entry of diagnostics) {
    const file = isObjectValue(entry) && "filename" in entry ? entry.filename : undefined;
    const code = isObjectValue(entry) && "code" in entry ? entry.code : undefined;
    const message = isObjectValue(entry) && "message" in entry ? entry.message : undefined;
    const shown = isPrimitiveString(message) ? `(no code: ${message})` : "(no code)";

    keys.push(`${isPrimitiveString(file) ? file : "?"} ${isPrimitiveString(code) ? code : shown}`);
  }

  return keys;
}

/** Every fixture file, by its path under the fixtures dir. */
function fixtureFiles(): string[] {
  return readdirSync(fixturesDir, { recursive: true, encoding: "utf8" })
    .filter((path) => /\.tsx?$/.test(path))
    .toSorted((left, right) => left.localeCompare(right));
}

/** Lints every fixture with `config` and compares the set of (file, code) pairs with `expected`. */
function compareRun(linter: Linter, consumerDir: string, config: string, expected: Pair[]): void {
  const label = `${config} under ${linter}`;
  const result = lint(linter, consumerDir, config, fixtureFiles());
  const keys = diagnosticKeys(result.stdout);

  if (keys === undefined || (result.status !== 0 && result.status !== 1)) {
    failures.push(
      `${label}: exited ${String(result.status)} without a JSON report:\n${result.stdout}${result.stderr}`,
    );

    return;
  }

  const actual = new Set(keys);
  const wanted = new Set(expected.map((pair) => `${pair.file} ${pair.code}`));

  for (const key of [...wanted].filter((entry) => !actual.has(entry))) {
    failures.push(`${label}: missing ${key}`);
  }

  for (const key of [...actual].filter((entry) => !wanted.has(entry))) {
    failures.push(`${label}: extra ${key}`);
  }

  console.log(`${label}: ${String(actual.size)} (file, code) pairs`);
}

/** Replaces the installed plugin modules with one that throws on import. */
function breakPluginModules(consumerDir: string): void {
  const distDir = join(consumerDir, "node_modules", packageJson.name, "dist");

  for (const name of ["plugin.js", "jest-bun.js"])
    writeFileSync(join(distDir, name), throwingModule);
}

if (!existsSync(join(repoDir, "dist/index.js"))) {
  console.error("dist/ does not exist: run `npm run build` first");
  process.exit(1);
}

const workDir = mkdtempSync(join(tmpdir(), "oxlint-config-consumer-"));
const packDir = join(workDir, "pack");
const consumerDir = join(workDir, "consumer");

mkdirSync(packDir);

mkdirSync(consumerDir);

const tarball = packAndCheck(packDir);

installConsumer(consumerDir, tarball);

compareRun("oxlint", consumerDir, fullConfigFile, expectedFull);

compareRun("bun lint", consumerDir, fullConfigFile, expectedFull);

breakPluginModules(consumerDir);

compareRun("oxlint", consumerDir, "builtin.config.ts", expectedBuiltin);

const clean = lint("oxlint", consumerDir, "builtin.config.ts", [cleanFixture]);

if (clean.status !== 0) {
  failures.push(
    `builtin on ${cleanFixture}: oxlint exited ${String(clean.status)}:\n${clean.stdout}${clean.stderr}`,
  );
}

writeFileSync(join(consumerDir, "matcher.js"), matcherScript);

const matched = run("node", ["matcher.js"], consumerDir);

if (matched.stdout.trim() !== '["TICKET-7","rev-2"]') {
  failures.push(
    `process-refs: the script exited ${String(matched.status)}:\n${matched.stdout}${matched.stderr}`,
  );
}

for (const failure of failures) console.error(failure);

if (failures.length > 0) {
  console.error(`The consumer dir is kept for inspection: ${consumerDir}`);
  process.exit(1);
}

rmSync(workDir, { recursive: true, force: true });

console.log(
  "consumer test: the tarball list, the full run under both linters, the builtin run, the clean run and the matcher script all match",
);
