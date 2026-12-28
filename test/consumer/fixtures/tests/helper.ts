// A test helper: rules relaxed in test cases report here. It holds the same code as scope.test.ts, which has no report.
// Every fixture under the test globs imports a test library: if the first one oxlint checks did not,
// sonarjs/no-trivial-assertions would report nothing in the whole run.
import { expect } from "bun:test";

export const order = (names: string[]) => names.toSorted();

export const pattern = (name: string) => `\\d+${name}`;

export const HOST = "192.168.12.42";

export const size = (small: boolean, large: boolean) => (small ? "small" : large ? "large" : "medium");

export function label(options = { text: "none", bold: false }): string {
  return options.bold ? `**${options.text}**` : options.text;
}

export function expectOrder(names: string[], first: string): void {
  expect(order(names)[0]).toBe(first);
}
