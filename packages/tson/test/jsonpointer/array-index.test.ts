import { describe, expect, it } from 'vitest';
import {
  isJsonPointerAfterLast,
  isJsonPointerArrayIndex,
  jsonPointerArrayIndex,
  jsonPointerTokens,
  parseJsonPointer,
  parseJsonPointerFragment,
} from '../../src/jsonpointer/index.js';

/** RFC 6901 section 4's `array-index` and its `-`, over a decoded token. */
describe('a token against an array', () => {
  it.each(['0', '1', '9', '10', '123456789', '99999999999999999999999'])(
    'is an array index where it is %j: 0, or digits not led by 0',
    (token) => {
      expect(isJsonPointerArrayIndex(token)).toBe(true);
    },
  );

  it.each([
    '',
    '00',
    '01',
    '-',
    '-1',
    '+1',
    '1.0',
    '1e3',
    ' 1',
    '1 ',
    '0x1',
    'a',
    '1a',
    // ARABIC-INDIC DIGIT ONE and FULLWIDTH DIGIT ONE: digits, and not of ASCII.
    '١',
    '１',
    '1١',
    // MATHEMATICAL BOLD DIGIT ONE, beyond the Basic Multilingual Plane.
    '\u{1d7cf}',
  ])('is no array index where it is %j, and has no value', (token) => {
    expect(isJsonPointerArrayIndex(token)).toBe(false);
    expect(jsonPointerArrayIndex(token)).toBeUndefined();
  });

  it('has a value from 0 to 2^53 - 1, and none past it', () => {
    expect(jsonPointerArrayIndex('0')).toBe(0);
    expect(jsonPointerArrayIndex('42')).toBe(42);
    expect(jsonPointerArrayIndex('999999999999999')).toBe(999999999999999);
    expect(jsonPointerArrayIndex('1000000000000000')).toBe(1000000000000000);
    expect(jsonPointerArrayIndex('9007199254740990')).toBe(9007199254740990);
    expect(jsonPointerArrayIndex('9007199254740991')).toBe(Number.MAX_SAFE_INTEGER);
    for (const past of [
      '9007199254740992',
      '9007199254740993',
      '9999999999999999',
      '10000000000000000',
      '99999999999999999',
      '9223372036854775808',
    ]) {
      expect(jsonPointerArrayIndex(past)).toBeUndefined();
      expect(isJsonPointerArrayIndex(past)).toBe(true);
    }
  });

  it('is the element after the last where it is a dash and nothing else', () => {
    expect(isJsonPointerAfterLast('-')).toBe(true);
    expect(isJsonPointerAfterLast('--')).toBe(false);
    expect(isJsonPointerAfterLast('')).toBe(false);
    expect(isJsonPointerAfterLast('~')).toBe(false);
    expect(isJsonPointerAfterLast('‐')).toBe(false);
    expect(isJsonPointerArrayIndex('-')).toBe(false);
  });

  it('is judged decoded: as a pointer holds it, and not as a text writes it', () => {
    expect(jsonPointerTokens(parseJsonPointer('/items/12/-'))).toEqual(['items', '12', '-']);
    expect(jsonPointerArrayIndex(jsonPointerTokens(parseJsonPointer('/items/12/-'))[1] ?? '')).toBe(
      12,
    );
    expect(
      jsonPointerArrayIndex(jsonPointerTokens(parseJsonPointerFragment('/%31'))[0] ?? ''),
    ).toBe(1);
  });

  it.each([undefined, null, 0, 12, ['1'], {}])('answers no for %j, which is no token', (value) => {
    const token = value as string;
    expect(isJsonPointerArrayIndex(token)).toBe(false);
    expect(jsonPointerArrayIndex(token)).toBeUndefined();
    expect(isJsonPointerAfterLast(token)).toBe(false);
  });
});
