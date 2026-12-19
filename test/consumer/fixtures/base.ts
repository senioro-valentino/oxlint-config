// The base layer: a built-in rule and a type-aware rule.
export function sameValue(left: number, right: string): boolean {
  return left == Number(right);
}

async function loadCount(): Promise<number> {
  await Promise.resolve();

  return 1;
}

export function start(): void {
  loadCount();
}
