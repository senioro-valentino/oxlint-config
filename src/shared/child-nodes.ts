import type { ESTree } from "@oxlint/plugins";

import { isObjectValue, isPrimitiveString } from "./runtime-checks.ts";

/** Oxlint's visitor keys: for each node type, the properties that hold its child nodes. */
export type VisitorKeys = Readonly<Record<string, readonly string[]>>;

function isNode(value: unknown): value is ESTree.Node {
  return isObjectValue(value) && "type" in value && isPrimitiveString(value.type);
}

/** The child nodes of `node` under its visitor keys, in key order; an array property gives its node members. */
export function childNodes(node: ESTree.Node, visitorKeys: VisitorKeys): ESTree.Node[] {
  return (visitorKeys[node.type] ?? []).flatMap((key) => {
    const value: unknown = Object.getOwnPropertyDescriptor(node, key)?.value;

    if (isNode(value)) return [value];

    return Array.isArray(value) ? value.filter(isNode) : [];
  });
}
