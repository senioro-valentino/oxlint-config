import { RuleTester } from "../testing/rule-tester.ts";

import { requireSpyRestoreRule } from "./require-spy-restore.ts";

const tester = new RuleTester({ languageOptions: { parserOptions: { lang: "ts" } } });
const error = { messageId: "unrestoredSpy" };

tester.run("anti-slop/require-spy-restore", requireSpyRestoreRule, {
  valid: [
    "import { spyOn } from 'bun:test'; const spy = spyOn(logger, 'error'); spy.mockRestore();",
    "import { spyOn } from 'bun:test'; const spies = [spyOn(a, 'b')]; for (const spy of spies) spy.mockRestore();",
    "import { spyOn } from 'bun:test'; const spy = spyOn(logger, 'error'); afterAll(() => spy['mockRestore']());",
    "import { spyOn } from './helpers'; spyOn(logger, 'error');",
    "function spyOn(target: object, name: string) {} spyOn(logger, 'error');",
    "const vi = { spyOn() {} }; vi.spyOn(logger, 'error');",
    "import { mock } from 'bun:test'; const fn = mock(() => 1);",
    "const text = 'spyOn(logger, \"error\")';",
    "import { it, spyOn } from 'bun:test'; it('stops', () => { const spinner = ora(); spyOn(spinner, 'stop'); });",
    "import { spyOn } from 'bun:test'; function harness() { const [c] = captured; return spyOn(c, 'json'); }",
    "import { vi } from 'bun:test'; async function run() { let source = copySource(); vi.spyOn(source, 'arrayBuffer'); }",
  ],
  invalid: [
    {
      code: "import { spyOn } from 'bun:test'; spyOn(logger, 'error').mockImplementation(() => {});",
      errors: [error],
    },
    { code: "import { spyOn as spy } from 'bun:test'; spy(logger, 'error');", errors: [error] },
    { code: "import { vi } from 'bun:test'; vi.spyOn(logger, 'error');", errors: [error] },
    { code: "import { vi } from 'vitest'; vi.spyOn(logger, 'error');", errors: [error] },
    { code: "jest.spyOn(logger, 'error');", errors: [error] },
    { code: "vi['spyOn'](logger, 'error');", errors: [error] },
    {
      code: "import { spyOn } from 'bun:test'; spyOn(logger, 'warn'); spyOn(logger, 'error');",
      errors: [error, error],
    },
    {
      code: "import { spyOn, vi } from 'bun:test'; spyOn(logger, 'error'); vi.clearAllMocks(); vi.resetAllMocks();",
      errors: [error],
    },
    {
      code: "import { spyOn } from 'bun:test'; const restore = { mock: { restore() {} } }; spyOn(a, 'b'); restore.mock.restore();",
      errors: [error],
    },
    {
      code: "import { spyOn } from 'bun:test'; const vi = { restoreAllMocks() {} }; spyOn(a, 'b'); vi.restoreAllMocks();",
      errors: [error],
    },
    {
      code: "import { spyOn } from 'bun:test'; const store = createStore(); spyOn(store, 'save');",
      errors: [error],
    },
    {
      code: "import { spyOn } from 'bun:test'; function harness(store: Store) { spyOn(store, 'save'); }",
      errors: [error],
    },
    {
      code: "import { it, spyOn } from 'bun:test'; it('logs', () => { const holder = { logger }; spyOn(holder.logger, 'error'); });",
      errors: [error],
    },
    {
      code: "import { it, vi } from 'bun:test'; it('waits', () => { vi.spyOn(Date, 'now'); });",
      errors: [error],
    },
    {
      code: "import { afterEach, mock, spyOn } from 'bun:test'; afterEach(() => { mock.restore(); }); spyOn(logger, 'error');",
      errors: [error],
    },
    {
      code: "import { afterEach, mock, spyOn } from 'bun:test'; afterEach(mock.restore); spyOn(logger, 'warn');",
      errors: [error],
    },
    {
      code: "import { afterEach, spyOn, vi } from 'bun:test'; afterEach(() => vi.restoreAllMocks()); spyOn(logger, 'warn');",
      errors: [error],
    },
    {
      code: "import { vi } from 'vitest'; vi.spyOn(logger, 'warn'); vi.restoreAllMocks();",
      errors: [error],
    },
    {
      code: "import { jest } from '@jest/globals'; jest.spyOn(logger, 'warn'); jest.restoreAllMocks();",
      errors: [error],
    },
  ],
});
