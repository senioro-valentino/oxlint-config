import { RuleTester } from "../testing/rule-tester.ts";

import { noRedundantOptionalUndefinedRule } from "./no-redundant-optional-undefined.ts";

const tester = new RuleTester({ languageOptions: { parserOptions: { lang: "ts" } } });

/** The one expected diagnostic, on the `undefined` keyword at `column` of line 1. */
function redundantAt(column: number) {
  return { messageId: "redundantUndefined", line: 1, column, endColumn: column + 9 };
}

tester.run("anti-slop/no-redundant-optional-undefined", noRedundantOptionalUndefinedRule, {
  valid: [
    "interface Item { label?: string }",
    "interface Item { label: string | undefined }",
    { name: "undefined as the whole type", code: "interface Item { label?: undefined }" },
    {
      name: "undefined as the whole type, in parentheses",
      code: "interface Item { label?: (undefined) }",
    },
    { name: "a union without undefined", code: "interface Item { label?: string | null }" },
    {
      name: "a referenced type",
      code: "type Maybe = string | undefined; interface Item { label?: Maybe }",
    },
    {
      name: "undefined in a type argument",
      code: "interface Item { label?: Array<string | undefined> }",
    },
    {
      name: "undefined in a return type",
      code: "interface Item { label?: () => string | undefined }",
    },
    {
      name: "undefined in a union member's own type argument",
      code: "interface Item { label?: Array<string | undefined> | null }",
    },
    {
      name: "undefined in a nested object type",
      code: "interface Item { label?: { text: string | undefined } }",
    },
    { name: "a function parameter", code: "function show(label?: string | undefined) {}" },
    {
      name: "a method parameter",
      code: "interface Item { show(label?: string | undefined): void }",
    },
    { name: "a class property without a type", code: "class Item { label? }" },
    { name: "a required class property", code: "class Item { label: string | undefined }" },
  ],
  invalid: [
    { code: "interface Item { label?: string | undefined }", errors: [redundantAt(34)] },
    { code: "type Item = { label?: string | undefined };", errors: [redundantAt(31)] },
    { code: "class Item { label?: string | undefined }", errors: [redundantAt(30)] },
    {
      code: "interface Item { readonly label?: string | undefined }",
      errors: [redundantAt(43)],
    },
    { code: "class Item { declare label?: string | undefined }", errors: [redundantAt(38)] },
    {
      code: "abstract class Item { abstract label?: string | undefined }",
      errors: [redundantAt(48)],
    },
    {
      name: "undefined first",
      code: "interface Item { label?: undefined | string }",
      errors: [redundantAt(25)],
    },
    {
      name: "undefined in a nested union",
      code: "interface Item { label?: (string | undefined) | null }",
      errors: [redundantAt(35)],
    },
    {
      name: "the whole union in parentheses",
      code: "interface Item { label?: (string | undefined) }",
      errors: [redundantAt(35)],
    },
    {
      name: "two undefined members give one report, on the first",
      code: "interface Item { label?: undefined | string | undefined }",
      errors: [redundantAt(25)],
    },
    {
      name: "one report per property",
      code: "interface Item { a?: 1 | undefined; b?: 2 | undefined }",
      errors: [redundantAt(25), redundantAt(44)],
    },
  ],
});
