import { isOptionObject, isPrimitiveString } from "./runtime-checks.ts";

import type { RuleOption } from "./runtime-checks.ts";

/** Work-stage words; any of them followed by a number, after a space or a hyphen, is a process ID. */
export const stageWords: readonly string[] = ["phase", "wave", "slice"];

const stageWordGroup = `(?:${stageWords.join("|")})`;

/**
 * Process references a comment or test title must not carry: revisions, work stages with a number and changelog
 * wording. `#<issue>` references, versions and dates do not match.
 */
const processRefPatterns: readonly RegExp[] = [
  /\brev-\d+\b/gi,
  new RegExp(String.raw`\b${stageWordGroup}\s+\d+\b`, "gi"),
  // The hyphen form takes its slug along (`initiate-race`); `phase-locked` and `slice-of-3` have no number.
  new RegExp(String.raw`\b${stageWordGroup}-\d+\b(?:-[a-z][a-z\d]*)*`, "gi"),
  /\b(?:changed from|per review|formerly|was renamed|no longer uses?)\b/gi,
];

/** The JSON schema of the `extraPatterns` option: regular expressions for a project's own process IDs. */
export const extraPatternsSchema = { type: "array", items: { type: "string" } } as const;

/** Each regex source compiled with the flags `gu`; a source that is not a valid regular expression throws. */
export function compileExtraPatterns(sources: readonly string[]): RegExp[] {
  return sources.map((source) => new RegExp(source, "gu"));
}

/**
 * The compiled `extraPatterns` of a rule's first option; none when the option is absent. An entry that is not a valid
 * regular expression throws, so the lint run fails instead of skipping it.
 */
export function readExtraPatterns(option: RuleOption): RegExp[] {
  if (!isOptionObject(option)) return [];
  const patterns = option["extraPatterns"];

  if (!Array.isArray(patterns)) return [];

  return compileExtraPatterns(patterns.filter((pattern) => isPrimitiveString(pattern)));
}

/** One process reference found in a text, at `index`. */
export interface RefMatch {
  index: number;
  ref: string;
}

function patternMatches(text: string, patterns: readonly RegExp[]): RefMatch[] {
  return patterns.flatMap((pattern) =>
    [...text.matchAll(pattern)].map((match) => ({ index: match.index, ref: match[0] })),
  );
}

/**
 * Matches of the default patterns and `extraPatterns` in the text, earliest first; a match that overlaps an earlier or
 * longer one is dropped.
 */
export function refMatches(text: string, extraPatterns: readonly RegExp[]): RefMatch[] {
  const all = [
    ...patternMatches(text, processRefPatterns),
    ...patternMatches(text, extraPatterns),
  ].toSorted((a, b) => a.index - b.index || b.ref.length - a.ref.length);

  const kept: RefMatch[] = [];
  let end = 0;

  for (const match of all) {
    if (match.index < end) continue;
    kept.push(match);
    end = match.index + match.ref.length;
  }

  return kept;
}
