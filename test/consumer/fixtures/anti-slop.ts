// The anti-slop layer: two rules the layer turns on, and one the root config turns off.
export const doubledEvens = [1, 2, 3, 4].filter((value) => value % 2 === 0).map((value) => value * 2);

export function keyCount(value: object): number {
  return Object.keys(value).length;
}

function parse(text: string, radix = 10): number {
  return Number.parseInt(text, radix);
}

export const parsed = ["1", "2"].map(parse);
