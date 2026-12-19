// The sonarjs layer: a rule from eslint-plugin-sonarjs.
export function label(code: number): string {
  switch (code) {
    case 1:
      return "one";
    default:
      return "other";
  }
}
