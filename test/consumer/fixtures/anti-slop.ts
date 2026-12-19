// The anti-slop layer: a rule the layer turns on, and one the root config turns off.
export const doubledEvens = [1, 2, 3, 4].filter((value) => value % 2 === 0).map((value) => value * 2);

export function keyCount(value: object): number {
  return Object.keys(value).length;
}
