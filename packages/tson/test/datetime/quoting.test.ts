import { describe, expect, it } from 'vitest';
import { parseDate } from '../../src/datetime/index.js';
import { quote, QUOTE_BOUND } from '../../src/datetime/quoting.js';

/**
 * One character of each escaped category -- Cc (U+0007, U+0085), Cf (U+200B, U+E0001), Zl, Zp
 * and Cs (a lone high and a lone low surrogate) -- then the Hangul fillers, which are Lo, and
 * U+00E9.
 */
const MIXED = '\u0007\u0085\u200b\u{E0001}\u2028\u2029\uD800\u115f\u3164\uffa0\uDC00é';

const QUOTED = '"\\u0007\\u0085\\u200B\\u{E0001}\\u2028\\u2029\\uD800\u115f\u3164\uffa0\\uDC00é"';

const ESCAPED_CATEGORY = /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}\p{Cs}]/u;

function messageOf(text: string): string {
  try {
    parseDate(text);
  } catch (error) {
    if (error instanceof Error) return error.message;
  }
  throw new Error(`${JSON.stringify(text)} was not refused`);
}

describe('a refused text quoted', () => {
  it('escapes each control, format, separator and surrogate, and writes all else as it is', () => {
    expect(quote(MIXED)).toBe(QUOTED);
    expect(messageOf(MIXED)).toContain(QUOTED);
    expect(messageOf(MIXED)).not.toMatch(ESCAPED_CATEGORY);
  });

  it('is bounded, so that a megabyte refused is no megabyte message', () => {
    const message = messageOf(`\u0007${'a'.repeat(1 << 20)}`);
    expect(message).toContain(`"\\u0007${'a'.repeat(QUOTE_BOUND - 1)}..."`);
    expect(message.length).toBeLessThan(400);
  });

  it('counts the bound in code points and cuts no pair', () => {
    expect(quote('a'.repeat(40))).toBe(`"${'a'.repeat(40)}"`);
    expect(quote(`${'a'.repeat(39)}\u{1F600}b`)).toBe(`"${'a'.repeat(39)}\u{1F600}..."`);
    // 45 code points of two units each: 40 of them, where a bound of units would quote 20.
    expect(quote('\u{1F600}'.repeat(45))).toBe(`"${'\u{1F600}'.repeat(40)}..."`);
    expect(quote('\u{1F600}'.repeat(40))).toBe(`"${'\u{1F600}'.repeat(40)}"`);
    expect(quote('"\\\'')).toBe('"\\u0022\\u005C\'"');
  });

  it('quotes a range of the text, and an octet as the character of its value', () => {
    expect(quote('xa\u0000by', 1, 4)).toBe('"a\\u0000b"');
    expect(quote(Uint8Array.of(0x61, 0x85, 0xe9, 0xff))).toBe('"a\\u0085éÿ"');
  });
});
