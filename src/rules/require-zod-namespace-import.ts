import { defineRule } from "@oxlint/plugins";

import { importedName } from "../shared/imports.ts";

/** The modules whose `z` export is the whole classic zod namespace as one object. */
const zodModules: ReadonlySet<string> = new Set(["zod", "@hono/zod-openapi"]);

/** Require `import * as z` from zod, so a bundler can drop the zod exports a module never reads. */
export const requireZodNamespaceImportRule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        'Disallow importing the `z` export or the default export from "zod" and "@hono/zod-openapi"; import the namespace with `import * as z from "zod"`.',
    },
    messages: {
      zExport:
        'The `z` export is one object that holds every zod export, so the bundle keeps all of zod. Write `import * as z from "zod"` instead.',
      defaultExport:
        'The default export is one object that holds every zod export, so the bundle keeps all of zod. Write `import * as z from "zod"` instead.',
    },
  },
  createOnce(context) {
    return {
      ImportDeclaration(node) {
        if (!zodModules.has(node.source.value)) return;

        for (const specifier of node.specifiers) {
          const name =
            specifier.type === "ImportDefaultSpecifier" ? "default" : importedName(specifier);

          if (name === "z") {
            context.report({ node: specifier, messageId: "zExport" });
          } else if (name === "default") {
            context.report({ node: specifier, messageId: "defaultExport" });
          }
        }
      },
    };
  },
});
