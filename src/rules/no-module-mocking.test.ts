import { RuleTester } from "../testing/rule-tester.ts";

import { noModuleMockingRule } from "./no-module-mocking.ts";

const tester = new RuleTester({ languageOptions: { parserOptions: { lang: "ts" } } });
const error = { messageId: "moduleMock" };
const prototypeSpy = { messageId: "prototypeSpy" };
const prototypePatch = { messageId: "prototypePatch" };

tester.run("anti-slop/no-module-mocking", noModuleMockingRule, {
  valid: [
    "const store = new InMemoryUserStore();",
    "vi.spyOn(store, 'save');",
    "const vi = { mock() {} }; vi.mock();",
    "function test(jest: { mock(): void }) { jest.mock(); }",
    "import { vi as localVi } from './helpers'; localVi.mock('./module');",
    "import { mock } from 'bun:test'; const spy = mock(() => 1);",
    "import { mock } from './helpers'; mock.module('./user-store', () => ({}));",
    "const mock = { module() {} }; mock.module('./user-store');",
    "import { vi } from 'bun:test'; vi.fn();",
    "import { mock } from 'bun:test'; function setup(mock: { module(): void }) { mock.module(); }",
    "import { spyOn } from 'bun:test'; spyOn(repository, 'logSafe');",
    "import { spyOn } from 'bun:test'; spyOn(Repository, 'create');",
    "import { spyOn } from 'bun:test'; spyOn(repository.prototypes, 'logSafe');",
    "import { spyOn } from './helpers'; spyOn(Repository.prototype, 'logSafe');",
    "function spyOn(target: object, name: string) {} spyOn(Repository.prototype, 'logSafe');",
    "const vi = { spyOn() {} }; vi.spyOn(Repository.prototype, 'logSafe');",
    "const original = Repository.prototype.logSafe;",
    "const bound = Storage.prototype.upload.bind(storage);",
    "Object.getOwnPropertyNames(Provider.prototype);",
    "repository.logSafe = spy;",
    "Repository.prototype.logSafe === spy;",
  ],
  invalid: [
    { code: "vi.mock('./user-store');", errors: [error] },
    { code: "jest.mock('./user-store');", errors: [error] },
    { code: "vi['doMock']('./user-store');", errors: [error] },
    { code: "jest.unstable_mockModule('./user-store');", errors: [error] },
    { code: "import { vi } from 'vitest'; vi.mock('./user-store');", errors: [error] },
    {
      code: "import { vi as testApi } from 'vitest'; testApi.mock('./user-store');",
      errors: [error],
    },
    {
      code: "import { jest } from '@jest/globals'; jest.mock('./user-store');",
      errors: [error],
    },
    { code: "import { vi } from 'bun:test'; vi.mock('./user-store');", errors: [error] },
    {
      code: "import { vi as bunVi } from 'bun:test'; bunVi.mock('./user-store');",
      errors: [error],
    },
    { code: "import { jest } from 'bun:test'; jest.mock('./user-store');", errors: [error] },
    {
      code: "import { mock } from 'bun:test'; mock.module('./user-store', () => ({}));",
      errors: [error],
    },
    {
      code: "import { mock as bunMock } from 'bun:test'; bunMock['module']('./user-store', () => ({}));",
      errors: [error],
    },
    {
      code: "import { spyOn } from 'bun:test'; spyOn(Repository.prototype, 'logSafe');",
      errors: [prototypeSpy],
    },
    {
      code: "import { spyOn as spy } from 'bun:test'; spy(Repository.prototype, 'logSafe').mockReturnValue(1);",
      errors: [prototypeSpy],
    },
    {
      code: "import { spyOn } from 'bun:test'; spyOn(Repository['prototype'], 'logSafe');",
      errors: [prototypeSpy],
    },
    {
      code: "import { spyOn } from 'bun:test'; spyOn(db.Repository.prototype, 'logSafe');",
      errors: [prototypeSpy],
    },
    {
      code: "import { spyOn } from 'bun:test'; spyOn(Object.getPrototypeOf(repository), 'logSafe');",
      errors: [prototypeSpy],
    },
    {
      code: "import { vi } from 'vitest'; vi.spyOn(Repository.prototype, 'logSafe');",
      errors: [prototypeSpy],
    },
    { code: "vi.spyOn(Repository.prototype, 'logSafe');", errors: [prototypeSpy] },
    { code: "jest.spyOn(Repository.prototype, 'logSafe');", errors: [prototypeSpy] },
    {
      code: "import { jest } from 'bun:test'; jest.spyOn(Repository.prototype, 'logSafe');",
      errors: [prototypeSpy],
    },
    { code: "Repository.prototype.logSafe = spy;", errors: [prototypePatch] },
    { code: "Repository.prototype['logSafe'] = spy;", errors: [prototypePatch] },
    { code: "Repository.prototype = { logSafe: spy };", errors: [prototypePatch] },
    { code: "db.Repository.prototype.logSafe ??= spy;", errors: [prototypePatch] },
  ],
});
