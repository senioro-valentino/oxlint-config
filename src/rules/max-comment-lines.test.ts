import { RuleTester } from "../testing/rule-tester.ts";

import { maxCommentLinesRule } from "./max-comment-lines.ts";

const tester = new RuleTester({ languageOptions: { parserOptions: { lang: "ts" } } });

/** Code that opens with a statement, so the comment after it is never a file header. */
const lead = "const first = 0;\n";

function tooLong(lines: number, max: number) {
  return { messageId: "tooLong", data: { lines: String(lines), max: String(max) } };
}

function proseTooLong(lines: number, max: number) {
  return { messageId: "proseTooLong", data: { lines: String(lines), max: String(max) } };
}

function tooWide(width: number, max = 120) {
  return { messageId: "tooWide", data: { width: String(width), max: String(max) } };
}

/** `prefix` padded with one long word to exactly `width` columns, a tab counting 4. */
function padTo(prefix: string, width: number): string {
  let used = 0;

  for (const char of prefix) used += char === "\t" ? 4 : 1;

  return prefix + "w".repeat(width - used);
}

/** A `//` run of `count` prose lines. */
function lineRun(count: number): string {
  return Array.from({ length: count }, (_, index) => `// Prose line ${index + 1}.`).join("\n");
}

/** A JSDoc comment from its inner lines; an empty string is a blank line. */
function jsdoc(lines: readonly string[]): string {
  return ["/**", ...lines.map((line) => (line === "" ? " *" : ` * ${line}`)), " */"].join("\n");
}

const prose = (count: number): string[] =>
  Array.from({ length: count }, (_, index) => `Prose line ${index + 1}.`);

const param = "@param left The first operand.";
const params = [param, "@param right The second operand."];
const fence = ["```ts", "const sample = 1;", "```"];

/** A closed fence pair holding one line wider than the cap. */
const fenceWithLongLine = ["```ts", padTo("const sample = ", 130), "```"];

/** One code point outside the BMP: two UTF-16 code units, one column. */
const astral = "\u{1F600}";
const directive = "// @ts-expect-error the next line passes a string where a number belongs";
const exportTarget = "export const value = 1;";

