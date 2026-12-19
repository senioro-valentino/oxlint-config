import { RuleTester } from "../testing/rule-tester.ts";

import { noWidenThenAssertRule } from "./no-widen-then-assert.ts";

const tester = new RuleTester({ languageOptions: { parserOptions: { lang: "ts" } } });
const error = { messageId: "widenThenAssert" };

/** A known object widened to `object`, then asserted to `type`. */
function assertedFromObject(type: string): string {
  return `const source = { id: 'third' }; const widened: object = source; const parsed = widened as ${type};`;
}

/** Asserted types that are always objects, so asserting a widened `object` to them is reported. */
const objectTypes = [
  "string[]",
  "new () => Date",
  "() => void",
  '{ [K in "id"]: string }',
  "[string]",
  "{ readonly id: string }",
  "{ id: string } & { name: string }",
  "readonly string[]",
  "(string[])",
];

/** Asserted types that are not always objects, so the assertion is left alone. */
const nonObjectTypes = ["{}", "Source", "{ id: string } & Source", "keyof Source", "string"];

tester.run("anti-slop/no-widen-then-assert", noWidenThenAssertRule, {
  valid: [
    "const source = { id: 'first' }; const widened: unknown = source;",
    "declare const input: unknown; const parsed = input as { readonly id: string };",
    ...nonObjectTypes.map(assertedFromObject),
  ],
  invalid: [
    {
      code: "const source = { id: 'second' }; const widened: unknown = source; const parsed = widened as { readonly id: string };",
      errors: [error],
    },
    ...objectTypes.map((type) => ({ code: assertedFromObject(type), errors: [error] })),
  ],
});
