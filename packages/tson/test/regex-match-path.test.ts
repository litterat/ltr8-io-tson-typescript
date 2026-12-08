import { describe, expect, it } from 'vitest';
import { parseRegex } from '../src/regex/index.js';

/**
 * A program is matched by sets of bits while its stopping instructions fit eight words of 32, in
 * one word without allocating, and by thread lists past that: each side of each boundary answers
 * alike, the accepting instruction landing on the last bit of a word included.
 * `regex-closure-stack.test.ts` compares the paths on random patterns.
 */
describe('the ways an I-Regexp program is matched', () => {
  it.each([1, 30, 31, 32, 33, 62, 63, 64, 65, 127, 128, 254, 255, 256, 257])(
    'a run of %i of one character matches its length only',
    (count) => {
      const regex = parseRegex(`a{${String(count)}}`);
      expect(regex.matches('a'.repeat(count))).toBe(true);
      expect(regex.matches('a'.repeat(count - 1))).toBe(false);
      expect(regex.matches('a'.repeat(count + 1))).toBe(false);
      expect(regex.matches(`${'a'.repeat(count - 1)}b`)).toBe(false);
    },
  );

  it.each([30, 31, 32, 62, 63, 64, 126, 127, 254, 255, 256])(
    'an optional tail of up to %i matches every length it allows',
    (count) => {
      const regex = parseRegex(`b[a-c]{0,${String(count)}}`);
      expect(regex.matches('')).toBe(false);
      for (let length = 0; length <= count; length++) {
        expect(regex.matches(`b${'c'.repeat(length)}`), `length ${String(length)}`).toBe(true);
      }
      expect(regex.matches(`b${'c'.repeat(count + 1)}`)).toBe(false);
    },
  );
});
