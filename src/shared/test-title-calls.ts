// The run-dir comment-only check imports this list too, so it must stay plain data with no imports.

/** The bun:test functions whose first argument is a test title. */
export const testTitleFunctions: readonly string[] = ["describe", "it", "test"];

/**
 * One call form of a bun:test title function: bare (`modifier` null), through one modifier (`it.skip("title")`), or
 * through a curried modifier that takes the title in a second call (`it.skipIf(c)("title")`).
 */
export interface TestTitleCallForm {
  modifier: string | null;
  curried: boolean;
}

/** Every call form whose first argument (of the second call, when curried) is the test title. */
export const testTitleCallForms: readonly TestTitleCallForm[] = [
  { modifier: null, curried: false },
  { modifier: "skip", curried: false },
  { modifier: "only", curried: false },
  { modifier: "todo", curried: false },
  { modifier: "failing", curried: false },
  { modifier: "if", curried: true },
  { modifier: "skipIf", curried: true },
  { modifier: "todoIf", curried: true },
  { modifier: "each", curried: true },
];
