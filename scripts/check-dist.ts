// Checks the built `dist/` tree after `npm run build`. Every relative import or re-export must name a file the build
// emitted: in a `.js` file the specifier as written, in a `.d.ts` file the declaration file TypeScript reads for it.
// The modules `dist/index.js` and `dist/process-refs.js` reach must not include a plugin module or import a package at
// runtime, so importing the configs or the process-reference matcher never loads plugin code.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

import ts from "typescript";

const distDir = fileURLToPath(new URL("../dist/", import.meta.url));

/** The entries that must load without plugin code. */
const pluginFreeEntries = ["index.js", "process-refs.js"];

/** Paths under `dist/` of the plugin modules and the code only they load. */
const pluginModules = ["plugin.js", "jest-bun.js", "rules/", "vendor/"];

/** The file a relative specifier names, as Node loads it from a `.js` file or TypeScript reads it from a `.d.ts`. */
function targetPath(fromFile: string, specifier: string): string {
  const declarationFile = fromFile.endsWith(".d.ts");
  const ending = [".d.ts", ".ts", ".js"].find((candidate) => specifier.endsWith(candidate));

  const looked =
    declarationFile && ending !== undefined
      ? `${specifier.slice(0, -ending.length)}.d.ts`
      : specifier;

  return join(dirname(fromFile), looked);
}

/** Specifiers of the imports, re-exports and dynamic imports in one file. */
function specifiers(file: string): string[] {
  const imported = ts.preProcessFile(readFileSync(file, "utf8"), true, true).importedFiles;

  return imported.map((entry) => entry.fileName);
}

function isRelative(specifier: string): boolean {
  return specifier.startsWith("./") || specifier.startsWith("../");
}

/** Relative specifiers of the imports, re-exports and dynamic imports in one file. */
function relativeSpecifiers(file: string): string[] {
  return specifiers(file).filter((name) => isRelative(name));
}

/** One line per relative specifier in `dist/` that names a file the build did not emit. */
function missingTargets(): string[] {
  const files = readdirSync(distDir, { recursive: true, encoding: "utf8" })
    .filter((name) => name.endsWith(".js") || name.endsWith(".d.ts"))
    .map((name) => join(distDir, name));

  const problems: string[] = [];

  for (const file of files) {
    for (const specifier of relativeSpecifiers(file)) {
      const target = targetPath(file, specifier);

      if (!existsSync(target) || !statSync(target).isFile()) {
        problems.push(
          `${relative(distDir, file)}: "${specifier}" names ${relative(distDir, target)}, which is missing`,
        );
      }
    }
  }

  return problems;
}

/** One line per plugin module the import graph of `entry` reaches from `file`, and per package imported in it. */
function entryGraphProblems(entry: string, file: string, seen: Set<string>): string[] {
  if (seen.has(file)) return [];

  seen.add(file);

  const name = relative(distDir, file);

  if (pluginModules.some((plugin) => name.startsWith(plugin))) {
    return [`${entry} reaches ${name}, which is plugin code`];
  }

  const found = specifiers(file);

  const packages = found
    .filter((specifier) => !isRelative(specifier))
    .map(
      (specifier) =>
        `${name}: imports the package "${specifier}" at runtime, and ${entry} reaches it`,
    );

  const reached = found
    .filter((specifier) => isRelative(specifier))
    .map((specifier) => join(dirname(file), specifier))
    .filter((target) => existsSync(target));

  return [...packages, ...reached.flatMap((target) => entryGraphProblems(entry, target, seen))];
}

if (!existsSync(distDir)) {
  console.error("dist/ does not exist: run `npm run build` first");
  process.exit(1);
}

for (const entry of pluginFreeEntries) {
  if (!existsSync(join(distDir, entry))) {
    console.error(`dist/${entry} does not exist: the build must emit this entry`);
    process.exit(1);
  }
}

const problems = [
  ...missingTargets(),
  ...pluginFreeEntries.flatMap((entry) =>
    entryGraphProblems(entry, join(distDir, entry), new Set()),
  ),
];

for (const problem of problems) console.error(problem);

if (problems.length > 0) process.exit(1);

console.log(
  `dist/: every relative specifier names an emitted file; ${pluginFreeEntries.join(" and ")} reach no plugin code and no package`,
);
