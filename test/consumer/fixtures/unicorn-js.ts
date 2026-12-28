// The unicornJs layer: one case for each rule from eslint-plugin-unicorn.
export const pattern = (name: string) => `\\d+${name}`;

export const has = (values: string[], wanted: string) => values.some((value) => value === wanted);
