import { RuleTester } from "../testing/rule-tester.ts";

import { requireTypedMockRule } from "./require-typed-mock.ts";

const tester = new RuleTester({ languageOptions: { parserOptions: { lang: "ts" } } });
const error = { messageId: "typedMock" };

tester.run("anti-slop/require-typed-mock", requireTypedMockRule, {
  valid: [
    "import { vi } from 'bun:test'; const send = vi.fn<(to: string) => Promise<void>>();",
    "import { mock } from 'bun:test'; const send = mock<(to: string) => void>();",
    "import { mock } from 'bun:test'; const send = mock(() => Promise.resolve());",
    "import { vi } from 'bun:test'; const send = vi.fn(async (to: string) => to);",
    "import { jest } from 'bun:test'; const send = jest.fn<() => void>();",
    "import { vi } from 'vitest'; const send = vi.fn();",
    "import { vi } from './helpers'; const send = vi.fn();",
    "const vi = { fn() {} }; vi.fn();",
    "function mock() {} mock();",
    "import { vi } from 'bun:test'; vi.clearAllMocks();",
    "import { mock } from 'bun:test'; mock.restore();",
  ],
  invalid: [
    { code: "import { vi } from 'bun:test'; const send = vi.fn();", errors: [error] },
    { code: "import { jest } from 'bun:test'; const send = jest.fn();", errors: [error] },
    { code: "import { mock } from 'bun:test'; const send = mock();", errors: [error] },
    { code: "import { mock as fake } from 'bun:test'; const send = fake();", errors: [error] },
    { code: "import { vi as v } from 'bun:test'; const send = v['fn']();", errors: [error] },
    {
      code: "import { vi } from 'bun:test'; const deps = { send: vi.fn(), audit: vi.fn<() => void>(), log: vi.fn() };",
      errors: [error, error],
    },
  ],
});
