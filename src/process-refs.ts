// The process-reference matcher the two no-process-refs rules use, for a script that checks text oxlint does not read,
// such as commit messages. It loads no plugin module and imports no package at runtime.
import { compileExtraPatterns, refMatches } from "./shared/process-refs.ts";

import type { RefMatch } from "./shared/process-refs.ts";

/** One process reference found in a text: the matched text `ref`, at the offset `index`. */
export type { RefMatch as ProcessRef } from "./shared/process-refs.ts";

/** What a matcher looks for beside the default patterns. */
export interface ProcessRefMatcherOptions {
  /** Regex sources, compiled with the flags `gu`: the same list the rules take as their `extraPatterns` option. */
  extraPatterns?: readonly string[];
}

/**
 * A function that lists the process references in a text, as the no-process-refs rules find them with the same
 * `extraPatterns`. The patterns compile once: create one matcher and call it for each text. A source that is not a
 * valid regular expression throws.
 */
export function createProcessRefMatcher(
  options: ProcessRefMatcherOptions = {},
): (text: string) => RefMatch[] {
  const extraPatterns = compileExtraPatterns(options.extraPatterns ?? []);

  return (text) => refMatches(text, extraPatterns);
}
