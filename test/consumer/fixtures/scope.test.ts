// A test case: the rules relaxed in test cases report nothing here. tests/helper.ts holds the same code and has
// reports.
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
