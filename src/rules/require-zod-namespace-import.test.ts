import { RuleTester } from "../testing/rule-tester.ts";

import { requireZodNamespaceImportRule } from "./require-zod-namespace-import.ts";

const tester = new RuleTester({ languageOptions: { parserOptions: { lang: "ts" } } });
const zExport = { messageId: "zExport" };
const defaultExport = { messageId: "defaultExport" };

tester.run("anti-slop/require-zod-namespace-import", requireZodNamespaceImportRule, {
  valid: [
    'import * as z from "zod";',
    'import type * as z from "zod";',
    'import { ZodError, ZodType } from "zod";',
    'import type { ZodSafeParseResult, ZodType } from "zod";',
    'import { OpenAPIHono, createRoute } from "@hono/zod-openapi";',
    'import type { RouteConfig } from "@hono/zod-openapi";',
    'import "zod";',
    'export * as z from "zod";',
    { name: "z from another zod entry", code: 'import { z } from "zod/mini";' },
    { name: "z from a local module", code: 'import { z } from "./schema.ts";' },
    { name: "the default export of another module", code: 'import zod from "./schema.ts";' },
  ],
  invalid: [
    { name: "z from zod", code: 'import { z } from "zod";', errors: [zExport] },
    {
      name: "z from @hono/zod-openapi",
      code: 'import { z } from "@hono/zod-openapi";',
      errors: [zExport],
    },
    { name: "type-only z from zod", code: 'import type { z } from "zod";', errors: [zExport] },
    {
      name: "type-only z from @hono/zod-openapi",
      code: 'import type { z } from "@hono/zod-openapi";',
      errors: [zExport],
    },
    { name: "inline type z", code: 'import { type z } from "zod";', errors: [zExport] },
    { name: "renamed z", code: 'import { z as zod } from "zod";', errors: [zExport] },
    {
      name: "z beside an allowed name",
      code: 'import { ZodError, z } from "zod";',
      errors: [zExport],
    },
    { name: "default import from zod", code: 'import zod from "zod";', errors: [defaultExport] },
    {
      name: "default import from @hono/zod-openapi",
      code: 'import zod from "@hono/zod-openapi";',
      errors: [defaultExport],
    },
    {
      name: "default as a named import",
      code: 'import { default as zod } from "zod";',
      errors: [defaultExport],
    },
    {
      name: "default and z together",
      code: 'import zod, { z } from "zod";',
      errors: [defaultExport, zExport],
    },
  ],
});
