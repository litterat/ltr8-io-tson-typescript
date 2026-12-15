import { describe, expect, it } from 'vitest';
import {
  codePointLength,
  isLongerThanCodePoints,
  isLongerThanUtf8Bytes,
  isShorterThanCodePoints,
  isShorterThanUtf8Bytes,
  utf8Length,
} from '../../src/unicode-units/index.js';
import { codePointToUtf16Index, utf16ToCodePointIndex } from '../../src/unicode-units/utf16.js';
import { encodeUtf8 } from '../../src/unicode-units/utf8.js';
import { texts } from './helpers.js';

const bytesOf = (text: string): number => new TextEncoder().encode(text).length;
const pointsOf = (text: string): number => Array.from(text).length;

describe('codePointLength and utf8Length', () => {
  it('count as the host iterator and encoder do', () => {
    for (const text of texts(400, 1)) {
      expect(codePointLength(text)).toBe(pointsOf(text));
      expect(utf8Length(text)).toBe(bytesOf(text));
      expect(utf8Length(text)).toBe(encodeUtf8(text).length);
    }
  });

  it('count a range as the text of it alone, a pair cut by an end being unpaired', () => {
    for (const text of texts(60, 2)) {
      for (let from = 0; from <= text.length; from++) {
        for (let to = from; to <= text.length; to++) {
          const part = text.slice(from, to);
          expect(codePointLength(text, from, to)).toBe(pointsOf(part));
          expect(utf8Length(text, from, to)).toBe(bytesOf(part));
        }
      }
    }
  });

  it('count an unpaired surrogate three bytes and one code point', () => {
    expect(utf8Length('\uD800')).toBe(3);
    expect(codePointLength('\uD800')).toBe(1);
    expect(utf8Length('\u{1F600}')).toBe(4);
    expect(utf8Length('\u{1F600}', 0, 1)).toBe(3);
    expect(codePointLength('\u{1F600}', 1, 2)).toBe(1);
  });

  it('refuse a range that is not one of the text, and a text that is not a string', () => {
    expect(() => utf8Length('abc', 2, 1)).toThrow(RangeError);
    expect(() => utf8Length('abc', 0, 4)).toThrow(RangeError);
    expect(() => codePointLength('abc', -1)).toThrow(RangeError);
    expect(() => codePointLength('abc', 0.5)).toThrow(RangeError);
    expect(() => utf8Length(undefined as unknown as string)).toThrow(TypeError);
  });
});

describe('the bounded checks', () => {
  it('answer as the length compared, at every limit from 0 to past the longest', () => {
    for (const text of texts(150, 3)) {
      const bytes = bytesOf(text);
      const points = pointsOf(text);
      for (let limit = 0; limit <= 3 * text.length + 2; limit++) {
        const what = `${String(limit)} of ${JSON.stringify(text)}`;
        expect(isLongerThanUtf8Bytes(text, limit), what).toBe(bytes > limit);
        expect(isShorterThanUtf8Bytes(text, limit), what).toBe(bytes < limit);
        expect(isLongerThanCodePoints(text, limit), what).toBe(points > limit);
        expect(isShorterThanCodePoints(text, limit), what).toBe(points < limit);
      }
    }
  });

  it('answer of a range as of the text of it alone', () => {
    for (const text of texts(20, 4)) {
      for (let from = 0; from <= text.length; from++) {
        for (let to = from; to <= text.length; to++) {
          const bytes = bytesOf(text.slice(from, to));
          const points = pointsOf(text.slice(from, to));
          for (let limit = 0; limit <= 3 * (to - from) + 1; limit++) {
            expect(isLongerThanUtf8Bytes(text, from, to, limit)).toBe(bytes > limit);
            expect(isShorterThanUtf8Bytes(text, from, to, limit)).toBe(bytes < limit);
            expect(isLongerThanCodePoints(text, from, to, limit)).toBe(points > limit);
            expect(isShorterThanCodePoints(text, from, to, limit)).toBe(points < limit);
          }
        }
      }
    }
  });

  it('answer a long text far from its limit', () => {
    const text = '\u{1F600}'.repeat(1_000_000);
    expect(isLongerThanUtf8Bytes(text, 10)).toBe(true);
    expect(isLongerThanUtf8Bytes(text, 10_000_000)).toBe(false);
    expect(isShorterThanCodePoints(text, 2_000_001)).toBe(true);
    expect(isLongerThanCodePoints(text, 999_999)).toBe(true);
  });

  it('refuse a limit that is not a safe integer, and arguments of another count', () => {
    for (const limit of [1.5, Number.NaN, Number.POSITIVE_INFINITY, 2 ** 53]) {
      expect(() => isLongerThanUtf8Bytes('a', limit)).toThrow(RangeError);
      expect(() => isShorterThanCodePoints('a', 0, 1, limit)).toThrow(RangeError);
    }
    const loose = isLongerThanUtf8Bytes as unknown as (...args: unknown[]) => boolean;
    expect(() => loose('a', 0, 1)).toThrow(RangeError);
    expect(() => loose('a')).toThrow(RangeError);
    expect(() => isLongerThanUtf8Bytes('abc', 2, 1, 5)).toThrow(RangeError);
  });
});

describe('limits below zero', () => {
  it('are answered: every text is longer, and none shorter', () => {
    const octets = new TextEncoder().encode('a\u00E9\u{1F600}');
    for (const limit of [-1, -2, -(2 ** 31), -(2 ** 53 - 1)]) {
      for (const text of ['', 'a\u00E9\u{1F600}', '\uD800']) {
        expect(isLongerThanCodePoints(text, limit)).toBe(true);
        expect(isLongerThanUtf8Bytes(text, limit)).toBe(true);
        expect(isShorterThanCodePoints(text, limit)).toBe(false);
        expect(isShorterThanUtf8Bytes(text, limit)).toBe(false);
      }
      expect(isLongerThanCodePoints(octets, limit)).toBe(true);
      expect(isShorterThanCodePoints(octets, 0, 0, limit)).toBe(false);
    }
    expect(isShorterThanCodePoints('', 0)).toBe(false);
    expect(isShorterThanUtf8Bytes('', 0)).toBe(false);
  });
});

describe('utf16ToCodePointIndex and codePointToUtf16Index', () => {
  it('convert an index each way', () => {
    for (const text of texts(200, 6)) {
      const points = Array.from(text);
      let units = 0;
      for (let n = 0; n <= points.length; n++) {
        expect(codePointToUtf16Index(text, n)).toBe(units);
        expect(utf16ToCodePointIndex(text, units)).toBe(n);
        units += points[n]?.length ?? 0;
      }
      expect(() => codePointToUtf16Index(text, points.length + 1)).toThrow(RangeError);
    }
  });

  it('count a pair cut by the index as its high half alone', () => {
    expect(utf16ToCodePointIndex('a\u{1F600}b', 2)).toBe(2);
    expect(utf16ToCodePointIndex('a\u{1F600}b', 3)).toBe(2);
    expect(() => utf16ToCodePointIndex('ab', 3)).toThrow(RangeError);
    expect(() => codePointToUtf16Index('ab', -1)).toThrow(RangeError);
  });
});
