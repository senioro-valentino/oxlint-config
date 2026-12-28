import { RuleTester } from "../testing/rule-tester.ts";

import { noUncheckedJsonRule } from "./no-unchecked-json.ts";

const tester = new RuleTester({ languageOptions: { parserOptions: { lang: "ts" } } });

/** One expected `unchecked` diagnostic for `source`. */
function unchecked(source: string) {
  return { messageId: "unchecked", data: { source } };
}

/** `body` inside an async function that has `res`, `text`, `buf`, `key` and `state` in scope. */
function inHandler(body: string): string {
  return `async function handle(res: Response, text: string, buf: Uint8Array, key: string, state: State) {\n  ${body}\n}`;
}

/** A JS case in a `.mjs` file. */
function mjs(code: string) {
  return {
    code,
    filename: "script.mjs",
    languageOptions: { parserOptions: { lang: "js" as const } },
  };
}

tester.run("anti-slop/no-unchecked-json", noUncheckedJsonRule, {
  valid: [
    inHandler("const body = Schema.parse(await res.json());"),
    inHandler("const body = Schema.safeParse(JSON.parse(text));"),
    inHandler("const body = await Schema.parseAsync(await res.json());"),
    inHandler("const body = await Schema.safeParseAsync(await state.storage.get(key));"),
    inHandler("expect(await res.json()).toEqual({ ok: true });"),
    inHandler("const body: unknown = await res.json();"),
    inHandler("const value: unknown = deserialize(buf);"),
    inHandler("const value: unknown = v8.deserialize(buf);"),
    inHandler("let body: unknown;\n  body = JSON.parse(text);"),
    inHandler("let body: unknown = null;\n  if (text) body = await res.json();"),
    inHandler("const reply = c.json(body, 200);"),
    inHandler('const reply = c["json"](body, 200);'),
    inHandler("const value = res[key]();"),
    "const Body = z.json();",
    inHandler("await res.json();"),
    inHandler("await res.json?.();"),
    "async function read(res: Response): Promise<unknown> { return res.json(); }",
    "async function read(res: Response): Promise<unknown> { return await res.json(); }",
    "function read(text: string): unknown { return JSON.parse(text); }",
    "const read = async (res: Response): Promise<unknown> => res.json();",
    inHandler("const status = res.status;"),
    inHandler("const map = new Map(); map.get(key);"),
    inHandler("const body: unknown = JSON.parse(text)!;"),
    inHandler("const body: unknown = (JSON.parse(text));"),
    mjs("/** @type {unknown} */\nconst data = JSON.parse(text);"),
    mjs("/** @type {unknown} */\nexport const data = JSON.parse(text);"),
    mjs("/** @type {unknown} */\nlet data;\ndata = JSON.parse(text);"),
  ],
  invalid: [
    { code: inHandler("const body = await res.json();"), errors: [unchecked(".json()")] },
    { code: inHandler("const body = JSON.parse(text);"), errors: [unchecked("JSON.parse()")] },
    {
      name: "a helper named like a reader does not validate",
      code: inHandler("const body = readJson(JSON.parse(text), Schema);"),
      errors: [unchecked("JSON.parse()")],
    },
    {
      name: "a helper named like a body reader does not validate",
      code: inHandler("const body = readBody(await res.json());"),
      errors: [unchecked(".json()")],
    },
    {
      code: inHandler("const value = await state.storage.get(key);"),
      errors: [unchecked(".storage.get()")],
    },
    {
      code: inHandler("const value = await this.ctx.storage.get(key);"),
      errors: [unchecked(".storage.get()")],
    },
    { code: inHandler("const value = deserialize(buf);"), errors: [unchecked("deserialize()")] },
    {
      code: inHandler("const value = v8.deserialize(buf);"),
      errors: [unchecked("v8.deserialize()")],
    },
    { code: inHandler("const body: Body = await res.json();"), errors: [unchecked(".json()")] },
    { code: inHandler("const { id } = await res.json();"), errors: [unchecked(".json()")] },
    {
      code: inHandler("let body: Body;\n  body = await res.json();"),
      errors: [unchecked(".json()")],
    },
    {
      code: inHandler("let body;\n  body = JSON.parse(text);"),
      errors: [unchecked("JSON.parse()")],
    },
    { code: inHandler("this.body = JSON.parse(text);"), errors: [unchecked("JSON.parse()")] },
    { code: inHandler("use(JSON.parse(text));"), errors: [unchecked("JSON.parse()")] },
    {
      code: inHandler("const body = JSON.parse(text) as Body;"),
      errors: [unchecked("JSON.parse()")],
    },
    { code: inHandler('const body = await res["json"]();'), errors: [unchecked(".json()")] },
    { code: inHandler('const body = JSON["parse"](text);'), errors: [unchecked("JSON.parse()")] },
    {
      code: inHandler('const value = await state["storage"].get(key);'),
      errors: [unchecked(".storage.get()")],
    },
    {
      code: inHandler('const value = await state.storage["get"](key);'),
      errors: [unchecked(".storage.get()")],
    },
    {
      code: inHandler('const value = v8["deserialize"](buf);'),
      errors: [unchecked("v8.deserialize()")],
    },
    {
      code: inHandler("const body: unknown = await res.json<Body>();"),
      errors: [{ messageId: "typeArgument" }],
    },
    { code: inHandler("await res.json<Body>();"), errors: [{ messageId: "typeArgument" }] },
    {
      code: "async function read(res: Response): Promise<Body> { return res.json(); }",
      errors: [unchecked(".json()")],
    },
    {
      code: "async function read(res: Response) { return await res.json(); }",
      errors: [unchecked(".json()")],
    },
    {
      code: "const read = async (res: Response): Promise<Body> => res.json();",
      errors: [unchecked(".json()")],
    },
    { code: inHandler("expect(res).toEqual(await res.json());"), errors: [unchecked(".json()")] },
    { code: inHandler("const body = JSON.parse(text)!;"), errors: [unchecked("JSON.parse()")] },
    {
      code: inHandler("let body: unknown;\n  body ||= JSON.parse(text);"),
      errors: [unchecked("JSON.parse()")],
    },
    { code: inHandler("JSON.parse(text)();"), errors: [unchecked("JSON.parse()")] },
    { ...mjs("const data = JSON.parse(text);"), errors: [unchecked("JSON.parse()")] },
    {
      ...mjs("/** @type {Body} */\nconst data = JSON.parse(text);"),
      errors: [unchecked("JSON.parse()")],
    },
    {
      code: "/** @type {unknown} */\nconst data = JSON.parse(text);",
      filename: "module.ts",
      errors: [unchecked("JSON.parse()")],
    },
  ],
});

