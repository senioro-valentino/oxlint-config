// Tests the package the way an npm consumer gets it, after `npm run build`. It packs the package and checks the
// tarball's file list. In a temp dir it installs the tarball with oxlint, then lints the fixtures twice: with all five
// layers (the full config), and with `withoutJsPlugins` of it (the builtin config) after the installed plugin modules
// are made to throw on import. Each run's (file, code) pairs must equal its expected file, and the builtin config must
// pass `clean.ts`, whose plugin disable comment would otherwise fail the run.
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

const repoDir = fileURLToPath(new URL("../", import.meta.url));

const fixturesDir = join(repoDir, "test/consumer/fixtures");

/** The fixture whose one plugin disable comment the builtin run must pass on its own. */
const cleanFixture = "clean.ts";

/** The full config: all five layers, one layer rule turned off at the root and one allow class for `clean.ts`. */
const fullConfig = `import { defineConfig } from "oxlint";
import { antiSlop, base, bunTest, react, sonarjs } from "${packageJson.name}";

export default defineConfig({
  extends: [base, antiSlop, bunTest, react, sonarjs],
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

import full from "./full.config.ts";

export default withoutJsPlugins(full);
`;

/** Type-aware linting reads the fixtures through this; the react fixture needs JSX. */
const consumerTsconfig = {
  compilerOptions: {
    target: "ES2022",
    module: "ESNext",
    moduleResolution: "bundler",
    jsx: "preserve",
    strict: true,
    skipLibCheck: true,
  },
  include: ["*.ts", "*.tsx"],
};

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

/** Installs the tarball with the oxlint, backend and sonarjs versions this repo tests, and writes the configs. */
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
    ],
    consumerDir,
  );

  cpSync(fixturesDir, consumerDir, { recursive: true });
  writeFileSync(
    join(consumerDir, "tsconfig.json"),
    `${JSON.stringify(consumerTsconfig, null, 2)}\n`,
  );
  writeFileSync(join(consumerDir, "full.config.ts"), fullConfig);
  writeFileSync(join(consumerDir, "builtin.config.ts"), builtinConfig);
}

function lint(consumerDir: string, config: string, files: string[]): Run {
  return run(
    join(consumerDir, "node_modules/.bin/oxlint"),
    ["-c", config, "--format", "json", ...files],
    consumerDir,
  );
}

/**
 * One `file code` line per diagnostic, or undefined when the output is not oxlint's JSON report. A diagnostic without a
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

/** Lints every fixture with `config` and compares the set of (file, code) pairs with `expected`. */
function compareRun(consumerDir: string, label: string, config: string, expected: Pair[]): void {
  const fixtures = readdirSync(fixturesDir).toSorted();
  const result = lint(consumerDir, config, fixtures);
  const keys = diagnosticKeys(result.stdout);

  if (keys === undefined || (result.status !== 0 && result.status !== 1)) {
    failures.push(
      `${label}: oxlint exited ${String(result.status)} without a JSON report:\n${result.stdout}${result.stderr}`,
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

compareRun(consumerDir, "full", "full.config.ts", expectedFull);

breakPluginModules(consumerDir);

compareRun(consumerDir, "builtin", "builtin.config.ts", expectedBuiltin);

const clean = lint(consumerDir, "builtin.config.ts", [cleanFixture]);

if (clean.status !== 0) {
  failures.push(
    `builtin on ${cleanFixture}: oxlint exited ${String(clean.status)}:\n${clean.stdout}${clean.stderr}`,
  );
}

for (const failure of failures) console.error(failure);

if (failures.length > 0) {
  console.error(`The consumer dir is kept for inspection: ${consumerDir}`);
  process.exit(1);
}

rmSync(workDir, { recursive: true, force: true });

console.log(
  "consumer test: the tarball list, the full run, the builtin run and the clean run all match",
);
