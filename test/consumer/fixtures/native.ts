// The base layer: built-in rules on common patterns that have a shorter or safer form, one case for each.
import { sameValue } from "./base";
import { start } from "./base";

interface Item {
  name: string;
}

const PREFIX = /^item-/;

const ALLOWED = ["a", "b", "c"];

export const LIMIT = 100_00;

export const steps = [sameValue, start];

export const order = (names: string[]) => names.toSorted();

export const isItem = (text: string) => PREFIX.test(text);

export class Query {
  where(): Query {
    return this;
  }
}

export const code = (text: string) => text.charCodeAt(0);

export const allowed = (name: string) => ALLOWED.includes(name);

export const denied = (name: string) => !ALLOWED.includes(name);

export const copy = (item: Item): Item => JSON.parse(JSON.stringify(item));

export function run(action: () => void): void {
  try {
    action();
  } catch (problem) {
    throw new Error("The action failed.", { cause: problem });
  }
}

export const whole = (value: number) => value | 0;

export const open = (element: HTMLElement) => element.setAttribute("data-state", "open");

export const numbers = (values: string[]) => values.map((value) => Number(value));

export const present = (values: string[], wanted: string) =>
  values.find((value) => value.startsWith(wanted)) !== undefined;

async function main(): Promise<void> {
  await Promise.resolve();
}

main().catch(() => undefined);

export const renamed = (item: Item) => Object.assign({}, item, { name: "new" });

export const greet = (greeting = "hello", name: string) => `${greeting} ${name}`;
