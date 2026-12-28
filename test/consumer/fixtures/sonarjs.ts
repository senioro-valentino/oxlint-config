// The sonarjs layer: one case per eslint-plugin-sonarjs rule, so a rule that goes silent after an update is seen.
export function label(code: number): string {
  switch (code) {
    case 1:
      return "one";
    default:
      return "other";
  }
}

export function area(width: number, height: number): number {
  const padded = width + 2;
  const total = padded * height;

  return total - padded;
}

export function price(width: number, height: number): number {
  const padded = width + 2;
  const total = padded * height;

  return total - padded;
}

export function doubled(value: number): number {
  const result = value * 2;

  return result;
}

export function isLarge(value: number): boolean {
  if (value > 100) {
    return true;
  }

  return false;
}

export function isOpen(open: boolean): boolean {
  return open == true;
}

export function start(run: () => void): void {
  try {
    run();
  } catch (error) {
    throw error;
  }
}

export function size(small: boolean, large: boolean): string {
  return small ? "small" : large ? "large" : "medium";
}

export function title(name: string, suffix: string): string {
  return `Item ${name ? `${name} ${suffix}` : "none"}`;
}

export function limit(value: number): number {
  if (value > 10) {
    return 3;
  }

  if (value > 5) {
    return 3;
  }

  return 3;
}

export function next(value: number): number {
  let last = 0;
  const following = (last = value) + 1;

  return last + following;
}

export function deepTotal(values: number[]): number {
  let total = 0;

  for (const value of values) {
    if (value > 1) {
      if (value > 2) {
        if (value > 3) {
          if (value > 4) {
            if (value > 5) {
              total += value;
            }
          }
        }
      }
    }
  }

  return total;
}

// TODO: handle an empty list.
export const compile = (body: string) => new Function(body);

export const differs = (left: number, right: number) => !(left === right);

export function countPairs(values: number[]): number {
  let total = 0;
  let other = 0;

  for (let index = 0; index < values.length; other += 1) {
    index += 1;
    total += other;
  }

  for (let index = 0; index < values.length; index += 1) {
    if (total > 3) index = values.length;
    total += 1;
  }

  return total;
}

export const settled = () =>
  new Promise<number>((resolve) => {
    resolve(1);
  });

function log(text: string): void {
  console.warn(text);
}

export function logged(): void {
  const result = log("saved");

  return result;
}

export const three = [1, 2].reduce((total, value) => total + value);

export const DATE =
  /^(?:(?:31(\/|-|\.)(?:0?[13578]|1[02]))\1|(?:(?:29|30)(\/|-|\.)(?:0?[13-9]|1[0-2])\2))(?:(?:1[6-9]|[2-9]\d)?\d{2})$/;

export const ANCHORED = /^a|b|c$/;

export const SLOW = /(a+)+$/;

export const trimEnd = (text: string) => text.replace(/\s+$/, "");

export const LETTERS = /[aba]/;

export const DIGITS = /[0-9]{1,}/;

export const HOST = "192.168.12.42";

export const nest = () => () => () => () => () => 1;