tester.run("anti-slop/max-comment-lines", maxCommentLinesRule, {
  valid: [
    `${lead}${lineRun(3)}\nconst value = 1;`,
    `${lineRun(5)}\nconst value = 1;`,
    {
      name: "3 prose lines and 2 @param lines fit a non-export JSDoc",
      code: `${lead}${jsdoc([...prose(3), ...params])}\nfunction add(left: number, right: number) { return left + right; }`,
    },
    {
      name: "3 prose lines fit a non-export JSDoc on a const",
      code: `${lead}${jsdoc(prose(3))}\nconst value = 1;`,
    },
    {
      name: "an export JSDoc may hold 10 lines",
      code: `${lead}${jsdoc([...prose(8), ...params])}\nexport function add(left: number, right: number) { return left + right; }`,
    },
    {
      name: "an export default JSDoc may hold 10 lines",
      code: `${lead}${jsdoc(prose(10))}\nexport default 1;`,
    },
    {
      name: "a JSDoc file header may hold 5 prose lines",
      code: `${jsdoc(prose(5))}\n\nconst value = 1;`,
    },
    {
      name: "an @example section is exempt, fences included",
      code: `${lead}${jsdoc([...prose(2), "@example", ...fence, "add(1, 2);"])}\nconst value = 1;`,
    },
    {
      name: "a blank line inside an @example fence keeps the section exempt",
      code: `${lead}${jsdoc([...prose(2), "@example", "```ts", "const sample = 1;", "", "add(1, 2);", "```"])}\nfunction run() {}`,
    },
    {
      name: "a directive in a `//` run does not count",
      code: `${lead}${lineRun(3)}\n${directive}\nconst value: number = "1";`,
    },
    {
      name: "a single directive comment is skipped",
      code: `${lead}/* eslint-env node, browser, worker, es2024 */\nconst value = 1;`,
    },
    {
      name: "a blank `//` line in a run does not count",
      code: `${lead}// One.\n//\n// Two.\n//\n// Three.\nconst value = 1;`,
    },
    {
      name: "options raise the limits",
      code: `${lead}${lineRun(4)}\nconst value = 1;`,
      options: [{ max: 4 }],
    },
    {
      name: "a 120-column `//` line passes",
      code: `${lead}${padTo("// ", 120)}\nconst value = 1;`,
    },
    {
      name: "a 120-column JSDoc line passes",
      code: `${lead}${jsdoc([padTo(" * ", 120).slice(3)])}\nconst value = 1;`,
    },
    {
      name: "a tab counts 4 columns: 120 with a tab passes",
      code: `${lead}function run() {\n${padTo("\t// ", 120)}\n}`,
    },
    {
      name: "a 130-column URL line passes",
      code: `${lead}${padTo("// See https://example.com/", 130)}\nconst value = 1;`,
    },
    {
      name: "a long line inside an @example section passes",
      code: `${lead}${jsdoc(["Prose.", "@example", padTo("", 130)])}\nconst value = 1;`,
    },
    {
      name: "a long line inside a fence passes",
      code: `${lead}${jsdoc(["Prose.", "```ts", padTo("const sample = ", 130), "```"])}\n${exportTarget}`,
    },
    {
      name: "maxWidth raises the cap",
      code: `${lead}${padTo("// ", 125)}\nconst value = 1;`,
      options: [{ maxWidth: 125 }],
    },
    {
      name: "width counts code points: a 120-column line of 117 astral characters with surrogate pairs passes",
      code: `${lead}// ${astral.repeat(117)}\nconst value = 1;`,
    },
  ],
  invalid: [
    {
      name: "a 121-column `//` line is reported; the default cap is 120",
      code: `${lead}${padTo("// ", 121)}\nconst value = 1;`,
      errors: [{ ...tooWide(121), line: 2, column: 0, endLine: 2, endColumn: 121 }],
    },
    {
      name: "a 121-column JSDoc ` * ` line is reported",
      code: `${lead}${jsdoc(["Prose.", padTo(" * ", 121).slice(3)])}\nconst value = 1;`,
      errors: [{ ...tooWide(121), line: 4, column: 0, endLine: 4, endColumn: 121 }],
    },
    {
      name: "a tab counts 4 columns: 121 with a tab is reported",
      code: `${lead}function run() {\n${padTo("\t// ", 121)}\n}`,
      errors: [{ ...tooWide(121), line: 3, column: 1, endLine: 3, endColumn: 118 }],
    },
    {
      name: "the code before a trailing comment counts toward the width",
      code: `${lead}${padTo("const value = 1; // ", 121)}`,
      errors: [{ ...tooWide(121), line: 2, column: 17, endLine: 2, endColumn: 121 }],
    },
    {
      name: "each wide line of one comment is reported once",
      code: `${lead}${padTo("// ", 121)}\n${padTo("// ", 130)}\nconst value = 1;`,
      errors: [tooWide(121), tooWide(130)],
    },
    {
      name: "a long line after an @example section ends is reported",
      code: `${lead}${jsdoc(["@example", "add(1, 2);", "", padTo(" * ", 121).slice(3)])}\nconst value = 1;`,
      errors: [tooWide(121)],
    },
    {
      name: "a wide directive line is reported",
      code: `${lead}${padTo("// oxlint-disable-next-line no-console -- ", 121)}\nconsole.log(1);`,
      errors: [tooWide(121)],
    },
    {
      name: "width counts code points: 121 with astral characters is reported as 121",
      code: `${lead}// ${astral.repeat(118)}\nconst value = 1;`,
      errors: [tooWide(121)],
    },
    {
      name: "a long line after an unclosed fence in a JSDoc is reported",
      code: `${lead}${jsdoc(["Prose.", "```ts", "const sample = 1;", padTo(" * ", 130).slice(3)])}\n${exportTarget}`,
      errors: [tooWide(130)],
    },
    {
      name: "a closed fence pair stays exempt and a long line after a following unclosed fence is reported in a JSDoc",
      code: `${lead}${jsdoc(["Prose.", ...fenceWithLongLine, "More prose.", "```ts", padTo(" * ", 130).slice(3)])}\n${exportTarget}`,
      errors: [{ ...tooWide(130), line: 9 }],
    },
    {
      name: "a closed fence pair stays exempt and a long line after a following unclosed fence is reported in a `//` run",
      code: `${[...fenceWithLongLine, "```ts", padTo("", 130)].map((line) => `// ${line}`).join("\n")}\nconst value = 1;`,
      errors: [{ ...tooWide(133), line: 5 }],
    },
    {
      name: "a long line after an unclosed fence in a `//` run is reported",
      code: `${lead}// \`\`\`ts\n${padTo("// ", 130)}\nconst value = 1;`,
      errors: [tooWide(130)],
    },
    {
      name: "maxWidth lowers the cap",
      code: `${lead}${padTo("// ", 101)}\nconst value = 1;`,
      options: [{ maxWidth: 100 }],
      errors: [tooWide(101, 100)],
    },
    {
      name: "headerMax lowers the file header budget",
      code: `${lineRun(4)}\nconst value = 1;`,
      options: [{ headerMax: 3 }],
      errors: [tooLong(4, 3)],
    },
    {
      name: "jsdocMax lowers the non-export JSDoc budget",
      code: `${lead}${jsdoc([...prose(2), ...params])}\nfunction add(left: number, right: number) { return left + right; }`,
      options: [{ jsdocMax: 3 }],
      errors: [tooLong(4, 3)],
    },
    {
      name: "jsdocProseMax lowers the non-export JSDoc prose budget",
      code: `${lead}${jsdoc(prose(3))}\nconst value = 1;`,
      options: [{ jsdocProseMax: 2 }],
      errors: [proseTooLong(3, 2)],
    },
    {
      name: "exportMax lowers the export JSDoc budget",
      code: `${lead}${jsdoc(prose(5))}\n${exportTarget}`,
      options: [{ exportMax: 4 }],
      errors: [tooLong(5, 4)],
    },
    {
      code: `${lead}${lineRun(4)}\nconst value = 1;`,
      errors: [{ ...tooLong(4, 3), line: 2, column: 0, endLine: 5, endColumn: 16 }],
    },
    { code: `${lineRun(6)}\nconst value = 1;`, errors: [tooLong(6, 5)] },
    {
      name: "a converted 4-line prose comment on a local const is reported",
      code: `${lead}${jsdoc(prose(4))}\nconst value = 1;`,
      errors: [{ ...proseTooLong(4, 3), line: 2, column: 0, endLine: 7, endColumn: 3 }],
    },
    {
      name: "a converted 4-line prose comment on a non-exported function is reported",
      code: `${lead}${jsdoc(prose(4))}\nfunction run() {}`,
      errors: [proseTooLong(4, 3)],
    },
    {
      name: "a 6-line JSDoc split by a blank line is reported",
      code: `${lead}${jsdoc([...prose(3), "", ...prose(3)])}\nconst value = 1;`,
      errors: [tooLong(6, 5)],
    },
    {
      name: "an export JSDoc split by blank lines counts every line",
      code: `${lead}${jsdoc([...prose(6), "", ...prose(3), "", ...params])}\nexport const value = 1;`,
      errors: [tooLong(11, 10)],
    },
    {
      name: "3 prose lines and 3 @param lines exceed the total",
      code: `${lead}${jsdoc([...prose(3), ...params, "@returns The sum."])}\nfunction add(left: number, right: number) { return left + right; }`,
      errors: [tooLong(6, 5)],
    },
    {
      name: "4 prose lines and 1 @param line exceed the prose limit",
      code: `${lead}${jsdoc([...prose(4), param])}\nfunction run(left: number) { return left; }`,
      errors: [proseTooLong(4, 3)],
    },
    {
      name: "prose after a blank line that ends an @param section is prose",
      code: `${lead}${jsdoc([...prose(1), param, "", ...prose(3)])}\nfunction run(left: number) { return left; }`,
      errors: [proseTooLong(4, 3)],
    },
    {
      name: "prose after a blank line that ends an @example section is prose",
      code: `${lead}${jsdoc([...prose(1), "@example", "add(1, 2);", "", ...prose(3)])}\nfunction run() {}`,
      errors: [proseTooLong(4, 3)],
    },
    {
      name: "prose after a blank line that ends an @example section counts toward the total",
      code: `${lead}${jsdoc([...prose(1), "@example", "add(1, 2);", "", ...prose(5)])}\nfunction run() {}`,
      errors: [tooLong(6, 5)],
    },
    {
      name: "prose after an unclosed fence in an @example section counts toward the total",
      code: `${lead}${jsdoc([...prose(2), "@example", "```ts", "add(1, 2);", "", ...prose(4)])}\nconst value = 1;`,
      errors: [tooLong(6, 5)],
    },
    {
      name: "prose after a closed fence in an @example section counts toward the total",
      code: `${lead}${jsdoc([...prose(2), "@example", ...fence, "", ...prose(4)])}\nconst value = 1;`,
      errors: [tooLong(6, 5)],
    },
    {
      name: "a @remarks section is prose",
      code: `${lead}${jsdoc([...prose(2), "@remarks One.", "Two."])}\nconst value = 1;`,
      errors: [proseTooLong(4, 3)],
    },
    {
      name: "a directive in a `//` run no longer exempts the rest of the run",
      code: `${lead}${lineRun(4)}\n${directive}\nconst value: number = "1";`,
      errors: [tooLong(4, 3)],
    },
    {
      name: "a fence outside @example counts in a JSDoc",
      code: `${lead}${jsdoc([...prose(1), ...fence])}\nconst value = 1;`,
      errors: [proseTooLong(4, 3)],
    },
    {
      name: "a fence counts in a `//` run",
      code: `${lead}// Prose.\n// \`\`\`ts\n// const sample = 1;\n// \`\`\`\nconst value = 1;`,
      errors: [tooLong(4, 3)],
    },
    {
      name: "a plain block comment counts like a `//` run",
      code: `${lead}/*\n  One.\n  Two.\n  Three.\n  Four.\n*/\nconst value = 1;`,
      errors: [tooLong(4, 3)],
    },
  ],
});
