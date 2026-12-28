/** The files that hold test cases. A rule that is noisy in test data is relaxed here only, so test helpers keep it. */
export const testCaseFiles = ["**/*.test.ts", "**/*.test.tsx", "**/*.spec.ts", "**/*.spec.tsx"];

/** Every test file: the test cases, and the helpers in the test folders. */
export const testFiles = [...testCaseFiles, "**/__tests__/**", "**/tests/**"];
