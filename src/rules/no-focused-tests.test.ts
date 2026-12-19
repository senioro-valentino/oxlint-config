import { RuleTester } from "../testing/rule-tester.ts";

import { noFocusedTestsRule } from "./no-focused-tests.ts";

const tester = new RuleTester({ languageOptions: { parserOptions: { lang: "ts" } } });
const error = { messageId: "focusedTest" };

tester.run("anti-slop/no-focused-tests", noFocusedTestsRule, {
  valid: [
    "import { it } from 'bun:test'; it('runs', () => {});",
    "import { it } from 'bun:test'; it.skip('skipped', () => {});",
    "import { describe } from 'bun:test'; describe.each([1])('case %d', () => {});",
    "const it = { only() {} }; it.only('local object');",
    "import { it } from 'bun:test'; function run(it: { only(): void }) { it.only(); }",
    "import { it } from 'other-module'; it.only('another module', () => {});",
    "import { test } from './helpers'; test.only('a re-exported test without the option', () => {});",
    "function test() {} test.describe.only('a local test', () => {});",
    "import { test } from '@playwright/test'; test.describe('not focused', () => {});",
    "import { test } from '@playwright/test'; test.fail('expected to fail', async () => {});",
    "import { test } from '@playwright/test'; test.describe.serial('not focused', () => {});",
    "import { test } from 'other-module'; test.fail.only('another module', async () => {});",
    "import { test } from './helpers'; test.fail.only('a re-exported test without the option', async () => {});",
    {
      code: "import { test } from './other'; test.only('a module outside the option', () => {});",
      options: [{ testModules: ["./helpers"] }],
    },
    "import { expect } from 'bun:test'; expect.only('not a test function');",
  ],
  invalid: [
    { code: "import { it } from 'bun:test'; it.only('focused', () => {});", errors: [error] },
    { code: "import { test } from 'bun:test'; test.only('focused', () => {});", errors: [error] },
    {
      code: "import { describe } from 'bun:test'; describe.only('focused', () => {});",
      errors: [error],
    },
    { code: "import { it as t } from 'bun:test'; t.only('aliased', () => {});", errors: [error] },
    { code: "import { it } from 'bun:test'; it['only']('computed', () => {});", errors: [error] },
    {
      code: "import { test } from 'bun:test'; test.only.each([1, 2])('case %d', () => {});",
      errors: [error],
    },
    {
      code: "import { describe } from 'bun:test'; describe.only.each([1, 2])('case %d', () => {});",
      errors: [error],
    },
    {
      code: "import { it } from 'bun:test'; it.only?.('optional call', () => {});",
      errors: [error],
    },
    { code: "import { it } from 'vitest'; it.only('vitest', () => {});", errors: [error] },
    {
      code: "import { describe } from 'vitest'; describe.only('vitest', () => {});",
      errors: [error],
    },
    {
      code: "import { test } from '@playwright/test'; test.only('playwright', async () => {});",
      errors: [error],
    },
    {
      code: "import { test } from '@playwright/test'; test.describe.only('playwright', () => {});",
      errors: [error],
    },
    {
      code: "import { test } from '@playwright/test'; test.fail.only('focused failing', async () => {});",
      errors: [error],
    },
    {
      code: "import { test } from '@playwright/test'; test.describe.serial.only('deprecated serial', () => {});",
      errors: [error],
    },
    {
      code: "import { test } from '@playwright/test'; test.describe.parallel.only('deprecated parallel', () => {});",
      errors: [error],
    },
    {
      code: "import { test } from './helpers'; test.fail.only('a re-exported failing test', async () => {});",
      options: [{ testModules: ["./helpers", "./visual/helpers"] }],
      errors: [error],
    },
    {
      code: "import { test } from './helpers'; test.only('a re-exported test', async () => {});",
      options: [{ testModules: ["./helpers", "./visual/helpers"] }],
      errors: [error],
    },
    {
      code: "import { test as t } from './visual/helpers'; t.describe.only('a re-exported test', () => {});",
      options: [{ testModules: ["./helpers", "./visual/helpers"] }],
      errors: [error],
    },
  ],
});
