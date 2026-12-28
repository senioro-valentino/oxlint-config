import { defineRule } from "@oxlint/plugins";

import type { ESTree } from "@oxlint/plugins";

function unwrapParentheses(type: ESTree.TSType): ESTree.TSType {
  let current = type;

  while (current.type === "TSParenthesizedType") current = current.typeAnnotation;

  return current;
}

/** The first `undefined` among a union's members, nested unions included; null when the type is no such union. */
function undefinedMember(type: ESTree.TSType): ESTree.TSType | null {
  const union = unwrapParentheses(type);

  if (union.type !== "TSUnionType") return null;

  for (const member of union.types) {
    const unwrapped = unwrapParentheses(member);

    const found = unwrapped.type === "TSUndefinedKeyword" ? unwrapped : undefinedMember(unwrapped);

    if (found !== null) return found;
  }

  return null;
}

/** Disallow `undefined` in the union type of an optional property; it reads the syntax only, so a type alias passes. */
export const noRedundantOptionalUndefinedRule = defineRule({
  meta: {
    type: "suggestion",
    docs: {
      description:
        "Disallow an explicit `undefined` in the union type of an optional property, which `?` already allows.",
    },
    messages: {
      redundantUndefined:
        "`?` already lets this property be undefined; remove `undefined` from its type.",
    },
  },
  createOnce(context) {
    const checkProperty = (node: ESTree.TSPropertySignature | ESTree.PropertyDefinition) => {
      if (node.optional !== true || !node.typeAnnotation) return;
      const member = undefinedMember(node.typeAnnotation.typeAnnotation);

      if (member !== null) context.report({ node: member, messageId: "redundantUndefined" });
    };

    return {
      TSPropertySignature: checkProperty,
      PropertyDefinition: checkProperty,
      TSAbstractPropertyDefinition: checkProperty,
    };
  },
});
