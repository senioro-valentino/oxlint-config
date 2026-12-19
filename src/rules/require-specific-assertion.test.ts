import { RuleTester } from "../testing/rule-tester.ts";

import { requireSpecificAssertionRule } from "./require-specific-assertion.ts";

const tester = new RuleTester({ languageOptions: { parserOptions: { lang: "ts" } } });
const booleanWrapped = { messageId: "booleanWrapped" };
const keyOnly = { messageId: "keyOnly" };
const anyValue = { messageId: "anyValue" };
const anyError = { messageId: "anyError" };
const nonEmptyCount = { messageId: "nonEmptyCount" };
const bunExpect = "import { expect } from 'bun:test';";

tester.run("anti-slop/require-specific-assertion", requireSpecificAssertionRule, {
  valid: [
    `${bunExpect} expect(new Set(['a'])).toContain('a');`,
    `${bunExpect} expect(list).toContain('a');`,
    `${bunExpect} expect(name).toStartWith('pre');`,
    `${bunExpect} expect(isReady).toBe(true);`,
    `${bunExpect} expect(parse(input)).toBe(false);`,
    `${bunExpect} expect(a ?? b).toBe(true);`,
    `${bunExpect} expect(a + b).toBe(3);`,
    `${bunExpect} expect(list.includes('a')).toEqual(['a']);`,
    `${bunExpect} expect(-count).toBe(true);`,
    "import { expect } from './helpers'; expect(list.includes('a')).toBe(true);",
    "const expect = (value: unknown) => ({ toBe() {} }); expect(a === b).toBe(true);",
    `${bunExpect} expect(body).toHaveProperty('id', 'p1');`,
    `${bunExpect} expect(body).not.toHaveProperty('secret');`,
    `${bunExpect} expect(row).toEqual({ id: expect.any(String), at: expect.any(Number) });`,
    `${bunExpect} expect(row).toEqual({ id: 'p1' });`,
    "import { expect } from './helpers'; expect.anything();",
    `${bunExpect} expect(() => run()).toThrow(ConflictError);`,
    `${bunExpect} await expect(run()).rejects.toThrow(ConflictError);`,
    `${bunExpect} expect(() => run()).toThrow('boom');`,
    `${bunExpect} expect(() => run()).not.toThrow(Error);`,
    `${bunExpect} expect(error).toBeInstanceOf(TypeError);`,
    `${bunExpect} expect(list).toHaveLength(2);`,
    `${bunExpect} expect(list.length).toBeGreaterThan(1);`,
    `${bunExpect} expect(list.length).toBeGreaterThanOrEqual(2);`,
    `${bunExpect} expect(list.length).not.toBeGreaterThan(0);`,
    `${bunExpect} expect(total).toBeGreaterThan(0);`,
    `${bunExpect} expect(list.length).toBe(true);`,
  ],
  invalid: [
    { code: `${bunExpect} expect(list.includes('a')).toBe(true);`, errors: [booleanWrapped] },
    { code: `${bunExpect} expect(map.has('a')).toEqual(false);`, errors: [booleanWrapped] },
    {
      code: `${bunExpect} expect(rows.every((row) => row.ok)).toStrictEqual(true);`,
      errors: [booleanWrapped],
    },
    { code: `${bunExpect} expect(Array.isArray(body)).toBe(true);`, errors: [booleanWrapped] },
    {
      code: `${bunExpect} expect(Object.hasOwn(body, 'id')).toBe(true);`,
      errors: [booleanWrapped],
    },
    { code: `${bunExpect} expect(/^v\\d/.test(tag)).toBe(true);`, errors: [booleanWrapped] },
    {
      code: `${bunExpect} expect(list?.some((item) => item.ok)).toBe(true);`,
      errors: [booleanWrapped],
    },
    { code: `${bunExpect} expect('id' in body).toBe(true);`, errors: [booleanWrapped] },
    {
      code: `${bunExpect} expect(error instanceof ApiError).toBe(true);`,
      errors: [booleanWrapped],
    },
    { code: `${bunExpect} expect(elapsed < 100).toBe(true);`, errors: [booleanWrapped] },
    { code: `${bunExpect} expect(status === 200).toBe(true);`, errors: [booleanWrapped] },
    { code: `${bunExpect} expect(elapsed <= 100).toBe(true);`, errors: [booleanWrapped] },
    { code: `${bunExpect} expect(count >= 2).toBe(true);`, errors: [booleanWrapped] },
    { code: `${bunExpect} expect(status == 200).toBe(true);`, errors: [booleanWrapped] },
    { code: `${bunExpect} expect(status != 404).toBe(true);`, errors: [booleanWrapped] },
    { code: `${bunExpect} expect(status !== 500).toBe(true);`, errors: [booleanWrapped] },
    { code: `${bunExpect} expect(a && b).toBe(true);`, errors: [booleanWrapped] },
    { code: `${bunExpect} expect(a || b).toBe(false);`, errors: [booleanWrapped] },
    { code: `${bunExpect} expect(!done).toBe(true);`, errors: [booleanWrapped] },
    { code: `${bunExpect} expect(list.includes('a')).not.toBe(true);`, errors: [booleanWrapped] },
    {
      code: `${bunExpect} expect(name['startsWith']('pre')).toBe(true);`,
      errors: [booleanWrapped],
    },
    {
      code: "import { expect as check } from 'bun:test'; check(a > b).toBe(true);",
      errors: [booleanWrapped],
    },
    {
      code: "import { expect } from 'vitest'; expect(list.includes('a')).toBe(true);",
      errors: [booleanWrapped],
    },
    {
      code: "import { expect } from '@playwright/test'; expect(text.endsWith('.')).toBe(true);",
      errors: [booleanWrapped],
    },
    { code: `${bunExpect} expect(body).toHaveProperty('id');`, errors: [keyOnly] },
    { code: `${bunExpect} expect(body).toHaveProperty(['a', 'b']);`, errors: [keyOnly] },
    {
      code: "import { expect } from 'vitest'; expect(body).toHaveProperty('id');",
      errors: [keyOnly],
    },
    { code: `${bunExpect} await expect(load()).resolves.toHaveProperty('id');`, errors: [keyOnly] },
    { code: `${bunExpect} expect(row).toEqual({ id: expect.anything() });`, errors: [anyValue] },
    { code: `${bunExpect} expect(row).toEqual({ meta: expect.any(Object) });`, errors: [anyValue] },
    {
      code: `${bunExpect} expect(handler).toHaveBeenCalledWith(expect.any(Function));`,
      errors: [anyValue],
    },
    {
      code: "import { expect } from 'vitest'; expect(row).toEqual(expect.anything());",
      errors: [anyValue],
    },
    { code: `${bunExpect} expect(() => run()).toThrow(Error);`, errors: [anyError] },
    { code: `${bunExpect} expect(() => run()).toThrowError(Error);`, errors: [anyError] },
    { code: `${bunExpect} await expect(run()).rejects.toThrow(Error);`, errors: [anyError] },
    { code: `${bunExpect} expect(error).toBeInstanceOf(Error);`, errors: [anyError] },
    {
      code: "import { expect } from 'vitest'; expect(error).toBeInstanceOf(Error);",
      errors: [anyError],
    },
    { code: `${bunExpect} expect(list.length).toBeGreaterThan(0);`, errors: [nonEmptyCount] },
    { code: `${bunExpect} expect(set.size).toBeGreaterThanOrEqual(1);`, errors: [nonEmptyCount] },
    {
      code: `${bunExpect} expect(body.items?.length).toBeGreaterThan(0);`,
      errors: [nonEmptyCount],
    },
    {
      code: "import { expect } from 'vitest'; expect(rows.length).toBeGreaterThan(0);",
      errors: [nonEmptyCount],
    },
    {
      code: `${bunExpect} expect(list.includes('a')).toBe(true); expect(body).toHaveProperty('id');`,
      errors: [booleanWrapped, keyOnly],
    },
  ],
});
