// Runtime probes without `typeof` (anti-slop/no-runtime-typeof) for the plugin's own inputs: rule options and ESTree
// values. The plugin keeps its own copy so that it depends on no other package for them.
import type { Options } from "@oxlint/plugins";

/** One rule option as oxlint passes it: a JSON value from the config, already checked against the rule schema. */
export type RuleOption = Options[number] | undefined;

/** The JSON object form of a rule option. */
export type RuleOptionObject = Exclude<Options[number], Options | string | number | boolean | null>;

/** A string primitive; a boxed `String` object is not one. */
export function isPrimitiveString(value: unknown): value is string {
  return Object.prototype.toString.call(value) === "[object String]" && Object(value) !== value;
}

/** A number primitive, NaN included; a boxed `Number` object is not one. */
export function isPrimitiveNumber(value: unknown): value is number {
  return Object.prototype.toString.call(value) === "[object Number]" && Object(value) !== value;
}

/** A boolean primitive; a boxed `Boolean` object is not one. */
export function isPrimitiveBoolean(value: unknown): value is boolean {
  return Object.prototype.toString.call(value) === "[object Boolean]" && Object(value) !== value;
}

/**
 * Any object, arrays and functions included: the values `Object(value)` returns unchanged. It matches the
 * `typeof value === "object" && value !== null` test only where the value cannot be a function, as for ESTree nodes.
 */
export function isObjectValue(value: unknown): value is object {
  return Object(value) === value;
}

/** A rule option that is a JSON object: not absent, null, an array or a primitive. */
export function isOptionObject(option: RuleOption): option is RuleOptionObject {
  return Object(option) === option && !Array.isArray(option);
}
