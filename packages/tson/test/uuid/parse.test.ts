import { describe, expect, it } from 'vitest';
import {
  isValidUuid,
  parseUuid,
  tryParseUuid,
  uuidToBytes,
  UuidSyntaxError,
  type UuidSyntaxReason,
} from '../../src/uuid/index.js';

/**
 * `parseUuid` accepts the 36-character form and nothing else, and refuses everything else with
 * the reason and index of the first character out of place, or the length where every character
 * up to the 36th is as required. `tryParseUuid` and `isValidUuid` accept and refuse the same
 * texts, and throw nothing.
 */
const VALID = 'f81d4fae-7dec-11d0-a765-00a0c91e6bf6';

/** A text the form accepts, and the UUID it names. */
const ACCEPTED: readonly (readonly [string, string])[] = [
  [VALID, VALID],
  ['F81D4FAE-7DEC-11D0-A765-00A0C91E6BF6', VALID],
  ['F81d4FAE-7dEc-11D0-a765-00A0c91E6bF6', VALID],
  ['00000000-0000-0000-0000-000000000000', '00000000-0000-0000-0000-000000000000'],
  ['FFFFFFFF-FFFF-FFFF-FFFF-FFFFFFFFFFFF', 'ffffffff-ffff-ffff-ffff-ffffffffffff'],
  ['01234567-89AB-CDEF-ABCD-EF0123456789', '01234567-89ab-cdef-abcd-ef0123456789'],
];

const NOT_STRINGS: readonly unknown[] = [undefined, null, 12345, {}];

function refusal(text: string): string {
  try {
    parseUuid(text);
  } catch (e) {
    if (e instanceof UuidSyntaxError) {
      return `${e.reason} ${String(e.index)}`;
    }
    throw e;
  }
  return 'accepted';
}

const refusals: readonly (readonly [string, UuidSyntaxReason, number])[] = [
  // Length, judged once every character there is up to the 36th is as the form requires.
  ['', 'LENGTH', 0],
  ['f81d4fae', 'LENGTH', 8],
  ['f81d4fae-7dec-11d0-a765-00a0c91e6bf', 'LENGTH', 35],
  [`${VALID}0`, 'LENGTH', 36],
  [`${VALID}-`, 'LENGTH', 36],
  [`${VALID} `, 'LENGTH', 36],
  [`${VALID}\n`, 'LENGTH', 36],
  ['f81d4fae-', 'LENGTH', 9],
  // A hyphen missing or elsewhere.
  ['f81d4fae7dec-11d0-a765-00a0c91e6bf6', 'SEPARATOR', 8],
  ['f81d4fae-7dec11d0-a765-00a0c91e6bf6', 'SEPARATOR', 13],
  ['f81d4fae-7dec-11d0a765-00a0c91e6bf6', 'SEPARATOR', 18],
  ['f81d4fae-7dec-11d0-a76500a0c91e6bf6', 'SEPARATOR', 23],
  ['f81d4fae_7dec_11d0_a765_00a0c91e6bf6', 'SEPARATOR', 8],
  // HYPHEN (U+2010), which is not the ASCII hyphen.
  ['f81d4fae‐7dec-11d0-a765-00a0c91e6bf6', 'SEPARATOR', 8],
  ['f81d4fae--7dec-11d0-a765-00a0c91e6bf6', 'DIGIT', 9],
  // A group short or long: the hyphen or digit found where the other belongs.
  ['f81d4fa-7dec-11d0-a765-00a0c91e6bf6', 'DIGIT', 7],
  ['f81d4faee-7dec-11d0-a765-00a0c91e6bf6', 'SEPARATOR', 8],
  ['f81d4fae-7de-11d0-a765-00a0c91e6bf6', 'DIGIT', 12],
  ['f81d4fae-7dec-11d0-a765-00a0c91e6bf66', 'LENGTH', 36],
  ['f81d4fae-7dec-11d0-a765-00a0c91e6b-f6', 'DIGIT', 34],
  // Forms other software writes.
  [`{${VALID}}`, 'DIGIT', 0],
  [`urn:uuid:${VALID}`, 'DIGIT', 0],
  ['f81d4fae7dec11d0a76500a0c91e6bf6', 'SEPARATOR', 8],
  [` ${VALID}`, 'DIGIT', 0],
  ['0x1d4fae-7dec-11d0-a765-00a0c91e6bf6', 'DIGIT', 1],
  ['1-2-3-4-5', 'DIGIT', 1],
  // Not hexadecimal.
  ['g81d4fae-7dec-11d0-a765-00a0c91e6bf6', 'DIGIT', 0],
  ['f81d4fae-7dec-11d0-a765-00a0c91e6bfG', 'DIGIT', 35],
  ['f81d4fae-7dec-11d0-a765-00a0c91e6bf+', 'DIGIT', 35],
  // The characters either side of each range of digits.
  ['/81d4fae-7dec-11d0-a765-00a0c91e6bf6', 'DIGIT', 0],
  [':81d4fae-7dec-11d0-a765-00a0c91e6bf6', 'DIGIT', 0],
  ['@81d4fae-7dec-11d0-a765-00a0c91e6bf6', 'DIGIT', 0],
  ['`81d4fae-7dec-11d0-a765-00a0c91e6bf6', 'DIGIT', 0],
  // The digits of other scripts: FULLWIDTH DIGIT ONE, ARABIC-INDIC DIGIT ONE, FULLWIDTH LATIN
  // SMALL LETTER A.
  [`１${VALID.slice(1)}`, 'DIGIT', 0],
  ['f81d4fae-7dec-11d0-a765-00a0c91e6bf١', 'DIGIT', 35],
  ['f81d4fae-7dec-11d0-ａ765-00a0c91e6bf6', 'DIGIT', 19],
  // MATHEMATICAL BOLD DIGIT ONE (U+1D7CF) is two UTF-16 units; refused at the first, whether
  // the text is then 36 units or 35.
  ['f81d4fae-7dec-11d0-a765-00a0c91e6b𝟏', 'DIGIT', 34],
  ['f81d4fae-7dec-11d0-a765-00a0c91e6𝟏', 'DIGIT', 33],
  // 35 characters as required and one outside the Basic Multilingual Plane: 37 units here, and
  // 36 characters to a port that counts code points, which refuses it the same way.
  ['f81d4fae-7dec-11d0-a765-00a0c91e6bf𝟏', 'DIGIT', 35],
  [`\u0000${VALID.slice(1)}`, 'DIGIT', 0],
];

