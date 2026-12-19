// Types for the fixtures, so type-aware rules see typed code: the bun:test functions they call and JSX elements.
declare module "bun:test" {
  interface Matchers<Actual> {
    toBe(expected: Actual): void;
  }

  interface TestFunction {
    (name: string, body: () => void): void;
    skip(name: string, body: () => void): void;
    todo(name: string): void;
  }

  export const test: TestFunction;

  export function expect<Actual>(actual: Actual): Matchers<Actual>;
}

declare namespace JSX {
  type Element = string;

  interface IntrinsicElements {
    button: { type?: "button" | "submit" | "reset"; children?: string };
  }
}