/** The option a consumer sets for its own helpers that validate what they read. */
const withParsers = [{ extraParsers: ["readJson", "readBody"] }];

tester.run("anti-slop/no-unchecked-json with extraParsers", noUncheckedJsonRule, {
  valid: [
    {
      name: "a named helper validates its argument",
      code: inHandler("const body = readJson(JSON.parse(text), Schema);"),
      options: withParsers,
    },
    {
      name: "a named helper validates an awaited body",
      code: inHandler("const body = readBody(await res.json());"),
      options: withParsers,
    },
    {
      name: "a named helper validates as a method too",
      code: inHandler("const body = http.readBody(await res.json());"),
      options: withParsers,
    },
    {
      name: "schema parses still validate",
      code: inHandler("const body = Schema.parse(await res.json());"),
      options: withParsers,
    },
  ],
  invalid: [
    {
      name: "a helper the option does not name",
      code: inHandler("const body = readText(JSON.parse(text));"),
      options: withParsers,
      errors: [unchecked("JSON.parse()")],
    },
    {
      name: "a helper whose name only starts with a named one",
      code: inHandler("const body = readJsonLoose(JSON.parse(text));"),
      options: withParsers,
      errors: [unchecked("JSON.parse()")],
    },
    {
      name: "an empty list adds no helper",
      code: inHandler("const body = readJson(JSON.parse(text), Schema);"),
      options: [{ extraParsers: [] }],
      errors: [unchecked("JSON.parse()")],
    },
  ],
});