describe('parseUuid', () => {
  it('reads the digits of each group in order', () => {
    expect(Array.from(uuidToBytes(parseUuid('01234567-89ab-cdef-0123-456789abcdef')))).toEqual([
      0x01, 0x23, 0x45, 0x67, 0x89, 0xab, 0xcd, 0xef, 0x01, 0x23, 0x45, 0x67, 0x89, 0xab, 0xcd,
      0xef,
    ]);
  });

  it('accepts upper-case digits and answers them in lower case', () => {
    expect(parseUuid('ABCDEFAB-CDEF-ABCD-EFAB-CDEFABCDEFAB')).toBe(
      'abcdefab-cdef-abcd-efab-cdefabcdefab',
    );
  });

  it('accepts mixed-case digits', () => {
    expect(parseUuid('F81d4FAE-7dEc-11D0-a765-00A0c91E6bF6')).toBe(parseUuid(VALID));
  });

  it('accepts every hexadecimal digit in either case', () => {
    expect(parseUuid('01234567-89AB-CDEF-ABCD-EF0123456789')).toBe(
      parseUuid('01234567-89ab-cdef-abcd-ef0123456789'),
    );
  });

  it('answers text already in lower case as it stands', () => {
    expect(parseUuid(VALID)).toBe(VALID);
  });

  it.each(refusals)(
    'refuses %j with the reason and index of the first fault',
    (text, reason, index) => {
      expect(refusal(text)).toBe(`${reason} ${String(index)}`);
    },
  );

  it('refuses with a SyntaxError', () => {
    expect(() => parseUuid('not a uuid')).toThrow(SyntaxError);
  });

  it('names the error for what it is', () => {
    expect(() => parseUuid('not a uuid')).toThrow(
      expect.objectContaining({ name: 'UuidSyntaxError' }),
    );
  });

  it.each(NOT_STRINGS)('refuses %j, which is no text, with a TypeError', (value) => {
    expect(() => parseUuid(value as string)).toThrow(
      new TypeError('text must be a string or a Uint8Array'),
    );
  });
});

describe('tryParseUuid and isValidUuid', () => {
  it.each(ACCEPTED)('answer the UUID of %s, and that it is one', (text, uuid) => {
    expect([tryParseUuid(text), isValidUuid(text)]).toEqual([uuid, true]);
  });

  it.each(ACCEPTED)('answer for %s the UUID parseUuid does', (text) => {
    expect(tryParseUuid(text)).toBe(parseUuid(text));
  });

  it.each(refusals)('answer nothing for %j, and that it is no UUID', (text) => {
    expect([tryParseUuid(text), isValidUuid(text)]).toEqual([undefined, false]);
  });

  // An array of one text reads as that text wherever a value is made into a string.
  it.each([...NOT_STRINGS, [VALID]])(
    'answer nothing for %j, which is no text, and throw nothing',
    (value) => {
      expect([tryParseUuid(value as string), isValidUuid(value as string)]).toEqual([
        undefined,
        false,
      ]);
    },
  );
});
