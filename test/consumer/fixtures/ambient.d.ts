// Types for the fixtures, so type-aware rules see typed code: the test functions they call and JSX elements.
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

declare module "@playwright/test" {
  interface Locator {
    readonly text: string;
  }

  interface Page {
    goto(url: string): Promise<void>;
    waitForTimeout(milliseconds: number): Promise<void>;
    getByText(text: string): Locator;
  }

  interface LocatorMatchers {
    toBeVisible(): Promise<void>;
  }

  export function test(name: string, body: (fixtures: { page: Page }) => Promise<void>): void;

  export function expect(actual: Locator): LocatorMatchers;
}

declare namespace JSX {
  type Element = string;

  interface IntrinsicElements {
    button: { type?: "button" | "submit" | "reset"; children?: string };
  }
}
