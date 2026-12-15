import { describe, expect, it } from 'vitest';
import {
  codePointBefore,
  codePointOfPair,
  isScalarValue,
  nextCodePointIndex,
  previousCodePointIndex,
  utf16LengthOf,
  utf8LengthOf,
} from '../../src/unicode-units/codePoints.js';
import { codePointAt, loneSurrogateIndex } from '../../src/unicode-units/index.js';
import { isHighSurrogate, isLowSurrogate, isSurrogate } from '../../src/unicode-units/sequences.js';
import { isLoneSurrogateAt } from '../../src/unicode-units/utf16.js';

describe('surrogates and scalar values', () => {
  it('names each half by its range', () => {
    expect([0xd7ff, 0xd800, 0xdbff, 0xdc00].map(isHighSurrogate)).toEqual([
      false,
      true,
      true,
      false,
    ]);
    expect([0xdbff, 0xdc00, 0xdfff, 0xe000].map(isLowSurrogate)).toEqual([
      false,
      true,
      true,
      false,
    ]);
    expect([0xd7ff, 0xd800, 0xdfff, 0xe000].map(isSurrogate)).toEqual([false, true, true, false]);
  });

  it('holds a scalar value to an integer of U+0000 to U+10FFFF and no surrogate', () => {
    expect([0, 0x41, 0xd7ff, 0xe000, 0x10ffff].every(isScalarValue)).toBe(true);
    expect([-1, 0xd800, 0xdfff, 0x110000, 1.5, Number.NaN].some(isScalarValue)).toBe(false);
  });

  it('makes a code point of a pair, and refuses what is not one', () => {
    expect(codePointOfPair(0xd83d, 0xde00)).toBe(0x1f600);
    expect(codePointOfPair(0xdbff, 0xdfff)).toBe(0x10ffff);
    expect(() => codePointOfPair(0x41, 0x42)).toThrow(RangeError);
    expect(() => codePointOfPair(0xdc00, 0xd800)).toThrow(RangeError);
  });

  it('counts the units and the bytes of a code point, and refuses what is not one', () => {
    expect([0x41, 0xffff, 0x10000].map(utf16LengthOf)).toEqual([1, 1, 2]);
    expect([0x7f, 0x80, 0x7ff, 0x800, 0xd800, 0xffff, 0x10000].map(utf8LengthOf)).toEqual([
      1, 2, 2, 3, 3, 3, 4,
    ]);
    for (const bad of [-1, 0x110000, 1.5]) {
      expect(() => utf16LengthOf(bad)).toThrow(RangeError);
      expect(() => utf8LengthOf(bad)).toThrow(RangeError);
    }
  });
});

describe('an unpaired surrogate', () => {
  const TEXT = 'a\u{1F600}\uD800b\uDC00\uDBFF';

  it('is found where it is no half of a pair', () => {
    const at = Array.from({ length: TEXT.length }, (_, i) => i);
    expect(at.filter((i) => isLoneSurrogateAt(TEXT, i))).toEqual([3, 5, 6]);
    expect(isLoneSurrogateAt(TEXT, 99)).toBe(false);
    expect(loneSurrogateIndex(TEXT)).toBe(3);
    expect(loneSurrogateIndex(TEXT, 4)).toBe(5);
    expect(loneSurrogateIndex(TEXT, 0, 3)).toBe(-1);
    expect(loneSurrogateIndex(TEXT, 0, 2)).toBe(1);
    expect(loneSurrogateIndex('\u{1F600}', 1)).toBe(1);
    expect(loneSurrogateIndex('')).toBe(-1);
    expect(() => loneSurrogateIndex(TEXT, 0, 99)).toThrow(RangeError);
  });
});

describe('reading and stepping by code points', () => {
  const TEXT = 'a\u{1F600}\uDC00\uD800';

  it('reads the code point at an index, a pair only within the range', () => {
    expect([0, 1, 2, 3, 4].map((i) => codePointAt(TEXT, i))).toEqual([
      0x61, 0x1f600, 0xde00, 0xdc00, 0xd800,
    ]);
    expect(codePointAt(TEXT, 1, 2)).toBe(0xd83d);
    expect(() => codePointAt(TEXT, 5)).toThrow(RangeError);
    expect(() => codePointAt(TEXT, 1, 1)).toThrow(RangeError);
  });

  it('reads the code point before an index, a pair only within the range', () => {
    expect([1, 2, 3, 4, 5].map((i) => codePointBefore(TEXT, i))).toEqual([
      0x61, 0xd83d, 0x1f600, 0xdc00, 0xd800,
    ]);
    expect(codePointBefore(TEXT, 3, 2)).toBe(0xde00);
    expect(() => codePointBefore(TEXT, 0)).toThrow(RangeError);
    expect(() => codePointBefore(TEXT, 6)).toThrow(RangeError);
  });

  it('steps over a pair whole, and over an unpaired surrogate as one', () => {
    expect([0, 1, 2, 3, 4].map((i) => nextCodePointIndex(TEXT, i))).toEqual([1, 3, 3, 4, 5]);
    expect([1, 2, 3, 4, 5].map((i) => previousCodePointIndex(TEXT, i))).toEqual([0, 1, 1, 3, 4]);
    expect(nextCodePointIndex(TEXT, 1, 2)).toBe(2);
    expect(previousCodePointIndex(TEXT, 3, 2)).toBe(2);
    expect(() => previousCodePointIndex('ab', 0)).toThrow(RangeError);
    expect(() => nextCodePointIndex('ab', 2)).toThrow(RangeError);
  });
});
