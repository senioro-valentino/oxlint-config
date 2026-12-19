// The bunTest layer: a jest-bun rule and the built-in no-restricted-properties; the sonarjs layer: a test-file rule.
import { expect, test } from "bun:test";

test.skip("adds two numbers", () => {
  expect(1 + 1).toBe(2);
});

test.todo("subtracts two numbers");
