import { existsSync } from "node:fs";
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path";

import { defineRule } from "@oxlint/plugins";

import type { Comment, Context, Location } from "@oxlint/plugins";

import { isOptionObject, isPrimitiveNumber, isPrimitiveString } from "../shared/runtime-checks.ts";

import type { RuleOption } from "../shared/runtime-checks.ts";

/** One allowlist class: the rules it may disable and the root-relative path globs where it may do so. */
interface AllowClass {
  rules: readonly string[];
  paths: readonly RegExp[];
}

interface Settings {
  minReasonWords: number;
  /** The file or folder that marks the root of the allow paths; null when they resolve from cwd. */
  rootMarker: string | null;
  allow: readonly AllowClass[];
}

/** A parsed `oxlint-*` or `eslint-*` directive comment. */
interface Directive {
  /** The directive as written, e.g. `eslint-disable`. */
  keyword: string;
  /** `disable-next-line`, `disable-line`, `disable` or `enable`. */
  form: string;
  rules: string[];
  reason: string | null;
}

const selfName = "anti-slop/require-disable-reason";
const defaultMinReasonWords = 4;

const lineForms: ReadonlySet<string> = new Set(["disable-line", "disable-next-line"]);

const directivePattern =
  /^\s*((?:oxlint|eslint)-(disable-next-line|disable-line|disable|enable))(?=\s|$)/;

const reasonSeparator = /\s--(?:\s|$)/;

/** The nearest folder, from `dir` upwards, that holds `marker`; null when none does. */
function markedFolder(dir: string, marker: string): string | null {
  if (existsSync(join(dir, marker))) return dir;
  const parent = dirname(dir);

  return parent === dir ? null : markedFolder(parent, marker);
}

/**
 * The linted file's path with `/` separators, relative to the nearest folder above it that holds `rootMarker`. Without
 * a marker, or when no folder holds it, the path is relative to `cwd`, the directory oxlint runs from.
 */
function allowPath(filename: string, cwd: string, rootMarker: string | null): string {
  const absolute = isAbsolute(filename) ? filename : resolve(cwd, filename);
  const marked = rootMarker === null ? null : markedFolder(dirname(absolute), rootMarker);

  return relative(marked ?? cwd, absolute)
    .split(sep)
    .join("/");
}

/** `**` crosses directories, `*` and `?` stay inside one path segment; the glob must match the whole path. */
function globToRegExp(glob: string): RegExp {
  let pattern = "";

  for (let i = 0; i < glob.length; i++) {
    const char = glob.charAt(i);

    if (char === "*" && glob[i + 1] === "*") {
      const slashAfter = glob[i + 2] === "/";
      pattern += slashAfter ? "(?:.*/)?" : ".*";
      i += slashAfter ? 2 : 1;
    } else if (char === "*") {
      pattern += "[^/]*";
    } else if (char === "?") {
      pattern += "[^/]";
    } else {
      pattern += char.replace(/[.+^${}()|[\]\\]/g, "\\$&");
    }
  }

  return new RegExp(`^${pattern}$`);
}

/** The bare rule name: `eslint/no-console` and `no-console` name the same rule. */
function normalizeRule(rule: string): string {
  return rule.startsWith("eslint/") ? rule.slice("eslint/".length) : rule;
}

function stringList(value: RuleOption): string[] {
  return Array.isArray(value) ? value.filter(isPrimitiveString) : [];
}

function parseAllowClass(entry: RuleOption): AllowClass | null {
  if (!isOptionObject(entry)) return null;
  const rules = "rules" in entry ? stringList(entry.rules).map(normalizeRule) : [];
  const paths = "paths" in entry ? stringList(entry.paths).map(globToRegExp) : [];

  return { rules, paths };
}

function parseSettings(option: RuleOption): Settings {
  if (!isOptionObject(option)) {
    return { minReasonWords: defaultMinReasonWords, rootMarker: null, allow: [] };
  }

  const minReasonWords =
    "minReasonWords" in option && isPrimitiveNumber(option.minReasonWords)
      ? option.minReasonWords
      : defaultMinReasonWords;

  const rootMarker =
    "rootMarker" in option && isPrimitiveString(option.rootMarker) ? option.rootMarker : null;

  const entries = "allow" in option && Array.isArray(option.allow) ? option.allow : [];
  const allow = entries.map(parseAllowClass).filter((entry): entry is AllowClass => entry !== null);

  return { minReasonWords, rootMarker, allow };
}

