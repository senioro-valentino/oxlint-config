import { RuleTester } from "../testing/rule-tester.ts";

import { noMultiParameterCallbackReferenceRule } from "./no-multi-parameter-callback-reference.ts";

const tester = new RuleTester({ languageOptions: { parserOptions: { lang: "ts" } } });

/** The one expected diagnostic for the callback `name` passed to `.method()`. */
function reference(method: string, name: string) {
  return { messageId: "multiParameterCallback", data: { method, name } };
}

/** The one expected diagnostic for the reducer `name` passed to `.method()`. */
function reducer(method: string, name: string) {
  return { messageId: "multiParameterReducer", data: { method, name } };
}

const parse = "function parse(text: string, radix = 10) { return Number.parseInt(text, radix); }";

tester.run(
  "anti-slop/no-multi-parameter-callback-reference",
  noMultiParameterCallbackReferenceRule,
  {
    valid: [
      "function trim(text: string) { return text.trim(); } list.map(trim);",
      "function trim(this: void, text: string) { return text.trim(); } list.map(trim);",
      {
        name: "one parameter in reduce",
        code: "function keep(total: number) { return total; } list.reduce(keep, 0);",
      },
      { name: "an inline arrow", code: `${parse} list.map((text) => parse(text));` },
      {
        name: "an inline function with a default",
        code: "list.map((text: string, radix = 10) => Number.parseInt(text, radix));",
      },
      { name: "an imported name", code: 'import { parse } from "./parse.ts"; list.map(parse);' },
      {
        name: "a parameter",
        code: `${parse} function all(parse: (text: string) => number) { return list.map(parse); }`,
      },
      {
        name: "a member of an object",
        code: "const format = { date: (value: string, zone = 'UTC') => value + zone }; list.map(format.date);",
      },
      {
        name: "an overloaded function",
        code: "function read(text: string): string; function read(text: string, radix?: number): string { return text; } list.map(read);",
      },
      {
        name: "forEach, whose second argument is the key on a Map",
        code: "function pair(value: string, key = '') { return key + value; } entries.forEach(pair);",
      },
      { name: "a name that is no function", code: "const key = 'a'; repo.find(key);" },
      { name: "an unknown name", code: "list.map(parse);" },
      { name: "a spread argument", code: `${parse} list.map(...parse);` },
      { name: "no argument", code: "list.map();" },
      { name: "another method", code: `${parse} list.join(parse);` },
      { name: "a computed method", code: `${parse} list[map](parse);` },
      { name: "a plain call", code: `${parse} map(parse);` },
      {
        name: "required parameters that read the index and the array",
        code: "function onlyUnique(value: string, index: number, all: string[]) { return all.indexOf(value) === index; } list.filter(onlyUnique);",
      },
      {
        name: "a required index",
        code: "function toRow(item: string, index: number) { return { item, index }; } list.map(toRow);",
      },
      {
        name: "a required second parameter with another meaning, which the syntax cannot tell from an index",
        code: "function parse(text: string, radix: number) { return Number.parseInt(text, radix); } list.map(parse);",
      },
      {
        name: "a default on the fourth parameter, which map never passes",
        code: "function mark(text: string, index: number, all: string[], sign = '*') { return text + sign; } list.map(mark);",
      },
      {
        name: "a default on the first parameter",
        code: "function mark(text = '') { return text; } list.map(mark);",
      },
      {
        name: "a let that is assigned again",
        code: "let scale = (value: number, factor = 2) => value * factor; scale = (value) => value; list.map(scale);",
      },
      {
        name: "a function declaration that is assigned again",
        code: "function scale(value: number, factor = 2) { return value * factor; } list.map(scale); scale = other;",
      },
    ],
    invalid: [
      { code: `${parse} list.map(parse);`, errors: [reference("map", "parse")] },
      {
        code: "const label = (text: string, mark?: string) => text + (mark ?? ''); list.map(label);",
        errors: [reference("map", "label")],
      },
      {
        name: "a default on the third parameter",
        code: "const label = (text: string, index: number, mark = ',') => text + mark; list.map(label);",
        errors: [reference("map", "label")],
      },
      {
        name: "a let that is never assigned again",
        code: "let scale = (value: number, factor = 2) => value * factor; list.map(scale);",
        errors: [reference("map", "scale")],
      },
      {
        name: "a rest parameter",
        code: "function join(...parts: string[]) { return parts.join(); } list.map(join);",
        errors: [reference("map", "join")],
      },
      {
        name: "a this parameter is not counted",
        code: "function parse(this: void, text: string, radix = 10) { return radix; } list.map(parse);",
        errors: [reference("map", "parse")],
      },
      {
        name: "a destructured parameter with a default",
        code: "function show(text: string, { mark } = { mark: ',' }) { return text + mark; } list.map(show);",
        errors: [reference("map", "show")],
      },
      {
        name: "two required parameters in reduce",
        code: "function merge(left: number, right: number) { return left + right; } list.reduce(merge, start);",
        errors: [reducer("reduce", "merge")],
      },
      {
        name: "a rest parameter in reduceRight",
        code: "function merge(...parts: number[]) { return parts.length; } list.reduceRight(merge, 0);",
        errors: [reducer("reduceRight", "merge")],
      },
      {
        name: "an optional call with a non-null assertion",
        code: `${parse} list?.map(parse!);`,
        errors: [reference("map", "parse")],
      },
      {
        name: "a computed string name",
        code: `${parse} list["map"](parse);`,
        errors: [reference("map", "parse")],
      },
      ...[
        "filter",
        "find",
        "findIndex",
        "findLast",
        "findLastIndex",
        "some",
        "every",
        "flatMap",
      ].map((method) => ({
        code: `${parse} list.${method}(parse);`,
        errors: [reference(method, "parse")],
      })),
    ],
  },
);
