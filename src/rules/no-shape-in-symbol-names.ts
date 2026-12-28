import { defineRule } from "@oxlint/plugins";

import type { ESTree } from "@oxlint/plugins";

const forbiddenTerm = "shape";

function containsForbiddenTerm(name: string): boolean {
  return name.toLowerCase().includes(forbiddenTerm);
}

/** Whether an identifier names a member or export another value owns: this file cannot rename it. */
function isBorrowedName(node: ESTree.Node): boolean {
  const parent = node.parent;

  if (parent === null) return false;

  if (parent.type === "MemberExpression") return parent.property === node && !parent.computed;

  if (parent.type === "ImportSpecifier") return parent.imported === node;

  return parent.type === "Property" && parent.key === node && !parent.computed;
}

/** Ban the case-insensitive substring "shape" in the symbol names a file declares or uses. */
export const noShapeInSymbolNamesRule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        'Disallow the case-insensitive substring "shape" in JavaScript, TypeScript, private and JSX symbol names.',
    },
    messages: {
      forbiddenSymbolName:
        'Rename symbol "{{name}}" for its domain role; "shape" describes structure rather than ownership.',
    },
  },
  createOnce(context) {
    const reportForbiddenName = (node: ESTree.Node & { name: string }) => {
      if (!containsForbiddenTerm(node.name) || isBorrowedName(node)) return;
      context.report({ node, messageId: "forbiddenSymbolName", data: { name: node.name } });
    };

    return {
      Identifier: reportForbiddenName,
      PrivateIdentifier: reportForbiddenName,
      JSXIdentifier: reportForbiddenName,
    };
  },
});