/** The directive in a comment's text, or null when the comment is not a lint directive. */
function parseDirective(comment: Comment): Directive | null {
  if (comment.type !== "Line" && comment.type !== "Block") return null;
  const match = directivePattern.exec(comment.value);

  if (match === null) return null;
  const [prefix, keyword, form] = match;

  if (keyword === undefined || form === undefined) return null;
  const rest = comment.value.slice(prefix.length);
  const separator = reasonSeparator.exec(rest);
  const ruleText = separator === null ? rest : rest.slice(0, separator.index);

  const reason =
    separator === null ? null : rest.slice(separator.index + separator[0].length).trim();

  const rules = ruleText.split(/[\s,]+/).filter((rule) => rule !== "");

  return { keyword, form, rules, reason };
}

function wordCount(text: string): number {
  return text.split(/\s+/).filter((word) => word !== "").length;
}

/** Report a line directive that names no rule, this rule, or a rule no class allows at `path`. */
function checkRules(
  context: Context,
  loc: Location,
  rules: readonly string[],
  path: string,
  allowedHere: readonly AllowClass[],
): void {
  if (rules.length === 0) context.report({ loc, messageId: "missingRule" });

  for (const rule of rules) {
    const name = normalizeRule(rule);

    if (name === selfName) {
      context.report({ loc, messageId: "selfReference" });
    } else if (!allowedHere.some((entry) => entry.rules.includes(name))) {
      context.report({ loc, messageId: "notAllowed", data: { rule, path } });
    }
  }
}

/** Report a line directive whose reason is missing or shorter than `minReasonWords`. */
function checkReason(
  context: Context,
  loc: Location,
  reason: string | null,
  minReasonWords: number,
): void {
  if (reason === null || reason === "") {
    context.report({ loc, messageId: "missingReason", data: { min: String(minReasonWords) } });
  } else if (wordCount(reason) < minReasonWords) {
    const count = String(wordCount(reason));
    context.report({ loc, messageId: "shortReason", data: { count, min: String(minReasonWords) } });
  }
}

/** Require every disable to be a line form that names allowlisted rules for this path and gives a real reason. */
export const requireDisableReasonRule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Require `oxlint-disable-next-line <rule> -- <reason>` disables whose rules an allowlist class covers at this path.",
    },
    messages: {
      rangeForm:
        "`{{keyword}}` is a range or file-level directive. Disable one line with `oxlint-disable-next-line <rule> -- <reason>`.",
      missingRule: "Name the rule this directive disables.",
      selfReference: "`anti-slop/require-disable-reason` cannot be disabled.",
      notAllowed:
        "No allowlist class lets `{{rule}}` be disabled in `{{path}}`. Fix the code, or add a class with its exact paths to the rule options.",
      missingReason: "Add ` -- <reason>` of at least {{min}} words: why the rule is wrong here.",
      shortReason:
        "The reason has {{count}} words; write at least {{min}}: why the rule is wrong here.",
    },
    schema: [
      {
        type: "object",
        properties: {
          minReasonWords: { type: "integer", minimum: 1 },
          rootMarker: { type: "string", minLength: 1 },
          allow: {
            type: "array",
            items: {
              type: "object",
              properties: {
                class: { type: "string" },
                description: { type: "string" },
                rules: { type: "array", items: { type: "string" } },
                paths: { type: "array", items: { type: "string" } },
              },
              required: ["class", "rules", "paths"],
              additionalProperties: false,
            },
          },
        },
        additionalProperties: false,
      },
    ],
    defaultOptions: [{ minReasonWords: defaultMinReasonWords, allow: [] }],
  },
  createOnce(context) {
    return {
      Program() {
        const settings = parseSettings(context.options[0]);
        const path = allowPath(context.filename, context.cwd, settings.rootMarker);

        const allowedHere = settings.allow.filter((entry) =>
          entry.paths.some((glob) => glob.test(path)),
        );

        for (const comment of context.sourceCode.getAllComments()) {
          const directive = parseDirective(comment);

          if (directive === null) continue;
          const loc = comment.loc;

          if (!lineForms.has(directive.form)) {
            context.report({ loc, messageId: "rangeForm", data: { keyword: directive.keyword } });
            continue;
          }

          checkRules(context, loc, directive.rules, path, allowedHere);
          checkReason(context, loc, directive.reason, settings.minReasonWords);
        }
      },
    };
  },
});
