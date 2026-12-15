import { describe, expect, it } from 'vitest';
import { random } from './helpers.js';
import { asciiLowerCase, isAscii } from '../../src/unicode-units/ascii.js';
import { quote } from '../../src/unicode-units/index.js';
import { codePointName, QUOTE_BOUND } from '../../src/unicode-units/quote.js';

describe('quote', () => {
  it('escapes controls, formats, separators, surrogates, quotes and backslashes', () => {
    expect(quote('\u0007\u0085\u200B\u{E0001}\u2028\u2029\uD800\u4E2D\uDC00é"\\')).toBe(
      '"\\u0007\\u0085\\u200B\\u{E0001}\\u2028\\u2029\\uD800\u4E2D\\uDC00é\\u0022\\u005C"',
    );
  });

  it('quotes at most the bound, never cutting a pair', () => {
    const text = '\u{1F600}'.repeat(QUOTE_BOUND + 1);
    expect(quote(text)).toBe(`"${'\u{1F600}'.repeat(QUOTE_BOUND)}..."`);
    expect(quote(text.slice(0, 2 * QUOTE_BOUND))).toBe(`"${'\u{1F600}'.repeat(QUOTE_BOUND)}"`);
  });

  it('quotes a range of a string', () => {
    expect(quote('abcdef', 1, 3)).toBe('"bc"');
    expect(quote('a\u{1F600}', 0, 2)).toBe('"a\\uD83D"');
  });

  it('refuses a range that is not one of the text, before writing anything', () => {
    expect(() => quote('ab', 0, 5)).toThrow(RangeError);
    expect(() => quote('ab', -1)).toThrow(RangeError);
    expect(() => quote(Uint8Array.from([0x68]), 0, 3)).toThrow(RangeError);
    expect(() => quote(undefined as unknown as string)).toThrow(TypeError);
  });
});

describe('quote of bytes', () => {
  const bytes = (hex: string): Uint8Array =>
    Uint8Array.from(hex.split(' '), (h) => Number.parseInt(h, 16));
  const replacing = new TextDecoder('utf-8', { ignoreBOM: true });

  it('quotes the text the UTF-8 encodes, each maximal subpart that is not UTF-8 as U+FFFD', () => {
    expect(quote(bytes('61 62 FF 63'))).toBe('"ab\uFFFDc"');
    expect(quote(bytes('ED A0 80 21'))).toBe('"\uFFFD\uFFFD\uFFFD!"');
    expect(quote(bytes('E2 82 41'))).toBe('"\uFFFDA"');
    expect(quote(bytes('41 00 C3 A9'))).toBe('"A\\u0000\u00E9"');
    expect(quote(bytes('E2 80 8B'))).toBe('"\\u200B"');
  });

  it('counts a sequence or a subpart as one code point toward the bound', () => {
    const faces = new TextEncoder().encode('\u{1F600}'.repeat(QUOTE_BOUND + 1));
    expect(quote(faces)).toBe(`"${'\u{1F600}'.repeat(QUOTE_BOUND)}..."`);
    expect(quote(faces, 0, 4 * QUOTE_BOUND)).toBe(`"${'\u{1F600}'.repeat(QUOTE_BOUND)}"`);
    const broken = new Uint8Array(QUOTE_BOUND + 1).fill(0xff);
    expect(quote(broken)).toBe(`"${'\uFFFD'.repeat(QUOTE_BOUND)}..."`);
  });

  it('equals the quotation of what a replacing decoder makes of them', () => {
    const next = random(13);
    for (let n = 0; n < 3000; n++) {
      const octets = Uint8Array.from({ length: Math.floor(next() * 60) }, () =>
        next() < 0.5 ? Math.floor(next() * 0x80) : 0x80 + Math.floor(next() * 0x80),
      );
      expect(quote(octets)).toBe(quote(replacing.decode(octets)));
      const from = Math.floor(next() * (octets.length + 1));
      const to = from + Math.floor(next() * (octets.length - from + 1));
      expect(quote(octets, from, to)).toBe(quote(replacing.decode(octets.subarray(from, to))));
    }
  });
});

describe("quote's escape set", () => {
  /** The frozen set, written out here apart from the library. */
  const FROZEN: readonly (readonly [number, number])[] = [
    [0x22, 0x22],
    [0x5c, 0x5c],
    [0x0000, 0x001f],
    [0x007f, 0x009f],
    [0x2028, 0x2029],
    [0xd800, 0xdfff],
    [0x00ad, 0x00ad],
    [0x034f, 0x034f],
    [0x0600, 0x0605],
    [0x061c, 0x061c],
    [0x06dd, 0x06dd],
    [0x070f, 0x070f],
    [0x0890, 0x0891],
    [0x08e2, 0x08e2],
    [0x115f, 0x1160],
    [0x17b4, 0x17b5],
    [0x180b, 0x180f],
    [0x200b, 0x200f],
    [0x202a, 0x202e],
    [0x2060, 0x206f],
    [0x3164, 0x3164],
    [0xfe00, 0xfe0f],
    [0xfeff, 0xfeff],
    [0xffa0, 0xffa0],
    [0xfff0, 0xfffb],
    [0x110bd, 0x110bd],
    [0x110cd, 0x110cd],
    [0x13430, 0x1343f],
    [0x1bca0, 0x1bca3],
    [0x1d173, 0x1d17a],
    [0xe0000, 0xe0fff],
  ];
  const frozen = (codePoint: number): boolean =>
    FROZEN.some(([first, last]) => codePoint >= first && codePoint <= last);

  it('is frozen: every code point is quoted as the list says, and no other way', () => {
    const otherwise: string[] = [];
    for (let codePoint = 0; codePoint <= 0x10ffff; codePoint++) {
      const character = String.fromCodePoint(codePoint);
      const escaped = quote(character) !== `"${character}"`;
      if (escaped !== frozen(codePoint)) otherwise.push(codePoint.toString(16));
    }
    expect(otherwise).toEqual([]);
  });

  it('escapes the reserved ranges before Unicode assigns them', () => {
    expect(quote('\u2065\uFFF0\u{E0FFF}\u{E0100}')).toBe('"\\u2065\\uFFF0\\u{E0FFF}\\u{E0100}"');
  });

  it('escapes the invisible characters that are not format characters', () => {
    expect(quote('\u3164\uFFA0\u115F\u034F\uFE0F\u180B\u17B4')).toBe(
      '"\\u3164\\uFFA0\\u115F\\u034F\\uFE0F\\u180B\\u17B4"',
    );
  });

  it('escapes quotes and backslashes too', () => {
    expect(quote('"\\')).toBe('"\\u0022\\u005C"');
  });
});

describe('codePointName', () => {
  it('writes four hexadecimal digits at least, and refuses what is no code point', () => {
    expect([0x41, 0xd800, 0x1f600].map(codePointName)).toEqual(['U+0041', 'U+D800', 'U+1F600']);
    expect(() => codePointName(-1)).toThrow(RangeError);
    expect(() => codePointName(0x110000)).toThrow(RangeError);
  });
});

describe('ASCII', () => {
  it('lower-cases A to Z alone', () => {
    expect(asciiLowerCase('Text/HTML')).toBe('text/html');
    expect(asciiLowerCase('\u212A\u0130ÉZ')).toBe('\u212A\u0130Éz');
    const same = 'already lower';
    expect(asciiLowerCase(same)).toBe(same);
  });

  it('knows a text of ASCII alone', () => {
    expect(isAscii('\u007F')).toBe(true);
    expect(isAscii('é')).toBe(false);
  });
});
