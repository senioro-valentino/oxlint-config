import { RuleTester } from "../testing/rule-tester.ts";

import { noShapeInSymbolNamesRule } from "./no-shape-in-symbol-names.ts";

const tester = new RuleTester({ languageOptions: { parserOptions: { lang: "ts" } } });

/** One expected diagnostic for the symbol `name`. */
function forbidden(name: string) {
  return { messageId: "forbiddenSymbolName", data: { name } };
}

/** A JSX case in a `.tsx` file. */
function tsx(code: string) {
  return {
    code,
    filename: "view.tsx",
    languageOptions: { parserOptions: { lang: "tsx" as const } },
  };
}

tester.run("anti-slop/no-shape-in-symbol-names", noShapeInSymbolNamesRule, {
  valid: [
    "const owner = { id: 1 }; const value = owner.id;",
    'const label = "shape";',
    "// The shape of the payload.\nconst payload = 1;",
    {
      name: "a member read from another value",
      code: "declare const schema: ExternalSchema; const field = schema.shape.id;",
    },
    {
      name: "a nested member read from another value",
      code: "declare const outer: External; const value = outer.inner.shape;",
    },
    {
      name: "a member in a call chain",
      code: "declare const schema: ExternalSchema; schema.shape.id.parse('x');",
    },
    { name: "an object literal key", code: "const value = { shape: 1 };" },
    {
      name: "a destructured key bound to another name",
      code: "declare const schema: ExternalSchema; const { shape: fields } = schema;",
    },
    {
      name: "an imported name bound to another name",
      code: 'import { RawShape as RawFields } from "some-library";\nexport type Fields = RawFields;',
    },
    tsx("export const view = <Panel />;"),
  ],
  invalid: [
    { code: "const shape = 1;", errors: [forbidden("shape")] },
    { code: "function shapeOf() {}", errors: [forbidden("shapeOf")] },
    { code: "function read(rowShape: Row) {}", errors: [forbidden("rowShape")] },
    { code: "type PayloadShape = { id: string };", errors: [forbidden("PayloadShape")] },
    { code: "type Payload = { shape: string };", errors: [forbidden("shape")] },
    { code: "class Row { shape = 1; }", errors: [forbidden("shape")] },
    {
      name: "any letter case",
      code: "const ROW_SHAPE = 1;",
      errors: [forbidden("ROW_SHAPE")],
    },
    {
      name: "the letters inside a longer word",
      code: "const reshaped = 1;",
      errors: [forbidden("reshaped")],
    },
    {
      name: "an import that keeps the name",
      code: 'import { RawShape } from "some-library";',
      errors: [forbidden("RawShape")],
    },
    {
      name: "a shorthand key, for the binding it reads",
      code: "declare const schema: ExternalSchema; const { shape } = schema;",
      errors: [forbidden("shape")],
    },
    {
      name: "a computed member key",
      code: "declare const owner: External; const shape = 'field'; const value = owner[shape];",
      errors: [forbidden("shape"), forbidden("shape")],
    },
    {
      name: "a computed object key",
      code: "const shape = 'field'; const value = { [shape]: 1 };",
      errors: [forbidden("shape"), forbidden("shape")],
    },
    {
      name: "a private member, where it is declared",
      code: "class Row { #shape = 1; read() { return this.#shape; } }",
      errors: [forbidden("shape")],
    },
    {
      ...tsx("export const view = <ShapeView />;"),
      name: "a JSX element name",
      errors: [forbidden("ShapeView")],
    },
  ],
});
